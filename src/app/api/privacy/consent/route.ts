import { NextResponse } from 'next/server';
import { safePublicError, requireWorkspaceMember, MUTATING_MEMBER_ROLES, logApiError } from '@/lib/apiGuard';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';

export async function POST(req: Request) {
  try {
    const session = await auth();
    const organizationId = (session as any)?.organizationId;
    if (!session?.user?.id || !organizationId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    // Membership re-read (security phase 2): the JWT organisation claim
    // alone must not authorise access — a removed/demoted member loses
    // access immediately, not at token expiry.
    const guard = await requireWorkspaceMember(db, session, MUTATING_MEMBER_ROLES);
    if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });

    const body = await req.json().catch(() => null);
    const { leadId, optedOut, reason } = body || {};

    if (!leadId) {
      return NextResponse.json({ error: 'leadId is required' }, { status: 400 });
    }

    const lead = await db.lead.findFirst({
      where: { id: leadId, organizationId }
    });

    if (!lead) {
      return NextResponse.json({ error: 'Lead not found in this organization' }, { status: 404 });
    }

    const isOptedOut = Boolean(optedOut);

    const updated = await db.lead.update({
      where: { id: leadId },
      data: {
        optedOutOfMarketing: isOptedOut,
        optedOutAt: isOptedOut ? new Date() : null
      }
    });

    await db.auditLog.create({
      data: {
        organizationId,
        actorId: session.user.id,
        actorType: 'USER',
        action: isOptedOut ? 'CONSENT_OPT_OUT_RECORDED' : 'CONSENT_RECONFIRMED',
        resourceType: 'Lead',
        resourceId: leadId,
        reason: reason || (isOptedOut ? 'User requested marketing opt-out suppression' : 'Consent restored by administrator')
      }
    });

    return NextResponse.json({
      success: true,
      leadId,
      optedOutOfMarketing: updated.optedOutOfMarketing
    });
  } catch (err: any) {
    logApiError('[Privacy Consent Error]:', err);
    return NextResponse.json({ error: safePublicError(err, 'Failed to update consent', 500) }, { status: 500 });
  }
}
