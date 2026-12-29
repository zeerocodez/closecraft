/**
 * Remote setter queue / shift / handover model — pure derivations.
 *
 * Built on the existing schema, no new tables:
 *  - Queue items come from Lead (assignedUserId / nextActionDueAt /
 *    buyingIntent) and FollowUpTask (scheduledFor / status / actionType).
 *    FollowUpTask has no assignee column, so a task belongs to whoever the
 *    lead is assigned to; unassigned-lead tasks sit in the open pool.
 *  - Shifts are AuditLog events (SHIFT_STARTED / SHIFT_ENDED) plus the
 *    member's isAvailable flag. There is no Shift table yet.
 *  - Handovers are AuditLog HANDOVER_CREATED events plus one FollowUpTask
 *    (actionType HANDOVER) per open lead, so the next setter sees the work
 *    in the same queue they already work. Acknowledgement is a
 *    HANDOVER_ACKNOWLEDGED audit event + cancelling those tasks.
 *
 * Schema needs for the durable version are listed in the Slice G report
 * (FollowUpTask.assignedUserId/priority, Shift, Handover tables).
 *
 * Every builder filters by organizationId itself: even if a caller passes
 * rows from another tenant by mistake, they are dropped here. Defence in
 * depth on top of org-scoped queries.
 */

export const TERMINAL_LEAD_STATUSES = ['WON', 'LOST'] as const;

export interface QueueLead {
  id: string;
  organizationId: string | null;
  name: string;
  status: string;
  assignedUserId: string | null;
  assignedRole?: string | null;
  nextAction?: string | null;
  nextActionDueAt?: Date | string | null;
  buyingIntent?: number | null;
  blockerStatus?: string | null;
  isArchived?: boolean | null;
  createdAt?: Date | string | null;
}

export interface QueueTask {
  id: string;
  organizationId: string;
  leadId: string;
  actionType: string;
  scheduledFor: Date | string;
  status: string;
  reason?: string | null;
}

export type QueueUrgency = 'OVERDUE' | 'DUE_NOW' | 'DUE_TODAY' | 'UPCOMING' | 'NO_DUE_DATE';

export interface QueueItem {
  leadId: string;
  leadName: string;
  status: string;
  assignedUserId: string | null;
  nextAction: string;
  dueAt: string | null;
  urgency: QueueUrgency;
  buyingIntent: number | null;
  blockedOnClient: boolean;
  openTaskCount: number;
  hasHandoverTask: boolean;
}

export interface SetterQueue {
  organizationId: string;
  setterUserId: string;
  generatedAt: string;
  /** Leads assigned to this setter, most urgent first. */
  mine: QueueItem[];
  /** Unassigned open leads the setter may claim (open pool). */
  pool: QueueItem[];
  counts: {
    mine: number;
    pool: number;
    overdue: number;
    dueNow: number;
    dueToday: number;
    blockedOnClient: number;
    handoverWaiting: number;
  };
  /** The single next thing to do, or null when the queue is clear. */
  nextUp: QueueItem | null;
}

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

function toTime(value: Date | string | null | undefined): number | null {
  if (!value) return null;
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? t : null;
}

export function classifyUrgency(dueAt: Date | string | null | undefined, now: Date): QueueUrgency {
  const due = toTime(dueAt);
  if (due === null) return 'NO_DUE_DATE';
  const delta = due - now.getTime();
  if (delta < 0) return 'OVERDUE';
  if (delta <= HOUR_MS) return 'DUE_NOW';
  if (delta <= DAY_MS) return 'DUE_TODAY';
  return 'UPCOMING';
}

const URGENCY_ORDER: Record<QueueUrgency, number> = {
  OVERDUE: 0,
  DUE_NOW: 1,
  DUE_TODAY: 2,
  UPCOMING: 3,
  NO_DUE_DATE: 4,
};

function compareQueueItems(a: QueueItem, b: QueueItem): number {
  const byUrgency = URGENCY_ORDER[a.urgency] - URGENCY_ORDER[b.urgency];
  if (byUrgency !== 0) return byUrgency;
  const aDue = toTime(a.dueAt) ?? Number.MAX_SAFE_INTEGER;
  const bDue = toTime(b.dueAt) ?? Number.MAX_SAFE_INTEGER;
  if (aDue !== bDue) return aDue - bDue;
  // Higher buying intent first when due times tie.
  return (b.buyingIntent ?? -1) - (a.buyingIntent ?? -1);
}

export function buildSetterQueue(params: {
  organizationId: string;
  setterUserId: string;
  leads: QueueLead[];
  tasks: QueueTask[];
  now?: Date;
  poolLimit?: number;
}): SetterQueue {
  const now = params.now ?? new Date();
  const poolLimit = Math.min(100, Math.max(1, params.poolLimit ?? 25));

  const openTasksByLead = new Map<string, QueueTask[]>();
  for (const task of params.tasks) {
    if (task.organizationId !== params.organizationId) continue; // tenant filter
    if (task.status !== 'PENDING') continue;
    const list = openTasksByLead.get(task.leadId) ?? [];
    list.push(task);
    openTasksByLead.set(task.leadId, list);
  }

  const mine: QueueItem[] = [];
  const pool: QueueItem[] = [];

  for (const lead of params.leads) {
    if (lead.organizationId !== params.organizationId) continue; // tenant filter
    if (lead.isArchived) continue;
    if ((TERMINAL_LEAD_STATUSES as readonly string[]).includes(lead.status)) continue;

    const tasks = openTasksByLead.get(lead.id) ?? [];
    const earliestTaskDue = tasks
      .map((t) => toTime(t.scheduledFor))
      .filter((t): t is number => t !== null)
      .sort((a, b) => a - b)[0];
    const leadDue = toTime(lead.nextActionDueAt);
    const dueMs =
      leadDue !== null && earliestTaskDue !== undefined
        ? Math.min(leadDue, earliestTaskDue)
        : leadDue ?? earliestTaskDue ?? null;

    const item: QueueItem = {
      leadId: lead.id,
      leadName: lead.name,
      status: lead.status,
      assignedUserId: lead.assignedUserId,
      nextAction:
        lead.nextAction?.trim() ||
        (lead.status === 'NEW' ? 'First contact' : 'Follow up'),
      dueAt: dueMs !== null ? new Date(dueMs).toISOString() : null,
      urgency: classifyUrgency(dueMs !== null ? new Date(dueMs) : null, now),
      buyingIntent: lead.buyingIntent ?? null,
      blockedOnClient: lead.blockerStatus === 'WAITING_ON_CLIENT',
      openTaskCount: tasks.length,
      hasHandoverTask: tasks.some((t) => t.actionType === 'HANDOVER'),
    };

    if (lead.assignedUserId === params.setterUserId) mine.push(item);
    else if (!lead.assignedUserId) pool.push(item);
    // Leads assigned to someone else are never in this setter's queue.
  }

  mine.sort(compareQueueItems);
  pool.sort(compareQueueItems);
  const trimmedPool = pool.slice(0, poolLimit);

  return {
    organizationId: params.organizationId,
    setterUserId: params.setterUserId,
    generatedAt: now.toISOString(),
    mine,
    pool: trimmedPool,
    counts: {
      mine: mine.length,
      pool: trimmedPool.length,
      overdue: mine.filter((i) => i.urgency === 'OVERDUE').length,
      dueNow: mine.filter((i) => i.urgency === 'DUE_NOW').length,
      dueToday: mine.filter((i) => i.urgency === 'DUE_TODAY').length,
      blockedOnClient: mine.filter((i) => i.blockedOnClient).length,
      handoverWaiting: mine.filter((i) => i.hasHandoverTask).length,
    },
    nextUp: mine[0] ?? trimmedPool[0] ?? null,
  };
}

// ---------------------------------------------------------------------------
// Shifts & handover (AuditLog-backed)
// ---------------------------------------------------------------------------

export const SHIFT_ACTIONS = {
  STARTED: 'SHIFT_STARTED',
  ENDED: 'SHIFT_ENDED',
  HANDOVER_CREATED: 'HANDOVER_CREATED',
  HANDOVER_ACKNOWLEDGED: 'HANDOVER_ACKNOWLEDGED',
} as const;

export interface ShiftEvent {
  action: string;
  actorId: string | null;
  organizationId: string;
  createdAt: Date | string;
  metadata?: string | null;
}

export interface ShiftState {
  onShift: boolean;
  shiftStartedAt: string | null;
  lastShiftEndedAt: string | null;
  /** Open handover waiting for this user (created by someone else, not yet acked by them). */
  pendingHandover: { fromUserId: string | null; createdAt: string; note: string | null } | null;
}

function parseMetadata(raw: string | null | undefined): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function deriveShiftState(params: {
  organizationId: string;
  userId: string;
  events: ShiftEvent[];
}): ShiftState {
  const events = params.events
    .filter((e) => e.organizationId === params.organizationId)
    .slice()
    .sort((a, b) => (toTime(a.createdAt) ?? 0) - (toTime(b.createdAt) ?? 0));

  let onShift = false;
  let shiftStartedAt: string | null = null;
  let lastShiftEndedAt: string | null = null;
  let pendingHandover: ShiftState['pendingHandover'] = null;

  for (const event of events) {
    const at = new Date(event.createdAt).toISOString();
    if (event.actorId === params.userId && event.action === SHIFT_ACTIONS.STARTED) {
      onShift = true;
      shiftStartedAt = at;
    } else if (event.actorId === params.userId && event.action === SHIFT_ACTIONS.ENDED) {
      onShift = false;
      lastShiftEndedAt = at;
      shiftStartedAt = null;
    } else if (event.action === SHIFT_ACTIONS.HANDOVER_CREATED && event.actorId !== params.userId) {
      const meta = parseMetadata(event.metadata);
      const toUserId = typeof meta.toUserId === 'string' ? meta.toUserId : null;
      // A handover addressed to a named person is only pending for them;
      // an unaddressed handover is pending for whoever starts next.
      if (!toUserId || toUserId === params.userId) {
        pendingHandover = {
          fromUserId: event.actorId,
          createdAt: at,
          note: typeof meta.note === 'string' ? meta.note : null,
        };
      }
    } else if (
      event.action === SHIFT_ACTIONS.HANDOVER_ACKNOWLEDGED &&
      event.actorId === params.userId
    ) {
      pendingHandover = null;
    }
  }

  return { onShift, shiftStartedAt, lastShiftEndedAt, pendingHandover };
}

export const HANDOVER_NOTE_MIN_LENGTH = 10;
export const HANDOVER_NOTE_MAX_LENGTH = 2000;

/**
 * A shift may only end with open due work if a real handover note exists —
 * "done for today" with overdue leads and no note is how leads die overnight.
 */
export function validateShiftEnd(params: {
  openDueCount: number;
  handoverNote?: string | null;
}): { ok: true; note: string | null } | { ok: false; error: string } {
  const note = params.handoverNote?.trim() || null;
  if (note && note.length > HANDOVER_NOTE_MAX_LENGTH) {
    return { ok: false, error: `Handover note is too long (max ${HANDOVER_NOTE_MAX_LENGTH} characters).` };
  }
  if (params.openDueCount > 0 && (!note || note.length < HANDOVER_NOTE_MIN_LENGTH)) {
    return {
      ok: false,
      error: `You have ${params.openDueCount} open due item(s). Leave a handover note (min ${HANDOVER_NOTE_MIN_LENGTH} characters) so the next setter can pick them up.`,
    };
  }
  return { ok: true, note };
}
