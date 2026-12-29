// Tenant-scoped assembly for Close-support + Retain/Reactivate.
// Every query is filtered by organizationId from the session — never by
// an ID supplied by the browser.

import { db } from '@/lib/db';
import { stageCounts, furthestStage, type LeadSignals, type StageCount } from './pipeline';
import { buildScoreboard, type ScoreboardRow } from './scoreboard';
import { buildCallBrief, type CallBrief } from './callBrief';
import { approvedObjectionLibrary, type ObjectionEntry } from './objections';
import { planCadence, type CadencePlan } from './cadence';
import { staffingFromOrgSettings, type CloseStaffing } from './staffing';

export interface CloseRetainOverview {
  staffing: CloseStaffing;
  stages: StageCount[];
  scoreboard: ScoreboardRow[];
  objectionLibrary: ObjectionEntry[];
  /** Leads in Close-support or Retain/Reactivate, most recent first. */
  focusLeads: { id: string; name: string; status: string; stage: string }[];
}

async function loadOrgLeads(organizationId: string) {
  return db.lead.findMany({
    where: { organizationId, isArchived: false },
    orderBy: { updatedAt: 'desc' },
    take: 500,
    include: {
      qualificationData: true,
      deals: { select: { stage: true, amount: true, currency: true } },
      appointments: { select: { status: true, scheduledAt: true } },
      conversations: { select: { id: true } },
      reactivationMessages: { select: { responseOutcome: true } },
      orders: { select: { id: true } },
    },
  });
}

interface OrgLead {
  id: string;
  name: string;
  status: string;
  source: string | null;
  qualificationData: unknown;
  deals: { stage: string; amount: number; currency: string }[];
  appointments: { status: string; scheduledAt: Date }[];
  conversations: { id: string }[];
  reactivationMessages: { responseOutcome: string | null }[];
  orders: { id: string }[];
}

const signalsOf = (lead: OrgLead): LeadSignals => ({
  status: lead.status,
  source: lead.source,
  hasConversation: lead.conversations.length > 0,
  hasQualification: !!lead.qualificationData,
  appointmentStatuses: lead.appointments.map((a) => a.status),
  dealStages: lead.deals.map((d) => d.stage),
  reactivationOutcomes: lead.reactivationMessages.map((m) => m.responseOutcome),
  hasOrder: lead.orders.length > 0,
});

export async function getCloseRetainOverview(organizationId: string): Promise<CloseRetainOverview> {
  const [org, leads, playbooks, campaigns] = await Promise.all([
    db.organization.findUnique({ where: { id: organizationId }, select: { aiSettings: true } }),
    loadOrgLeads(organizationId),
    db.salesPlaybook.findMany({
      where: { organizationId },
      select: { title: true, status: true, commonObjections: true },
    }),
    db.reactivationCampaign.findMany({
      where: { organizationId },
      select: { convertedCount: true },
    }),
  ]);

  const orgLeads = leads as OrgLead[];
  const showed = orgLeads.reduce(
    (n: number, l: OrgLead) => n + l.appointments.filter((a) => a.status === 'COMPLETED').length, 0);
  const proposals = orgLeads.filter((l: OrgLead) =>
    l.status === 'PROPOSAL_SENT' || l.status === 'WON' ||
    l.deals.some((d) => ['PROPOSAL', 'NEGOTIATION', 'WON', 'LOST'].includes(d.stage))).length;
  const closedLeads = orgLeads.filter((l: OrgLead) => l.status === 'WON' || l.deals.some((d) => d.stage === 'WON'));
  const retained = closedLeads.filter((l: OrgLead) => l.orders.length > 0).length;
  const reactivated = (campaigns as { convertedCount: number }[]).reduce(
    (n: number, c: { convertedCount: number }) => n + (c.convertedCount || 0), 0);

  const focusLeads = orgLeads
    .map((l: OrgLead) => ({ id: l.id, name: l.name, status: l.status, stage: furthestStage(signalsOf(l)) }))
    .filter((l: { stage: string }) => l.stage === 'CLOSE_SUPPORT' || l.stage === 'RETAIN_REACTIVATE')
    .slice(0, 25);

  return {
    staffing: staffingFromOrgSettings(org?.aiSettings),
    stages: stageCounts(orgLeads.map(signalsOf)),
    scoreboard: buildScoreboard({ showed, proposals, closed: closedLeads.length, retained, reactivated }),
    objectionLibrary: approvedObjectionLibrary(playbooks),
    focusLeads,
  };
}

/** Brief for one lead — returns null if the lead is not in this tenant. */
export async function getLeadCallBrief(
  organizationId: string, leadId: string,
): Promise<{ leadName: string; brief: CallBrief; cadence: CadencePlan } | null> {
  const lead = await db.lead.findFirst({
    where: { id: leadId, organizationId },
    include: {
      qualificationData: true,
      deals: { orderBy: { updatedAt: 'desc' }, take: 1 },
      appointments: {
        where: { status: { in: ['SCHEDULED', 'CONFIRMED'] } },
        orderBy: { scheduledAt: 'asc' }, take: 1,
      },
      conversations: {
        include: {
          messages: {
            where: { senderType: 'PROSPECT' },
            orderBy: { createdAt: 'asc' }, take: 20,
            select: { content: true },
          },
        },
      },
      reactivationMessages: { select: { responseOutcome: true } },
    },
  });
  if (!lead) return null;

  const [org, playbooks] = await Promise.all([
    db.organization.findUnique({ where: { id: organizationId }, select: { aiSettings: true } }),
    db.salesPlaybook.findMany({
      where: { organizationId },
      select: { title: true, status: true, commonObjections: true },
    }),
  ]);

  const prospectMessages: string[] = (
    lead.conversations as { messages: { content: string }[] }[]
  ).flatMap((c) => c.messages.map((m) => m.content));
  const brief = buildCallBrief({
    leadName: lead.name,
    status: lead.status,
    source: lead.source,
    buyingIntent: lead.buyingIntent,
    estimatedValue: lead.estimatedValue,
    currency: lead.currency,
    qualification: lead.qualificationData,
    prospectMessages,
    nextAppointmentAt: lead.appointments[0]?.scheduledAt?.toISOString() ?? null,
    dealStage: lead.deals[0]?.stage ?? null,
    dealAmount: lead.deals[0]?.amount ?? null,
    staffing: staffingFromOrgSettings(org?.aiSettings),
    objectionLibrary: approvedObjectionLibrary(playbooks),
  });
  const cadence = planCadence({
    name: lead.name,
    status: lead.status,
    optedOutOfMarketing: lead.optedOutOfMarketing,
    lastProspectMessage: prospectMessages[prospectMessages.length - 1] ?? null,
    reactivationOutcomes: lead.reactivationMessages.map((m) => m.responseOutcome),
  });
  return { leadName: lead.name, brief, cadence };
}

/**
 * Persists cadence steps as PENDING FollowUpTask drafts for human approval.
 * Nothing is sent. Suppressed (STOP/opted-out) leads create nothing.
 */
export async function createCadenceDrafts(
  organizationId: string, leadId: string,
): Promise<{ created: number; plan: CadencePlan } | null> {
  const result = await getLeadCallBrief(organizationId, leadId);
  if (!result) return null;
  const { plan } = { plan: result.cadence };
  if (plan.suppressed) return { created: 0, plan };

  const now = Date.now();
  await db.followUpTask.createMany({
    data: plan.steps.map((step) => ({
      organizationId,
      leadId,
      actionType: 'CLOSE_NUDGE_DRAFT',
      status: 'PENDING',
      scheduledFor: new Date(now + step.dayOffset * 24 * 60 * 60 * 1000),
      reason: `Approval required before sending (${step.kind}, day ${step.dayOffset}): ${step.draft}`,
    })),
  });
  return { created: plan.steps.length, plan };
}
