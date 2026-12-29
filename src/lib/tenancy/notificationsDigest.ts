/**
 * Notifications digest — pure builder + text renderer.
 *
 * Turns tenant events (audit rows, due tasks, appointments) into one
 * batched digest per recipient role instead of a ping per event.
 * Role filtering is the safety property:
 *  - SETTER/CLOSER only ever see their own due work and handovers.
 *    Billing, token, team-admin and export events are never routed to them.
 *  - VIEWER sees outcome-level items only (bookings, wins, blockers),
 *    never individual setter activity.
 *  - OWNER/ADMIN/MANAGER see operational items; billing/token events go
 *    to OWNER/ADMIN only.
 *
 * This module does not send anything. Wiring it to email/WhatsApp delivery
 * (and a schedule) is a follow-up; the existing internal-alert router in
 * src/lib/notifications/router.ts is for CloseCraft staff inboxes, not
 * tenant recipients.
 */
import { normalizeTenantRole, TenantRole } from './roles';

export type DigestEventKind =
  | 'LEAD_DUE'
  | 'LEAD_OVERDUE'
  | 'HANDOVER'
  | 'APPOINTMENT_BOOKED'
  | 'APPOINTMENT_SOON'
  | 'DEAL_WON'
  | 'BLOCKER_WAITING_ON_CLIENT'
  | 'TEAM_INVITE'
  | 'TEAM_MEMBER_REMOVED'
  | 'BILLING'
  | 'INTEGRATION_TOKEN'
  | 'DATA_EXPORT'
  | 'NEW_LEAD';

export interface DigestEvent {
  kind: DigestEventKind;
  organizationId: string;
  /** User the event concerns, when it is personal (setter queue items). */
  subjectUserId?: string | null;
  title: string;
  detail?: string | null;
  at: Date | string;
  /** Stable dedupe key; repeats collapse into one line with a count. */
  dedupeKey?: string;
}

export type DigestBucket = 'urgent' | 'today' | 'fyi';

export interface NotificationsDigest {
  organizationId: string;
  recipientRole: TenantRole;
  recipientUserId: string | null;
  generatedAt: string;
  buckets: Record<DigestBucket, Array<{ kind: DigestEventKind; title: string; detail: string | null; count: number }>>;
  totalEvents: number;
  suppressedEvents: number;
  subject: string;
}

const KIND_BUCKET: Record<DigestEventKind, DigestBucket> = {
  LEAD_OVERDUE: 'urgent',
  BLOCKER_WAITING_ON_CLIENT: 'urgent',
  LEAD_DUE: 'today',
  HANDOVER: 'today',
  APPOINTMENT_SOON: 'today',
  APPOINTMENT_BOOKED: 'fyi',
  DEAL_WON: 'fyi',
  NEW_LEAD: 'fyi',
  TEAM_INVITE: 'fyi',
  TEAM_MEMBER_REMOVED: 'fyi',
  BILLING: 'fyi',
  INTEGRATION_TOKEN: 'fyi',
  DATA_EXPORT: 'fyi',
};

/** Kinds each role may receive. Anything not listed is suppressed. */
const ROLE_KINDS: Record<TenantRole, DigestEventKind[]> = {
  OWNER: [
    'LEAD_OVERDUE', 'BLOCKER_WAITING_ON_CLIENT', 'APPOINTMENT_BOOKED',
    'APPOINTMENT_SOON', 'DEAL_WON', 'NEW_LEAD', 'TEAM_INVITE',
    'TEAM_MEMBER_REMOVED', 'BILLING', 'INTEGRATION_TOKEN', 'DATA_EXPORT',
    'HANDOVER',
  ],
  ADMIN: [
    'LEAD_OVERDUE', 'BLOCKER_WAITING_ON_CLIENT', 'APPOINTMENT_BOOKED',
    'APPOINTMENT_SOON', 'DEAL_WON', 'NEW_LEAD', 'TEAM_INVITE',
    'TEAM_MEMBER_REMOVED', 'BILLING', 'INTEGRATION_TOKEN', 'DATA_EXPORT',
    'HANDOVER',
  ],
  MANAGER: [
    'LEAD_OVERDUE', 'LEAD_DUE', 'BLOCKER_WAITING_ON_CLIENT',
    'APPOINTMENT_BOOKED', 'APPOINTMENT_SOON', 'DEAL_WON', 'NEW_LEAD',
    'TEAM_INVITE', 'TEAM_MEMBER_REMOVED', 'HANDOVER',
  ],
  // Personal queue only — subjectUserId must match the recipient.
  SETTER: ['LEAD_OVERDUE', 'LEAD_DUE', 'HANDOVER', 'APPOINTMENT_SOON'],
  CLOSER: ['LEAD_OVERDUE', 'LEAD_DUE', 'HANDOVER', 'APPOINTMENT_SOON', 'DEAL_WON'],
  MEMBER: ['LEAD_OVERDUE', 'LEAD_DUE', 'APPOINTMENT_BOOKED', 'DEAL_WON', 'NEW_LEAD'],
  // Outcome-level only.
  VIEWER: ['APPOINTMENT_BOOKED', 'DEAL_WON', 'BLOCKER_WAITING_ON_CLIENT', 'NEW_LEAD'],
  EXTERNAL_PROFESSIONAL: ['LEAD_OVERDUE', 'LEAD_DUE', 'HANDOVER', 'APPOINTMENT_SOON'],
};

const PERSONAL_KINDS: DigestEventKind[] = ['LEAD_DUE', 'LEAD_OVERDUE', 'HANDOVER'];

export function buildNotificationsDigest(params: {
  organizationId: string;
  recipientRole: string;
  recipientUserId?: string | null;
  events: DigestEvent[];
  now?: Date;
  maxPerBucket?: number;
}): NotificationsDigest {
  const role = normalizeTenantRole(params.recipientRole);
  if (!role) throw new Error('Unknown recipient role for notifications digest.');
  const now = params.now ?? new Date();
  const maxPerBucket = Math.min(50, Math.max(1, params.maxPerBucket ?? 10));
  const allowed = new Set(ROLE_KINDS[role]);
  const isQueueWorker = role === 'SETTER' || role === 'CLOSER' || role === 'EXTERNAL_PROFESSIONAL';

  const buckets: NotificationsDigest['buckets'] = { urgent: [], today: [], fyi: [] };
  const seen = new Map<string, { bucket: DigestBucket; index: number }>();
  let totalEvents = 0;
  let suppressedEvents = 0;

  const sorted = params.events
    .slice()
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

  for (const event of sorted) {
    if (event.organizationId !== params.organizationId) {
      suppressedEvents += 1; // cross-tenant rows never enter a digest
      continue;
    }
    if (!allowed.has(event.kind)) {
      suppressedEvents += 1;
      continue;
    }
    if (
      isQueueWorker &&
      PERSONAL_KINDS.includes(event.kind) &&
      event.subjectUserId &&
      params.recipientUserId &&
      event.subjectUserId !== params.recipientUserId
    ) {
      suppressedEvents += 1; // another setter's queue is not your business
      continue;
    }

    totalEvents += 1;
    const bucket = KIND_BUCKET[event.kind];
    const key = event.dedupeKey ?? `${event.kind}:${event.title}`;
    const existing = seen.get(key);
    if (existing) {
      buckets[existing.bucket][existing.index].count += 1;
      continue;
    }
    if (buckets[bucket].length >= maxPerBucket) continue;
    seen.set(key, { bucket, index: buckets[bucket].length });
    buckets[bucket].push({
      kind: event.kind,
      title: event.title,
      detail: event.detail ?? null,
      count: 1,
    });
  }

  const urgentCount = buckets.urgent.reduce((sum, i) => sum + i.count, 0);
  const subject =
    totalEvents === 0
      ? 'All clear — nothing needs your attention'
      : urgentCount > 0
        ? `${urgentCount} urgent item${urgentCount === 1 ? '' : 's'} need attention`
        : `Your update: ${totalEvents} item${totalEvents === 1 ? '' : 's'}`;

  return {
    organizationId: params.organizationId,
    recipientRole: role,
    recipientUserId: params.recipientUserId ?? null,
    generatedAt: now.toISOString(),
    buckets,
    totalEvents,
    suppressedEvents,
    subject,
  };
}

/** Plain-text rendering suitable for email or WhatsApp. */
export function renderNotificationsDigestText(digest: NotificationsDigest): string {
  const lines: string[] = [digest.subject, ''];
  const sections: Array<[DigestBucket, string]> = [
    ['urgent', 'Needs attention now'],
    ['today', 'Today'],
    ['fyi', 'For your information'],
  ];
  for (const [bucket, heading] of sections) {
    const items = digest.buckets[bucket];
    if (items.length === 0) continue;
    lines.push(heading);
    for (const item of items) {
      const suffix = item.count > 1 ? ` (×${item.count})` : '';
      lines.push(`- ${item.title}${suffix}${item.detail ? ` — ${item.detail}` : ''}`);
    }
    lines.push('');
  }
  if (digest.totalEvents === 0) {
    lines.push('No overdue follow-ups, blockers, or new bookings in this period.');
  }
  return lines.join('\n').trim();
}

/**
 * Quiet-hours check for digest delivery scheduling. Hours are local to the
 * recipient; the caller supplies the recipient's current local hour.
 * Urgent items may bypass quiet hours only when explicitly allowed.
 */
export function shouldSendDigestNow(params: {
  localHour: number;
  quietStartHour?: number;
  quietEndHour?: number;
  hasUrgent: boolean;
  urgentBypassesQuietHours?: boolean;
}): boolean {
  const start = params.quietStartHour ?? 22;
  const end = params.quietEndHour ?? 7;
  const hour = ((params.localHour % 24) + 24) % 24;
  const inQuiet = start > end ? hour >= start || hour < end : hour >= start && hour < end;
  if (!inQuiet) return true;
  return Boolean(params.hasUrgent && params.urgentBypassesQuietHours);
}
