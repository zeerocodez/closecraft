/**
 * Pure helpers for the Results summary (Phase 4). No database access —
 * the DAL in src/lib/dal/results.ts fetches, these functions compute.
 */

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Minutes between the first inbound (PROSPECT) message and the first
 * outbound reply (HUMAN or AI) that follows it. `messages` must be in
 * chronological order. Returns null when there is no inbound message or
 * no reply yet — an unanswered enquiry is not a response time.
 */
export function firstReplyMinutes(
  messages: { senderType: string; createdAt: Date }[]
): number | null {
  const firstInbound = messages.find((m) => m.senderType === 'PROSPECT');
  if (!firstInbound) return null;
  const firstOutbound = messages.find(
    (m) => m.senderType !== 'PROSPECT' && m.createdAt >= firstInbound.createdAt
  );
  if (!firstOutbound) return null;
  return (firstOutbound.createdAt.getTime() - firstInbound.createdAt.getTime()) / 60000;
}

/** "12 min" / "1.5 hrs" / "2 days" — or an em dash when there is no data. */
export function formatReplyTime(minutes: number | null): string {
  if (minutes === null) return '—';
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))} min`;
  if (minutes < 60 * 24) {
    const hrs = minutes / 60;
    return `${Number.isInteger(hrs) ? hrs : hrs.toFixed(1)} hrs`;
  }
  const days = minutes / (60 * 24);
  return `${Number.isInteger(days) ? days : days.toFixed(1)} days`;
}
