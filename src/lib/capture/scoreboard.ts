/**
 * Scoreboard aggregation (Slice A): CPL → conversation → qualified →
 * booked → showed → closed, with honest denominators and cost per stage.
 *
 * Pure module. The server layer (service.ts) turns Lead / Conversation /
 * Appointment / Deal / MetaInsightsDaily rows into the evidence rows
 * below; everything here is deterministic arithmetic over that evidence.
 *
 * Honesty rules:
 * - A stage count is evidence-based (a real conversation, appointment,
 *   completed meeting or won deal), never a status someone typed alone —
 *   except QUALIFIED, which accepts the deterministic verdict or a
 *   downstream stage that implies it.
 * - Conversion always shows its denominator. Cost per stage is null —
 *   rendered as "—" — when there is no recorded ad spend or the stage
 *   count is zero. Spend in different currencies is never mixed.
 */

import { CHANNEL_LABELS, type CaptureChannel } from './attribution';
import type { QualificationVerdict } from './scoring';

export const SCOREBOARD_STAGES = [
  'captured',
  'conversation',
  'qualified',
  'booked',
  'showed',
  'closed',
] as const;

export type ScoreboardStage = (typeof SCOREBOARD_STAGES)[number];

export const STAGE_LABELS: Record<ScoreboardStage, string> = {
  captured: 'Leads captured',
  conversation: 'In conversation',
  qualified: 'Qualified',
  booked: 'Booked a call',
  showed: 'Showed up',
  closed: 'Closed won',
};

export interface LeadStageEvidence {
  leadId: string;
  channel: CaptureChannel;
  campaignName: string | null;
  /** A conversation exists with at least one prospect message. */
  hasConversation: boolean;
  verdict: QualificationVerdict | null;
  leadStatus: string | null;
  /** Any non-cancelled appointment exists. */
  hasBooking: boolean;
  /** Any appointment completed (the prospect showed). */
  hasShowed: boolean;
  /** Any deal WON, or lead status WON. */
  hasClosed: boolean;
  disqualified: boolean;
}

export interface SpendRow {
  currency: string;
  /** Major units (e.g. naira, dollars), already converted from minor. */
  amount: number;
}

export interface StageStat {
  stage: ScoreboardStage;
  label: string;
  count: number;
  /** Previous stage count — the denominator for conversionFromPrevious. */
  denominator: number;
  conversionFromPrevious: number | null;
  conversionFromCaptured: number | null;
  /** Spend / count in the primary currency; null when unknown or zero. */
  costPerStage: number | null;
}

export interface ChannelStat {
  channel: CaptureChannel;
  label: string;
  captured: number;
  qualified: number;
  booked: number;
  closed: number;
}

export interface CampaignStat {
  campaignName: string;
  captured: number;
  qualified: number;
  booked: number;
  closed: number;
}

export interface Scoreboard {
  stages: StageStat[];
  /** Cost per captured lead — stages[0].costPerStage, named for the UI. */
  cpl: number | null;
  spend: { currency: string; amount: number } | null;
  /** Other currencies present in spend, excluded from cost maths. */
  otherSpendCurrencies: string[];
  byChannel: ChannelStat[];
  byCampaign: CampaignStat[];
  disqualified: number;
  needsInfo: number;
  /** The one dominant next action for the workspace. Human-owned. */
  nextAction: { label: string; href: string; reason: string };
}

const QUALIFIED_STATUSES = new Set(['QUALIFIED', 'OPPORTUNITY', 'SCHEDULED', 'PROPOSAL_SENT', 'WON']);

export function leadReachedStage(lead: LeadStageEvidence, stage: ScoreboardStage): boolean {
  switch (stage) {
    case 'captured':
      return true;
    case 'conversation':
      return lead.hasConversation || lead.hasBooking || lead.hasClosed;
    case 'qualified':
      return (
        lead.verdict === 'QUALIFIED'
        || QUALIFIED_STATUSES.has((lead.leadStatus || '').toUpperCase())
        || lead.hasBooking
        || lead.hasClosed
      ) && !lead.disqualified;
    case 'booked':
      return lead.hasBooking || lead.hasShowed || lead.hasClosed;
    case 'showed':
      return lead.hasShowed || lead.hasClosed;
    case 'closed':
      return lead.hasClosed;
  }
}

function ratio(numerator: number, denominator: number): number | null {
  return denominator > 0 ? numerator / denominator : null;
}

export function aggregateScoreboard(
  leads: LeadStageEvidence[],
  spendRows: SpendRow[],
): Scoreboard {
  // Spend: group by currency, never mix. Primary = largest recorded spend.
  const byCurrency = new Map<string, number>();
  for (const row of spendRows) {
    if (!row.currency || !(row.amount > 0)) continue;
    byCurrency.set(row.currency, (byCurrency.get(row.currency) || 0) + row.amount);
  }
  const sortedSpend = [...byCurrency.entries()].sort((a, b) => b[1] - a[1]);
  const spend = sortedSpend.length
    ? { currency: sortedSpend[0][0], amount: sortedSpend[0][1] }
    : null;
  const otherSpendCurrencies = sortedSpend.slice(1).map(([currency]) => currency);

  const counts = SCOREBOARD_STAGES.map(
    (stage) => leads.filter((lead) => leadReachedStage(lead, stage)).length,
  );

  const stages: StageStat[] = SCOREBOARD_STAGES.map((stage, i) => {
    const count = counts[i];
    const denominator = i === 0 ? count : counts[i - 1];
    return {
      stage,
      label: STAGE_LABELS[stage],
      count,
      denominator,
      conversionFromPrevious: i === 0 ? null : ratio(count, denominator),
      conversionFromCaptured: i === 0 ? null : ratio(count, counts[0]),
      costPerStage: spend && count > 0 ? spend.amount / count : null,
    };
  });

  const channelMap = new Map<CaptureChannel, ChannelStat>();
  const campaignMap = new Map<string, CampaignStat>();
  for (const lead of leads) {
    const channel = channelMap.get(lead.channel) || {
      channel: lead.channel, label: CHANNEL_LABELS[lead.channel],
      captured: 0, qualified: 0, booked: 0, closed: 0,
    };
    channel.captured += 1;
    if (leadReachedStage(lead, 'qualified')) channel.qualified += 1;
    if (leadReachedStage(lead, 'booked')) channel.booked += 1;
    if (leadReachedStage(lead, 'closed')) channel.closed += 1;
    channelMap.set(lead.channel, channel);

    const campaignName = lead.campaignName || 'No campaign recorded';
    const campaign = campaignMap.get(campaignName) || {
      campaignName, captured: 0, qualified: 0, booked: 0, closed: 0,
    };
    campaign.captured += 1;
    if (leadReachedStage(lead, 'qualified')) campaign.qualified += 1;
    if (leadReachedStage(lead, 'booked')) campaign.booked += 1;
    if (leadReachedStage(lead, 'closed')) campaign.closed += 1;
    campaignMap.set(campaignName, campaign);
  }

  const disqualified = leads.filter((l) => l.disqualified).length;
  const needsInfo = leads.filter((l) => l.verdict === 'NEEDS_INFO' || l.verdict === 'REVIEW').length;

  return {
    stages,
    cpl: stages[0].costPerStage,
    spend,
    otherSpendCurrencies,
    byChannel: [...channelMap.values()].sort((a, b) => b.captured - a.captured),
    byCampaign: [...campaignMap.values()].sort((a, b) => b.captured - a.captured).slice(0, 10),
    disqualified,
    needsInfo,
    nextAction: dominantNextAction(counts, needsInfo),
  };
}

/**
 * One dominant next action, chosen by where the funnel actually leaks.
 * Always a human action; AI drafts, humans send.
 */
export function dominantNextAction(
  counts: number[],
  needsInfo: number,
): { label: string; href: string; reason: string } {
  const [captured, conversation, qualified, booked, showed, closed] = counts;
  if (captured === 0) {
    return {
      label: 'Connect a lead source',
      href: '/settings',
      reason: 'No leads captured in this period. Connect Meta Lead Ads, Click-to-WhatsApp, or a landing-page form first.',
    };
  }
  if (conversation === 0 || conversation / captured < 0.5) {
    return {
      label: `Reply to ${captured - conversation} lead${captured - conversation === 1 ? '' : 's'} with no conversation`,
      href: '/inbox',
      reason: `${conversation} of ${captured} captured leads are in conversation. Speed of first human reply decides this stage.`,
    };
  }
  if (needsInfo > 0 && qualified / Math.max(conversation, 1) < 0.5) {
    return {
      label: `Qualify ${needsInfo} lead${needsInfo === 1 ? '' : 's'} waiting on answers`,
      href: '/inbox',
      reason: `${qualified} of ${conversation} conversations are qualified. Ask the missing questions — AI can draft, you send.`,
    };
  }
  if (booked === 0 || booked / Math.max(qualified, 1) < 0.5) {
    return {
      label: `Offer a booked call to ${Math.max(qualified - booked, 0)} qualified lead${qualified - booked === 1 ? '' : 's'}`,
      href: '/inbox',
      reason: `${booked} of ${qualified} qualified leads have booked. A clear call offer is the next move.`,
    };
  }
  if (showed / Math.max(booked, 1) < 0.6) {
    return {
      label: 'Confirm upcoming calls before they no-show',
      href: '/appointments',
      reason: `${showed} of ${booked} booked calls showed. A human confirmation message lifts show rate.`,
    };
  }
  if (closed === 0) {
    return {
      label: 'Follow up every showed call to a decision',
      href: '/pipeline',
      reason: `${showed} calls showed and none closed yet. Every showed call deserves a next step or a clear no.`,
    };
  }
  return {
    label: 'Keep the funnel moving — review qualified leads',
    href: '/inbox',
    reason: `${closed} closed from ${captured} captured. Protect response speed and qualification quality as volume grows.`,
  };
}
