/**
 * Response SLA + qualification metrics for the Inbox (30 Dec 2026).
 *
 * World-standard pattern (Respond.io assignment/escalation, Gallabox
 * "reply in seconds, qualify in minutes", Podium AI-answers/books):
 * the promise is only real if the team can SEE the clock. CloseCraft
 * promises an instant acknowledgement plus a named human reply
 * within 15 minutes in coverage (a human under a minute is not
 * feasible — Emmanuel, 30 Dec 2026). The acknowledgement (sender
 * AI_ACK) never clears this clock; only a substantive HUMAN/AI
 * reply does. Every conversation waiting on a human carries a
 * live waiting clock:
 *   <10m  ok       — inside the 15-minute human SLA
 *   10–15m due     — backup alerted, reply now
 *   >=15m escalate — manager takes over
 * Pure functions, shared by list cards, header and tests. Derived only
 * from real message timestamps — never guessed.
 */

export type SlaLevel = 'ok' | 'due' | 'overdue' | 'escalate' | 'none';

export interface SlaState {
  waiting: boolean;
  minutes: number;
  level: SlaLevel;
  label: string;
}

interface SlaMessage {
  senderType?: string | null;
  createdAt?: string | Date | null;
}

interface SlaLead {
  optedOutOfMarketing?: boolean | null;
  status?: string | null;
  conversations?: Array<{ messages?: SlaMessage[] | null }> | null;
  qualificationData?: {
    budget?: string | null;
    need?: string | null;
    timeline?: string | null;
    authority?: string | null;
  } | null;
}

const CLOSED = new Set(['WON', 'LOST', 'DISQUALIFIED', 'CLOSED']);

export function formatWaiting(minutes: number): string {
  if (minutes < 1) return 'under 1m';
  if (minutes < 60) return `${Math.floor(minutes)}m`;
  const h = Math.floor(minutes / 60);
  const m = Math.floor(minutes % 60);
  return m ? `${h}h ${m}m` : `${h}h`;
}

export function responseSla(lead: SlaLead, now: Date = new Date()): SlaState {
  if (lead.optedOutOfMarketing || CLOSED.has(String(lead.status || '').toUpperCase())) {
    return { waiting: false, minutes: 0, level: 'none', label: '' };
  }
  const messages: SlaMessage[] = [];
  for (const conv of lead.conversations || []) {
    for (const msg of conv.messages || []) messages.push(msg);
  }
  messages.sort(
    (a, b) =>
      (a.createdAt ? new Date(a.createdAt).getTime() : 0) -
      (b.createdAt ? new Date(b.createdAt).getTime() : 0)
  );
  const lastProspect = [...messages].reverse().find((m) => m.senderType === 'PROSPECT');
  if (!lastProspect?.createdAt) return { waiting: false, minutes: 0, level: 'none', label: '' };
  const lastOutbound = [...messages]
    .reverse()
    .find((m) => m.senderType === 'HUMAN' || m.senderType === 'AI');
  const prospectAt = new Date(lastProspect.createdAt).getTime();
  const outboundAt = lastOutbound?.createdAt ? new Date(lastOutbound.createdAt).getTime() : 0;
  if (outboundAt >= prospectAt) return { waiting: false, minutes: 0, level: 'none', label: '' };

  const minutes = Math.max(0, (now.getTime() - prospectAt) / 60000);
  const waited = formatWaiting(minutes);
  if (minutes < 10) return { waiting: true, minutes, level: 'ok', label: `Waiting ${waited} — human reply within 15 min` };
  if (minutes < 15) return { waiting: true, minutes, level: 'due', label: `Waiting ${waited} — backup alerted, reply now` };
  return { waiting: true, minutes, level: 'escalate', label: `Waiting ${waited} — manager take over` };
}

/** Priority order: longest-waiting enquiry first, then most recent. */
export function slaPriority<T extends SlaLead & { updatedAt?: string | Date | null }>(
  leads: T[],
  now: Date = new Date()
): T[] {
  return [...leads].sort((a, b) => {
    const sa = responseSla(a, now);
    const sb = responseSla(b, now);
    if (sa.waiting !== sb.waiting) return sa.waiting ? -1 : 1;
    if (sa.waiting && sb.waiting && sa.minutes !== sb.minutes) return sb.minutes - sa.minutes;
    const ua = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
    const ub = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
    return ub - ua;
  });
}

export interface QualificationField {
  key: 'need' | 'budget' | 'timeline' | 'authority';
  label: string;
  value: string | null;
  known: boolean;
}

/** Values the old extractor invented; they are not evidence. */
const PLACEHOLDERS = new Set([
  'pending discovery', 'contact / pending discovery', 'individual',
  'flexible', '1-3 months', '1-3 months (pending discovery)',
  'stated in notes', 'general inquiry', 'revenue & sales pipeline automation',
  'executive decision maker (stated/inferred)', 'evaluator / manager (inferred)',
  'not yet established (pending discovery)', 'unknown', 'n/a', 'none',
]);
export function isQualificationPlaceholder(value: string): boolean {
  return PLACEHOLDERS.has(value.trim().toLowerCase());
}

/** The four qualification metrics, plainly: what we know, what to ask. */
export function qualificationMetrics(lead: SlaLead): {
  answered: number;
  total: number;
  fields: QualificationField[];
  missing: string[];
} {
  const q = lead.qualificationData || {};
  const fields: QualificationField[] = (
    [
      ['need', 'Need'],
      ['budget', 'Budget'],
      ['timeline', 'Timeline'],
      ['authority', 'Decision-maker'],
    ] as const
  ).map(([key, label]) => {
    const raw = q[key];
    const trimmed = typeof raw === 'string' && raw.trim() ? raw.trim() : null;
    // Unknown until evidence or a human confirms it: legacy extractor
    // placeholders/inferences stored in the DB never count as known.
    const value = trimmed && !isQualificationPlaceholder(trimmed) ? trimmed : null;
    return { key, label, value, known: !!value };
  });
  return {
    answered: fields.filter((f) => f.known).length,
    total: fields.length,
    fields,
    missing: fields.filter((f) => !f.known).map((f) => f.label),
  };
}
