// Close-support + Retain/Reactivate revenue engine (Slice D).
// Pure, deterministic mapping of EXISTING models onto the seven revenue
// stages. No new tables: Lead / Deal / Appointment / ReactivationMessage /
// CustomerOrder carry every signal used here.

export const REVENUE_STAGES = [
  'ATTRACT',
  'CAPTURE',
  'RESPOND',
  'QUALIFY',
  'BOOK',
  'CLOSE_SUPPORT',
  'RETAIN_REACTIVATE',
] as const;

export type RevenueStage = (typeof REVENUE_STAGES)[number];

export const STAGE_LABELS: Record<RevenueStage, string> = {
  ATTRACT: 'Attract',
  CAPTURE: 'Capture',
  RESPOND: 'Respond',
  QUALIFY: 'Qualify',
  BOOK: 'Book',
  CLOSE_SUPPORT: 'Close-support',
  RETAIN_REACTIVATE: 'Retain / Reactivate',
};

export interface LeadSignals {
  status: string; // NEW, CONTACTED, QUALIFIED, PROPOSAL_SENT, WON, LOST
  source?: string | null;
  hasConversation: boolean;
  hasQualification: boolean;
  appointmentStatuses: string[]; // SCHEDULED, CONFIRMED, COMPLETED, NO_SHOW, CANCELLED
  dealStages: string[]; // OPPORTUNITY, PROPOSAL, NEGOTIATION, WON, LOST
  reactivationOutcomes: (string | null)[]; // responseOutcome values
  hasOrder: boolean; // a CustomerOrder exists (retained revenue)
}

/**
 * Furthest stage a lead has demonstrably reached, from recorded evidence
 * only. A lead with no evidence beyond existing sits at CAPTURE (it was
 * captured); ATTRACT is the pre-capture audience and is never assigned to
 * a stored lead.
 */
export function furthestStage(s: LeadSignals): RevenueStage {
  const won = s.status === 'WON' || s.dealStages.includes('WON');
  const reactivated = s.reactivationOutcomes.some(
    (o) => o === 'STILL_INTERESTED' || o === 'WANTS_PRICING' || o === 'CALLBACK_REQUESTED',
  );
  if (won || s.hasOrder || reactivated) return 'RETAIN_REACTIVATE';

  const inClose =
    s.status === 'PROPOSAL_SENT' ||
    s.dealStages.some((d) => d === 'PROPOSAL' || d === 'NEGOTIATION') ||
    s.appointmentStatuses.includes('COMPLETED');
  if (inClose) return 'CLOSE_SUPPORT';

  if (s.appointmentStatuses.some((a) => a === 'SCHEDULED' || a === 'CONFIRMED')) return 'BOOK';
  if (s.status === 'QUALIFIED' || s.hasQualification) return 'QUALIFY';
  if (s.status === 'CONTACTED' || s.hasConversation) return 'RESPOND';
  return 'CAPTURE';
}

export interface StageCount {
  stage: RevenueStage;
  label: string;
  leads: number;
}

/** Counts of leads whose furthest stage is each stage (ATTRACT always 0 for stored leads). */
export function stageCounts(all: LeadSignals[]): StageCount[] {
  const counts = new Map<RevenueStage, number>(REVENUE_STAGES.map((s) => [s, 0]));
  for (const s of all) counts.set(furthestStage(s), (counts.get(furthestStage(s)) ?? 0) + 1);
  return REVENUE_STAGES.map((stage) => ({ stage, label: STAGE_LABELS[stage], leads: counts.get(stage) ?? 0 }));
}
