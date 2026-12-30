/**
 * Capture + Qualify + Scoreboard service (Slice A).
 *
 * Server layer over the pure libs in this folder. Uses only existing
 * models — Lead, QualificationData, Conversation/Message, Appointment,
 * Deal, MetaInsightsDaily, Organization.qualificationPolicy — so this
 * slice needs no schema migration.
 *
 * Every write here is failure-isolated by its callers: attribution and
 * scoring must never break lead ingestion. Nothing here sends a message;
 * AI drafts elsewhere, humans send.
 */

import {
  mergeCustomData,
  normalizeAttribution,
  parseCustomData,
  readAttribution,
  type AttributionInput,
  type CaptureAttribution,
} from './attribution';
import {
  parseQualificationConfig,
  scoreLead,
  type QualificationResult,
  type QualificationVerdict,
  type TenantQualificationConfig,
} from './scoring';
import {
  aggregateScoreboard,
  type LeadStageEvidence,
  type Scoreboard,
  type SpendRow,
} from './scoreboard';

/** Structural db surface so tests can drive this with an in-memory fake. */
export interface CaptureDb {
  lead: {
    findUnique(args: any): Promise<any>;
    findMany(args: any): Promise<any[]>;
    update(args: any): Promise<any>;
  };
  qualificationData: {
    findUnique(args: any): Promise<any>;
    upsert(args: any): Promise<any>;
  };
  organization: {
    findUnique(args: any): Promise<any>;
  };
  metaInsightsDaily: {
    groupBy(args: any): Promise<any[]>;
  };
}

export interface RecordCaptureResult {
  attribution: CaptureAttribution;
  qualification: QualificationResult;
}

/**
 * Record first-touch attribution + deterministic qualification for a lead.
 *
 * First-touch wins: if a capture record already exists it is kept (a later
 * WhatsApp message must not overwrite the ad that produced the lead), but
 * qualification is always re-scored on the latest evidence.
 */
export async function recordCapture(
  db: CaptureDb,
  leadId: string,
  input: AttributionInput,
): Promise<RecordCaptureResult | null> {
  const lead = await db.lead.findUnique({
    where: { id: leadId },
    include: { qualificationData: true, organization: { select: { qualificationPolicy: true } } },
  });
  if (!lead || !lead.organizationId) return null;

  const existing = parseCustomData(lead.qualificationData?.customData);
  const hasCapture = Boolean(existing.capture && typeof existing.capture === 'object');
  const attribution = hasCapture
    ? readAttribution(lead)
    : normalizeAttribution({ ...input, capturedAt: input.capturedAt || lead.createdAt });

  const config = parseQualificationConfig(lead.organization?.qualificationPolicy);
  const qualification = scoreLead(config, {
    message: lead.message,
    answersText: typeof existing.answersText === 'string' ? existing.answersText : null,
    budget: lead.qualificationData?.budget,
    need: lead.qualificationData?.need,
    timeline: lead.qualificationData?.timeline,
    authority: lead.qualificationData?.authority,
    estimatedValue: lead.estimatedValue,
    optedOut: Boolean(lead.optedOutOfMarketing),
  });

  const customData = mergeCustomData(lead.qualificationData?.customData, {
    capture: attribution,
    qualification,
  });
  await db.qualificationData.upsert({
    where: { leadId },
    create: { leadId, customData },
    update: { customData },
  });

  // Canonical channel on Lead.source, and Meta ids into the existing meta*
  // columns when the capture route did not already set them. Never
  // overwrite a first-touch source with a later generic one.
  const leadPatch: Record<string, unknown> = {};
  if (!hasCapture && attribution.channel !== 'UNKNOWN') leadPatch.source = attribution.sourceLabel;
  if (attribution.campaignId && !lead.metaCampaignId) leadPatch.metaCampaignId = attribution.campaignId;
  if (attribution.campaignName && !lead.metaCampaignName) leadPatch.metaCampaignName = attribution.campaignName;
  if (attribution.adSetId && !lead.metaAdSetId) leadPatch.metaAdSetId = attribution.adSetId;
  if (attribution.adSetName && !lead.metaAdSetName) leadPatch.metaAdSetName = attribution.adSetName;
  if (attribution.adId && !lead.metaAdId) leadPatch.metaAdId = attribution.adId;
  if (attribution.adName && !lead.metaAdName) leadPatch.metaAdName = attribution.adName;
  if (attribution.formId && !lead.metaFormId) leadPatch.metaFormId = attribution.formId;
  if (attribution.formName && !lead.metaFormName) leadPatch.metaFormName = attribution.formName;
  if (attribution.pageId && !lead.metaPageId) leadPatch.metaPageId = attribution.pageId;
  if (attribution.pageName && !lead.metaPageName) leadPatch.metaPageName = attribution.pageName;
  if (
    qualification.verdict === 'DISQUALIFIED'
    && !lead.disqualificationReason
    && qualification.disqualifiedBy.length > 0
  ) {
    leadPatch.disqualificationReason = qualification.disqualifiedBy[0].reason;
  }
  if (Object.keys(leadPatch).length > 0) {
    await db.lead.update({ where: { id: leadId }, data: leadPatch });
  }

  return { attribution, qualification };
}

/** Failure-isolated wrapper for ingestion routes. */
export async function recordCaptureSafe(
  db: CaptureDb,
  leadId: string,
  input: AttributionInput,
): Promise<RecordCaptureResult | null> {
  try {
    return await recordCapture(db, leadId, input);
  } catch (err) {
    console.error(`[Capture] recordCapture failed for lead ${leadId} (non-fatal):`, err);
    return null;
  }
}

export async function getQualificationConfig(
  db: CaptureDb,
  organizationId: string,
): Promise<TenantQualificationConfig> {
  const org = await db.organization.findUnique({
    where: { id: organizationId },
    select: { qualificationPolicy: true },
  });
  return parseQualificationConfig(org?.qualificationPolicy);
}

export interface ScoreboardResult {
  scoreboard: Scoreboard;
  rangeDays: number;
  /** True when MetaInsightsDaily is unavailable; costs render as unknown. */
  spendUnavailable: boolean;
}

/**
 * Scoreboard for one workspace over a trailing window. Organization is
 * always the caller's session organization — never client-supplied.
 * Cohort = leads captured in the window; stage evidence is all-time for
 * those leads, so a lead captured on day 1 and closed on day 20 counts.
 */
export async function getScoreboard(
  db: CaptureDb,
  organizationId: string,
  rangeDays = 30,
  now: Date = new Date(),
): Promise<ScoreboardResult> {
  const days = Math.min(365, Math.max(1, Math.floor(rangeDays) || 30));
  const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

  const leads = await db.lead.findMany({
    where: {
      organizationId,
      createdAt: { gte: since, lte: now },
      isArchived: false,
      mergedIntoLeadId: null,
    },
    select: {
      id: true,
      source: true,
      status: true,
      createdAt: true,
      disqualificationReason: true,
      optedOutOfMarketing: true,
      metaPageId: true,
      metaPageName: true,
      metaCampaignId: true,
      metaCampaignName: true,
      metaAdSetId: true,
      metaAdSetName: true,
      metaAdId: true,
      metaAdName: true,
      metaFormId: true,
      metaFormName: true,
      qualificationData: { select: { customData: true } },
      conversations: {
        select: {
          messages: {
            where: {
              senderType: 'PROSPECT',
              NOT: [{ providerMessageId: { startsWith: 'enquiry-seed:' } }],
            },
            select: { id: true },
            take: 1,
          },
        },
      },
      appointments: { select: { status: true } },
      deals: { select: { stage: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 5000,
  });

  const evidence: LeadStageEvidence[] = leads.map((lead: any) => {
    const attribution = readAttribution(lead);
    const stored = parseCustomData(lead.qualificationData?.customData).qualification as
      | { verdict?: QualificationVerdict }
      | undefined;
    const verdict = stored?.verdict || null;
    const appointments: { status: string }[] = lead.appointments || [];
    const deals: { stage: string }[] = lead.deals || [];
    return {
      leadId: lead.id,
      channel: attribution.channel,
      campaignName: attribution.campaignName,
      hasConversation: (lead.conversations || []).some(
        (c: any) => (c.messages || []).length > 0,
      ),
      verdict,
      leadStatus: lead.status,
      hasBooking: appointments.some((a) => a.status !== 'CANCELLED'),
      hasShowed: appointments.some((a) => a.status === 'COMPLETED'),
      hasClosed:
        deals.some((d) => d.stage === 'WON')
        || (lead.status || '').toUpperCase() === 'WON',
      disqualified:
        verdict === 'DISQUALIFIED'
        || Boolean(lead.optedOutOfMarketing)
        || (lead.status || '').toUpperCase() === 'LOST' && Boolean(lead.disqualificationReason),
    };
  });

  // Ad spend from the existing Meta insights cache. Failure-isolated:
  // a workspace without the ads tables still gets its funnel, with
  // costs honestly unknown instead of fabricated.
  let spendRows: SpendRow[] = [];
  let spendUnavailable = false;
  try {
    const grouped = await db.metaInsightsDaily.groupBy({
      by: ['currency'],
      where: { organizationId, date: { gte: since, lte: now } },
      _sum: { spendMinor: true },
    });
    spendRows = grouped.map((row: any) => ({
      currency: row.currency,
      amount: Number(row._sum?.spendMinor || 0) / 100,
    }));
  } catch {
    spendUnavailable = true;
  }

  return {
    scoreboard: aggregateScoreboard(evidence, spendRows),
    rangeDays: days,
    spendUnavailable,
  };
}
