/**
 * Bulk inbox assignment + SLA escalation queue (30 Dec 2026).
 *
 * 100 enquiries land at once: they must not sit unassigned while the
 * 1-minute promise burns. Available responders (tenant-admin-granted
 * roles, Available switch on) receive them least-open first — or strict
 * round-robin — never beyond capacity. Overflow stays in a visible
 * queue with a plain reason. Every assignment is atomic (only still-
 * unassigned leads move), audit-logged, and the assignee is notified.
 * One responder per conversation still holds: assignment IS the lock.
 */
import { normalizeTeamRole } from '@/lib/whatsapp/teamAccess';
import { responseSla } from './sla';

export const BULK_ASSIGN_MAX = 100;
export const DEFAULT_CAPACITY = 25;

export interface BulkLead {
  id: string;
  name?: string | null;
  waitingMinutes?: number;
  createdAt?: string | Date | null;
}
export interface BulkMember {
  userId: string;
  role: string;
  isAvailable?: boolean;
  openCount?: number;
  lastAssignedAt?: string | Date | null;
  name?: string | null;
  email?: string | null;
}
export type BulkStrategy = 'least-open' | 'round-robin';

export interface BulkPlan {
  assignments: Array<{ leadId: string; userId: string; role: string }>;
  queued: Array<{ leadId: string; reason: string }>;
  loadAfter: Record<string, number>;
}

const RESPONDER_ROLES = new Set(['OWNER', 'ADMIN', 'MANAGER', 'SETTER', 'CLOSER', 'MEMBER']);

export function eligibleResponders(members: BulkMember[]): BulkMember[] {
  return members.filter(
    (m) => m.isAvailable !== false && RESPONDER_ROLES.has(normalizeTeamRole(m.role) || '')
  );
}

export function planBulkAssignment(params: {
  leads: BulkLead[];
  members: BulkMember[];
  strategy?: BulkStrategy;
  capacityPerMember?: number;
  limit?: number;
}): BulkPlan {
  const limit = Math.min(BULK_ASSIGN_MAX, Math.max(1, params.limit ?? BULK_ASSIGN_MAX));
  const capacity = Math.min(100, Math.max(1, params.capacityPerMember ?? DEFAULT_CAPACITY));
  const strategy = params.strategy ?? 'least-open';
  // Longest-waiting first: the SLA clock decides order, not arrival luck.
  const leads = [...params.leads]
    .sort((a, b) => (b.waitingMinutes ?? 0) - (a.waitingMinutes ?? 0))
    .slice(0, limit);
  const pool = eligibleResponders(params.members).map((m) => ({
    ...m,
    open: m.openCount ?? 0,
    last: m.lastAssignedAt ? new Date(m.lastAssignedAt).getTime() : 0,
  }));
  const assignments: BulkPlan['assignments'] = [];
  const queued: BulkPlan['queued'] = [];
  let rrCursor = 0;

  for (const lead of leads) {
    const under = pool.filter((m) => m.open < capacity);
    if (under.length === 0) {
      queued.push({
        leadId: lead.id,
        reason: pool.length === 0
          ? 'No team member is Available — turn on availability or grant inbox access (owner/admin).'
          : `Every available responder is at capacity (${capacity} open). It stays queued, longest-waiting first.`,
      });
      continue;
    }
    let chosen: (typeof pool)[number];
    if (strategy === 'round-robin') {
      // Rotate through the eligible pool in stable order, skipping full.
      chosen = under[0];
      for (let i = 0; i < pool.length; i++) {
        const cand = pool[(rrCursor + i) % pool.length];
        if (cand.open < capacity) {
          chosen = cand;
          rrCursor = (rrCursor + i + 1) % pool.length;
          break;
        }
      }
    } else {
      chosen = [...under].sort((a, b) => a.open - b.open || a.last - b.last)[0];
    }
    chosen.open += 1;
    chosen.last = Date.now();
    assignments.push({ leadId: lead.id, userId: chosen.userId, role: normalizeTeamRole(chosen.role) || 'MEMBER' });
  }
  return {
    assignments,
    queued,
    loadAfter: Object.fromEntries(pool.map((m) => [m.userId, m.open])),
  };
}

export interface EscalationItem {
  leadId: string;
  assignedUserId: string | null;
  minutes: number;
  tier: 'responder' | 'backup' | 'manager';
  label: string;
}

/** Waiting conversations by escalation tier, longest-waiting first. */
export function escalationQueue(
  leads: Array<{ id: string; assignedUserId?: string | null } & Parameters<typeof responseSla>[0]>,
  now: Date = new Date()
): EscalationItem[] {
  const items: EscalationItem[] = [];
  for (const lead of leads) {
    const sla = responseSla(lead, now);
    if (!sla.waiting || sla.minutes < 1) continue;
    const tier = sla.minutes >= 15 ? 'manager' : sla.minutes >= 5 ? 'backup' : 'responder';
    items.push({
      leadId: lead.id,
      assignedUserId: lead.assignedUserId ?? null,
      minutes: sla.minutes,
      tier,
      label:
        tier === 'manager'
          ? 'Manager take over now'
          : tier === 'backup'
            ? 'Escalate to backup responder'
            : 'Responder: reply now — 1-minute promise missed',
    });
  }
  return items.sort((a, b) => b.minutes - a.minutes);
}

type Db = any;
export type AssigneeNotifier = (msg: {
  to: string; name: string; count: number; organizationId: string;
}) => Promise<boolean>;

/**
 * Assign up to 100 unassigned open enquiries in one tenant.
 * Atomic per lead; assignees notified once with their count.
 */
export async function bulkAssignInbox(db: Db, params: {
  organizationId: string;
  actorId: string;
  actorRole: string;
  strategy?: BulkStrategy;
  capacityPerMember?: number;
  limit?: number;
  notify?: AssigneeNotifier;
  now?: Date;
}) {
  const now = params.now ?? new Date();
  const limit = Math.min(BULK_ASSIGN_MAX, Math.max(1, params.limit ?? BULK_ASSIGN_MAX));
  const [unassigned, members, openAssigned] = await Promise.all([
    db.lead.findMany({
      where: {
        organizationId: params.organizationId,
        assignedUserId: null,
        status: { notIn: ['WON', 'LOST', 'DISQUALIFIED', 'CLOSED'] },
        isArchived: false,
      },
      orderBy: { createdAt: 'asc' },
      take: limit,
      select: {
        id: true, name: true, createdAt: true, status: true, optedOutOfMarketing: true,
        conversations: { select: { messages: { orderBy: { createdAt: 'desc' }, take: 5, select: { senderType: true, createdAt: true } } } },
      },
    }),
    db.organizationMember.findMany({
      where: { organizationId: params.organizationId },
      select: { userId: true, role: true, isAvailable: true, user: { select: { name: true, email: true } } },
    }),
    db.lead.findMany({
      where: {
        organizationId: params.organizationId,
        assignedUserId: { not: null },
        status: { notIn: ['WON', 'LOST', 'DISQUALIFIED', 'CLOSED'] },
        isArchived: false,
      },
      select: { assignedUserId: true, claimedAt: true },
    }),
  ]);

  const openCounts = new Map<string, number>();
  const lastAssigned = new Map<string, number>();
  for (const l of openAssigned) {
    openCounts.set(l.assignedUserId, (openCounts.get(l.assignedUserId) ?? 0) + 1);
    const t = l.claimedAt ? new Date(l.claimedAt).getTime() : 0;
    if (t > (lastAssigned.get(l.assignedUserId) ?? 0)) lastAssigned.set(l.assignedUserId, t);
  }

  const plan = planBulkAssignment({
    leads: unassigned.map((l: any) => ({
      id: l.id,
      name: l.name,
      waitingMinutes: responseSla(l, now).minutes,
      createdAt: l.createdAt,
    })),
    members: members.map((m: any) => ({
      userId: m.userId, role: m.role, isAvailable: m.isAvailable,
      openCount: openCounts.get(m.userId) ?? 0,
      lastAssignedAt: lastAssigned.get(m.userId) ? new Date(lastAssigned.get(m.userId)!) : null,
      name: m.user?.name, email: m.user?.email,
    })),
    strategy: params.strategy,
    capacityPerMember: params.capacityPerMember,
    limit,
  });

  const done: typeof plan.assignments = [];
  const raced: string[] = [];
  for (const a of plan.assignments) {
    const won = await db.lead.updateMany({
      where: { id: a.leadId, organizationId: params.organizationId, assignedUserId: null },
      data: { assignedUserId: a.userId, assignedRole: a.role, claimedAt: now },
    });
    if (won?.count === 1) {
      done.push(a);
      await db.auditLog.create({
        data: {
          organizationId: params.organizationId, actorId: params.actorId,
          actorType: 'USER', actorRole: params.actorRole,
          action: 'INBOX_BULK_ASSIGNED', resourceType: 'LEAD', resourceId: a.leadId,
          leadId: a.leadId,
          metadata: JSON.stringify({ toUserId: a.userId, strategy: params.strategy ?? 'least-open' }),
        },
      });
    } else {
      raced.push(a.leadId); // claimed by a teammate meanwhile — one responder holds
    }
  }

  // Notify each assignee once: "N enquiries are yours, human reply within 15 minutes."
  const byUser = new Map<string, number>();
  for (const a of done) byUser.set(a.userId, (byUser.get(a.userId) ?? 0) + 1);
  const notified: string[] = [];
  if (params.notify) {
    for (const [userId, count] of byUser) {
      const m = members.find((x: any) => x.userId === userId);
      if (!m?.user?.email) continue;
      const ok = await params.notify({
        to: m.user.email, name: m.user.name || 'teammate', count,
        organizationId: params.organizationId,
      }).catch(() => false);
      if (ok) notified.push(userId);
    }
  }

  return {
    assigned: done.length,
    queued: plan.queued.length + raced.length,
    queuedReasons: [...new Set(plan.queued.map((q) => q.reason))],
    perResponder: Object.fromEntries(byUser),
    notified,
    loadAfter: plan.loadAfter,
  };
}
