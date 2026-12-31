import { NextResponse } from 'next/server';
import { logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import { acceptWorkspaceInvite, findInviteByPresentedToken } from '@/lib/auth/accessService';
import bcrypt from 'bcryptjs';
import { auth } from '@/lib/auth';
import { rateLimit, clientIp } from '@/lib/rateLimit';

export async function POST(req: Request) {
  // Rate limit invite accept attempts (10 attempts per 15 min per IP)
  const ip = clientIp(req);
  const limiter = await rateLimit(`invite-accept:${ip}`, 10, 15 * 60 * 1000);
  if (!limiter.allowed) {
    return NextResponse.json(
      { error: 'Too many attempts. Please try again later.' },
      { status: 429 }
    );
  }

  try {
    const body = await req.json().catch(() => ({}));
    const { token, name, password } = body;

    if (!token || typeof token !== 'string') {
      return NextResponse.json({ error: 'Invitation token is required.' }, { status: 400 });
    }

    const invite = await findInviteByPresentedToken(token);

    if (!invite) {
      return NextResponse.json({ error: 'Invalid or missing invitation.' }, { status: 404 });
    }

    if (invite.acceptedAt) {
      return NextResponse.json({ error: 'This invitation has already been accepted.' }, { status: 400 });
    }

    if (new Date() > invite.expiresAt) {
      return NextResponse.json({ error: 'This invitation link has expired. Please ask your administrator to send a new invite.' }, { status: 400 });
    }

    let userId: string;
    let accountEmail: string;
    const session = await auth();

    if (session?.user?.id) {
      // Security check: verify that the logged-in user matches the invited email address
      if (session.user.email && session.user.email.toLowerCase() !== invite.email.toLowerCase()) {
        return NextResponse.json(
          { error: `This invitation was issued to ${invite.email}. Please sign in with that email address or log out to create a new account.` },
          { status: 403 }
        );
      }
      userId = session.user.id;
      accountEmail = session.user.email || '';
    } else {
      // Find or create member account
      let user = await db.user.findUnique({
        where: { email: invite.email.toLowerCase() },
      });

      if (user) {
        // An account already exists for the invited email. The invite
        // token alone must not enrol (or otherwise act as) that
        // account — the owner proves ownership by signing in first.
        return NextResponse.json(
          { error: 'An account already exists for this email. Please sign in with that account, then open the invitation link again.' },
          { status: 409 }
        );
      }
      if (!user) {
        if (!password || typeof password !== 'string' || password.length < 8) {
          return NextResponse.json({ error: 'Please choose a password of at least 8 characters.' }, { status: 400 });
        }
        const passwordHash = await bcrypt.hash(password, 10);
        user = await db.user.create({
          data: {
            email: invite.email.toLowerCase(),
            name: (name && typeof name === 'string' ? name.trim() : null) || invite.email.split('@')[0],
            passwordHash,
            emailVerified: new Date(), // Verified via unique email link
          },
        });
      }
      userId = user.id;
      accountEmail = user.email;
    }

    // Accept invite - enrolls user with invited role into the existing
    // workspace. Email binding, conditional claim, no-downgrade and seat
    // checks are enforced inside acceptWorkspaceInvite.
    const { getOrCreateWorkspaceSubscription } = await import('@/lib/payments/subscription');
    const sub = await getOrCreateWorkspaceSubscription(invite.organizationId);
    const result = await acceptWorkspaceInvite(token, userId, accountEmail, db, {
      maxInternalSeats: sub.maxInternalSeats,
    });

    return NextResponse.json({
      success: true,
      organizationName: result.organization.name,
      role: result.member.role,
      email: invite.email,
    });
  } catch (error: any) {
    logApiError('[Accept Invite Error]:', error);
    return NextResponse.json({ error: 'Failed to accept invitation.' }, { status: 500 });
  }
}
