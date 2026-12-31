import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { bulkAssignInbox, escalationQueue, BULK_ASSIGN_MAX } from '@/lib/inbox/bulkAssign';
import { normalizeTeamRole } from '@/lib/whatsapp/teamAccess';
import { rateLimit } from '@/lib/rateLimit';

/**
 * Bulk assignment + SLA escalation queue.
 * POST: owner/admin/manager assigns up to 100 unassigned enquiries to
 * Available responders (least-open default, or round-robin), capacity-
 * capped, assignees emailed. GET: escalation queue (responder/backup/
 * manager tiers) + unassigned count, for any inbox member.
 */
async function requireMember() {
  const session = await auth();
  if (!session?.user?.id || !session.organizationId) return null;
  const member = await db.organizationMember.findFirst({
    where: { userId: session.user.id, organizationId: session.organizationId },
    select: { role: true },
  });
  if (!member) return null;
  return { session, role: member.role };
}

export async function GET() {
  const ctx = await requireMember();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const leads = await db.lead.findMany({
    where: {
      organizationId: ctx.session.organizationId as string,
      status: { notIn: ['WON', 'LOST', 'DISQUALIFIED', 'CLOSED'] },
      isArchived: false,
    },
    orderBy: { createdAt: 'asc' },
    take: 200,
    select: {
      id: true, name: true, status: true, assignedUserId: true, optedOutOfMarketing: true,
      conversations: { select: { messages: { orderBy: { createdAt: 'desc' }, take: 5, select: { senderType: true, createdAt: true } } } },
    },
  });
  const queue = escalationQueue(leads as any);
  return NextResponse.json({
    unassigned: leads.filter((l) => !l.assignedUserId).length,
    escalations: queue,
    tiers: {
      responder: queue.filter((q) => q.tier === 'responder').length,
      backup: queue.filter((q) => q.tier === 'backup').length,
      manager: queue.filter((q) => q.tier === 'manager').length,
    },
  });
}

export async function POST(request: Request) {
  const ctx = await requireMember();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const role = normalizeTeamRole(ctx.role);
  if (!role || !['OWNER', 'ADMIN', 'MANAGER'].includes(role)) {
    return NextResponse.json(
      { error: 'Only the workspace owner, admin or manager can bulk-assign enquiries.' },
      { status: 403 }
    );
  }
  const limiter = await rateLimit(`inbox-bulk-assign:${ctx.session.user.id}`, 10, 60 * 1000);
  if (!limiter.allowed) {
    return NextResponse.json({ error: 'Too many bulk assignments. Wait a minute and retry.' }, { status: 429 });
  }
  const body = await request.json().catch(() => ({}));
  const strategy = body?.strategy === 'round-robin' ? 'round-robin' : 'least-open';
  const result = await bulkAssignInbox(db, {
    organizationId: ctx.session.organizationId as string,
    actorId: ctx.session.user.id,
    actorRole: ctx.role,
    strategy,
    capacityPerMember: Number(body?.capacityPerMember) || undefined,
    limit: Math.min(BULK_ASSIGN_MAX, Number(body?.limit) || BULK_ASSIGN_MAX),
    notify: async ({ to, name, count }) => {
      // Same logged sender as inbound/escalation alerts — one
      // "notify the responder" service, not four paths.
      const { sendInboxEmail, escapeHtml } = await import('@/lib/notifications/responder');
      return sendInboxEmail(db as any, {
        to,
        subject: `${count} enquir${count === 1 ? 'y is' : 'ies are'} yours — human reply within 15 minutes`,
        text: `Hi ${name}, ${count} inbox enquir${count === 1 ? 'y was' : 'ies were'} just assigned to you. You are the only responder on each, so replies never contradict. Open the inbox and human reply within 15 minutes: https://www.closecrafthq.com/inbox`,
        html: `<p>Hi ${escapeHtml(name)}, <strong>${count}</strong> inbox enquir${count === 1 ? 'y was' : 'ies were'} just assigned to you. You are the only responder on each, so replies never contradict.</p><p><a href="https://www.closecrafthq.com/inbox">Open the inbox — human reply within 15 minutes</a></p>`,
      });
    },
  });
  return NextResponse.json({ success: true, strategy, ...result });
}
