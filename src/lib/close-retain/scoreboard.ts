// Revenue scoreboard: showed -> proposal -> closed -> retained/reactivated.
//
// Every rate carries its denominator in the open. A rate with a zero
// denominator is null (shown as "—"), never 0% and never invented.

export interface ScoreboardInput {
  /** Appointments the prospect actually showed up to (status COMPLETED). */
  showed: number;
  /** Leads/deals that reached a proposal (Deal PROPOSAL/NEGOTIATION/WON/LOST or Lead PROPOSAL_SENT/WON). */
  proposals: number;
  /** Closed-won (Deal WON or Lead WON). */
  closed: number;
  /** Won customers with a retained order (CustomerOrder present). */
  retained: number;
  /** Reactivation conversions (campaign convertedCount / positive outcomes). */
  reactivated: number;
}

export interface ScoreboardRow {
  key: 'SHOWED' | 'PROPOSAL' | 'CLOSED' | 'RETAINED_REACTIVATED';
  label: string;
  count: number;
  /** Denominator this count is measured against (previous step). */
  denominator: number | null;
  denominatorLabel: string | null;
  /** count / denominator, or null when denominator is 0/absent. */
  rate: number | null;
}

const rate = (count: number, denominator: number | null): number | null =>
  denominator === null || denominator === 0 ? null : count / denominator;

export function buildScoreboard(input: ScoreboardInput): ScoreboardRow[] {
  const retainedReactivated = input.retained + input.reactivated;
  return [
    { key: 'SHOWED', label: 'Showed up', count: input.showed, denominator: null, denominatorLabel: null, rate: null },
    { key: 'PROPOSAL', label: 'Reached proposal', count: input.proposals, denominator: input.showed, denominatorLabel: 'of those who showed', rate: rate(input.proposals, input.showed) },
    { key: 'CLOSED', label: 'Closed', count: input.closed, denominator: input.proposals, denominatorLabel: 'of proposals', rate: rate(input.closed, input.proposals) },
    { key: 'RETAINED_REACTIVATED', label: 'Retained / reactivated', count: retainedReactivated, denominator: input.closed, denominatorLabel: 'of closed', rate: rate(retainedReactivated, input.closed) },
  ];
}

export function formatRate(r: number | null): string {
  return r === null ? '—' : `${Math.round(r * 100)}%`;
}
