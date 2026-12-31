import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { claimLeadForTeam, assignLeadForTeam } from '@/lib/whatsapp/teamAccess';
import { rateLimit } from '@/lib/rateLimit';

/**
 * Claim / assign / takeover / release a WhatsApp conversation.
 * Tenant-scoped by session organization; role-checked in teamAccess;
 * every action audit-logged. Body: { leadId, action, targetUserId? }
 * action: claim | assign | takeover | release
 */
export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id || !session.organizationId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const body = await request.json().catch(() => null);
  const leadId = String(body?.leadId || '');
  const action = String(body?.action || 'claim');
  if (!leadId) return NextResponse.json({ error: 'leadId is required' }, { status: 400 });

  const member = await db.organizationMember.findFirst({
    where: { userId: session.user.id, organizationId: session.organizationId },
    select: { role: true },
  });
  if (!member) {
    return NextResponse.json({ error: 'Not a member of this workspace' }, { status: 403 });
  }
  const limiter = await rateLimit(`inbox-claim:${session.user.id}`, 60, 60 * 1000);
  if (!limiter.allowed) {
    return NextResponse.json({ error: 'Too many actions. Wait a minute and retry.' }, { status: 429 });
  }

  const result = action === 'claim'
    ? await claimLeadForTeam(db, {
        organizationId: session.organizationId, leadId,
        userId: session.user.id, role: member.role,
      })
    : await assignLeadForTeam(db, {
        organizationId: session.organizationId, leadId,
        actorId: session.user.id, actorRole: member.role,
        targetUserId: action === 'release'
          ? null
          : action === 'takeover'
            ? session.user.id
            : String(body?.targetUserId || '') || null,
      });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status || 400 });
  }
  const lead = await db.lead.findFirst({
    where: { id: leadId, organizationId: session.organizationId },
    select: { id: true, assignedUserId: true, assignedRole: true, claimedAt: true },
  });
  return NextResponse.json({ success: true, lead });
}
