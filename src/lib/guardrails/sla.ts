/**
 * First-response SLA calculation (Slice C guardrails, 29 Dec 2026).
 *
 * Pure functions — no DB, no clock of their own — so the breach maths
 * is unit-testable and identical wherever it is surfaced (Settings
 * guardrails panel today; any future scoreboard must reuse this, not
 * re-derive it).
 *
 * Definitions, stated plainly so the numbers never overclaim:
 * - The clock starts when the lead/enquiry was created in CloseCraft
 *   (`Lead.createdAt`). For WhatsApp enquiries that is when the
 *   webhook recorded them, which is the first moment the workspace
 *   could have responded inside the platform.
 * - A "first response" is the first outbound message that actually
 *   left the platform (status SENT or DELIVERED, sender HUMAN or AI).
 *   Callers must apply that filter when resolving `firstResponseAt`;
 *   dry-run logs, failed and cancelled attempts are NOT responses —
 *   the prospect never saw them.
 * - A lead that opted out (STOP) before any response is excluded from
 *   the denominator by the caller: no response is owed to someone who
 *   asked us to stop, and counting them would punish compliance.
 */

export type FirstResponseSlaStatus =
  /** Responded at or before the target. */
  | 'MET'
  /** Responded, but after the target had already passed. */
  | 'BREACHED_RESPONDED'
  /** No response yet and the target has passed — breach in progress. */
  | 'BREACHED_WAITING'
  /** No response yet, still inside the target window. */
  | 'WITHIN_SLA_WAITING';

export interface FirstResponseSlaInput {
  leadCreatedAt: Date;
  /** First outbound SENT/DELIVERED message time, or null if none. */
  firstResponseAt: Date | null;
  now: Date;
  targetMinutes: number;
}

export interface FirstResponseSlaResult {
  status: FirstResponseSlaStatus;
  /** Minutes from lead creation to first response; null if waiting. */
  responseMinutes: number | null;
  /** Minutes the lead has been waiting (or waited, if responded). */
  elapsedMinutes: number;
  /** Minutes left before breach; 0 once breached. Null if responded. */
  remainingMinutes: number | null;
  /** When the breach happens/happened. */
  breachAt: Date;
  targetMinutes: number;
}

const MINUTE_MS = 60_000;

export function computeFirstResponseSla(input: FirstResponseSlaInput): FirstResponseSlaResult {
  const targetMinutes = Math.max(1, Math.round(input.targetMinutes) || 1);
  const createdMs = input.leadCreatedAt.getTime();
  const breachAt = new Date(createdMs + targetMinutes * MINUTE_MS);

  if (input.firstResponseAt) {
    const responseMinutes = Math.max(
      0,
      (input.firstResponseAt.getTime() - createdMs) / MINUTE_MS
    );
    return {
      status: responseMinutes <= targetMinutes ? 'MET' : 'BREACHED_RESPONDED',
      responseMinutes,
      elapsedMinutes: responseMinutes,
      remainingMinutes: null,
      breachAt,
      targetMinutes,
    };
  }

  const elapsedMinutes = Math.max(0, (input.now.getTime() - createdMs) / MINUTE_MS);
  const breached = elapsedMinutes > targetMinutes;
  return {
    status: breached ? 'BREACHED_WAITING' : 'WITHIN_SLA_WAITING',
    responseMinutes: null,
    elapsedMinutes,
    remainingMinutes: breached ? 0 : targetMinutes - elapsedMinutes,
    breachAt,
    targetMinutes,
  };
}

export interface FirstResponseSlaRow {
  leadId: string;
  leadCreatedAt: Date;
  firstResponseAt: Date | null;
}

export interface FirstResponseSlaSummary {
  targetMinutes: number;
  /** Leads counted (opted-out leads already excluded by the caller). */
  totalLeads: number;
  responded: number;
  met: number;
  breachedResponded: number;
  breachedWaiting: number;
  withinSlaWaiting: number;
  /** Breaches (responded-late + still-waiting) as % of total; null if no leads. */
  breachRatePct: number | null;
  /** Median first-response time across responded leads; null if none. */
  medianResponseMinutes: number | null;
  /** 90th-percentile first-response time across responded leads; null if none. */
  p90ResponseMinutes: number | null;
  /** Lead ids currently breaching while waiting, oldest breach first (capped). */
  breachedWaitingLeadIds: string[];
}

function percentile(sorted: number[], p: number): number | null {
  if (sorted.length === 0) return null;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

export function summarizeFirstResponseSla(
  rows: FirstResponseSlaRow[],
  targetMinutes: number,
  now: Date,
  breachedWaitingCap = 50
): FirstResponseSlaSummary {
  const target = Math.max(1, Math.round(targetMinutes) || 1);
  let met = 0;
  let breachedResponded = 0;
  let breachedWaiting = 0;
  let withinSlaWaiting = 0;
  const responseTimes: number[] = [];
  const breachedWaitingRows: { leadId: string; breachAt: number }[] = [];

  for (const row of rows) {
    const r = computeFirstResponseSla({
      leadCreatedAt: row.leadCreatedAt,
      firstResponseAt: row.firstResponseAt,
      now,
      targetMinutes: target,
    });
    switch (r.status) {
      case 'MET':
        met += 1;
        break;
      case 'BREACHED_RESPONDED':
        breachedResponded += 1;
        break;
      case 'BREACHED_WAITING':
        breachedWaiting += 1;
        breachedWaitingRows.push({ leadId: row.leadId, breachAt: r.breachAt.getTime() });
        break;
      case 'WITHIN_SLA_WAITING':
        withinSlaWaiting += 1;
        break;
    }
    if (r.responseMinutes !== null) responseTimes.push(r.responseMinutes);
  }

  responseTimes.sort((a, b) => a - b);
  breachedWaitingRows.sort((a, b) => a.breachAt - b.breachAt);

  const totalLeads = rows.length;
  const breaches = breachedResponded + breachedWaiting;
  return {
    targetMinutes: target,
    totalLeads,
    responded: met + breachedResponded,
    met,
    breachedResponded,
    breachedWaiting,
    withinSlaWaiting,
    breachRatePct: totalLeads === 0 ? null : Math.round((breaches / totalLeads) * 1000) / 10,
    medianResponseMinutes: percentile(responseTimes, 50),
    p90ResponseMinutes: percentile(responseTimes, 90),
    breachedWaitingLeadIds: breachedWaitingRows.slice(0, breachedWaitingCap).map((r) => r.leadId),
  };
}
