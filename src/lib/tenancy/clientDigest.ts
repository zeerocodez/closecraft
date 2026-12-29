/**
 * Client visibility digest — pure aggregation.
 *
 * What the client (owner / admin / manager / VIEWER) sees: outcomes and
 * next actions, not surveillance. Deliberately excluded:
 *  - per-setter activity counts, message counts, hours, leaderboards
 *    (micromanagement data; the queue belongs to the setter and manager)
 *  - setter names on next actions (role label only)
 *  - billing internals, integration tokens, raw message content
 *
 * What is included: a scoreboard for the period (new leads, qualified,
 * appointments booked/completed, deals won, revenue won by currency),
 * the next actions due (lead + action + due time), and blockers that
 * need the client's own input (waiting-on-client, overdue follow-ups).
 *
 * Every input row is re-filtered by organizationId here, so a caller bug
 * that passes another tenant's rows cannot leak them into a digest.
 */
import { classifyUrgency, TERMINAL_LEAD_STATUSES } from './queue';

export interface DigestLead {
  id: string;
  organizationId: string | null;
  name: string;
  status: string;
  source?: string | null;
  assignedUserId?: string | null;
  assignedRole?: string | null;
  nextAction?: string | null;
  nextActionDueAt?: Date | string | null;
  blockerStatus?: string | null;
  isArchived?: boolean | null;
  createdAt: Date | string;
  updatedAt?: Date | string | null;
}

export interface DigestDeal {
  id: string;
  organizationId: string;
  stage: string;
  amount: number;
  currency: string;
  closedAt?: Date | string | null;
  createdAt: Date | string;
}

export interface DigestAppointment {
  id: string;
  organizationId: string;
  status: string;
  scheduledAt: Date | string;
  createdAt: Date | string;
}

export interface DigestTask {
  id: string;
  organizationId: string;
  leadId: string;
  actionType: string;
  scheduledFor: Date | string;
  status: string;
}

export interface ClientDigest {
  organizationId: string;
  generatedAt: string;
  periodDays: number;
  headline: string;
  scoreboard: {
    newLeads: number;
    openLeads: number;
    qualifiedLeads: number;
    appointmentsBooked: number;
    appointmentsCompleted: number;
    appointmentsUpcoming: number;
    dealsWon: number;
    revenueWonByCurrency: Record<string, number>;
    pipelineOpenDeals: number;
    pipelineOpenValueByCurrency: Record<string, number>;
  };
  nextActions: Array<{
    leadId: string;
    leadName: string;
    action: string;
    dueAt: string | null;
    urgency: string;
    ownerRole: string;
  }>;
  blockers: {
    waitingOnClient: number;
    overdueFollowUps: number;
    unassignedOpenLeads: number;
    items: Array<{ leadId: string; leadName: string; reason: string }>;
  };
  /** The one thing that matters most right now, in plain language. */
  nextStep: string;
}

function toTime(value: Date | string | null | undefined): number | null {
  if (!value) return null;
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? t : null;
}

function addCurrency(map: Record<string, number>, currency: string, amount: number) {
  const key = (currency || 'NGN').toUpperCase();
  map[key] = Math.round(((map[key] ?? 0) + amount) * 100) / 100;
}

export function buildClientDigest(params: {
  organizationId: string;
  leads: DigestLead[];
  deals: DigestDeal[];
  appointments: DigestAppointment[];
  tasks: DigestTask[];
  now?: Date;
  periodDays?: number;
  nextActionLimit?: number;
}): ClientDigest {
  const now = params.now ?? new Date();
  const periodDays = Math.min(90, Math.max(1, params.periodDays ?? 7));
  const periodStart = now.getTime() - periodDays * 86_400_000;
  const nextActionLimit = Math.min(25, Math.max(1, params.nextActionLimit ?? 10));
  const orgId = params.organizationId;

  const leads = params.leads.filter((l) => l.organizationId === orgId && !l.isArchived);
  const deals = params.deals.filter((d) => d.organizationId === orgId);
  const appointments = params.appointments.filter((a) => a.organizationId === orgId);
  const tasks = params.tasks.filter((t) => t.organizationId === orgId);

  const inPeriod = (value: Date | string | null | undefined) => {
    const t = toTime(value);
    return t !== null && t >= periodStart && t <= now.getTime();
  };

  const openLeads = leads.filter(
    (l) => !(TERMINAL_LEAD_STATUSES as readonly string[]).includes(l.status)
  );
  const revenueWonByCurrency: Record<string, number> = {};
  const pipelineOpenValueByCurrency: Record<string, number> = {};
  let dealsWon = 0;
  let pipelineOpenDeals = 0;
  for (const deal of deals) {
    if (deal.stage === 'WON') {
      if (inPeriod(deal.closedAt ?? deal.createdAt)) {
        dealsWon += 1;
        addCurrency(revenueWonByCurrency, deal.currency, deal.amount);
      }
    } else if (deal.stage !== 'LOST') {
      pipelineOpenDeals += 1;
      addCurrency(pipelineOpenValueByCurrency, deal.currency, deal.amount);
    }
  }

  const scoreboard: ClientDigest['scoreboard'] = {
    newLeads: leads.filter((l) => inPeriod(l.createdAt)).length,
    openLeads: openLeads.length,
    qualifiedLeads: leads.filter(
      (l) => l.status === 'QUALIFIED' && inPeriod(l.updatedAt ?? l.createdAt)
    ).length,
    appointmentsBooked: appointments.filter((a) => inPeriod(a.createdAt)).length,
    appointmentsCompleted: appointments.filter(
      (a) => a.status === 'COMPLETED' && inPeriod(a.scheduledAt)
    ).length,
    appointmentsUpcoming: appointments.filter(
      (a) =>
        (a.status === 'SCHEDULED' || a.status === 'CONFIRMED') &&
        (toTime(a.scheduledAt) ?? 0) >= now.getTime()
    ).length,
    dealsWon,
    revenueWonByCurrency,
    pipelineOpenDeals,
    pipelineOpenValueByCurrency,
  };

  const nextActions = openLeads
    .filter((l) => l.nextActionDueAt || l.nextAction)
    .map((lead) => ({
      leadId: lead.id,
      leadName: lead.name,
      action: lead.nextAction?.trim() || 'Follow up',
      dueAt: lead.nextActionDueAt ? new Date(lead.nextActionDueAt).toISOString() : null,
      urgency: classifyUrgency(lead.nextActionDueAt, now),
      // Role only — never the individual setter's name (no micromanaging).
      ownerRole: lead.assignedUserId ? lead.assignedRole || 'SETTER' : 'UNASSIGNED',
    }))
    .sort((a, b) => (toTime(a.dueAt) ?? Infinity) - (toTime(b.dueAt) ?? Infinity))
    .slice(0, nextActionLimit);

  const overdueTasks = tasks.filter(
    (t) => t.status === 'PENDING' && (toTime(t.scheduledFor) ?? Infinity) < now.getTime()
  );
  const waiting = openLeads.filter((l) => l.blockerStatus === 'WAITING_ON_CLIENT');
  const unassigned = openLeads.filter((l) => !l.assignedUserId);

  const blockerItems: ClientDigest['blockers']['items'] = [
    ...waiting.slice(0, 5).map((l) => ({
      leadId: l.id,
      leadName: l.name,
      reason: 'Waiting on your input',
    })),
    ...unassigned.slice(0, 5).map((l) => ({
      leadId: l.id,
      leadName: l.name,
      reason: 'Not yet assigned to a setter',
    })),
  ].slice(0, 10);

  const headlineParts: string[] = [];
  headlineParts.push(
    `${scoreboard.newLeads} new lead${scoreboard.newLeads === 1 ? '' : 's'} in the last ${periodDays} day${periodDays === 1 ? '' : 's'}`
  );
  if (scoreboard.appointmentsBooked > 0) {
    headlineParts.push(`${scoreboard.appointmentsBooked} appointment${scoreboard.appointmentsBooked === 1 ? '' : 's'} booked`);
  }
  if (scoreboard.dealsWon > 0) {
    headlineParts.push(`${scoreboard.dealsWon} deal${scoreboard.dealsWon === 1 ? '' : 's'} won`);
  }
  const headline = `${headlineParts.join(' · ')}.`;

  let nextStep: string;
  if (waiting.length > 0) {
    nextStep = `${waiting.length} lead${waiting.length === 1 ? ' is' : 's are'} waiting on your input — clearing that unblocks the setters fastest.`;
  } else if (overdueTasks.length > 0) {
    nextStep = `${overdueTasks.length} follow-up${overdueTasks.length === 1 ? ' is' : 's are'} overdue and at the top of the setter queue.`;
  } else if (nextActions.length > 0) {
    nextStep = `Next action: ${nextActions[0].action} for ${nextActions[0].leadName}.`;
  } else if (scoreboard.openLeads === 0) {
    nextStep = 'No open leads right now. New enquiries will appear here as they arrive.';
  } else {
    nextStep = 'Pipeline is moving; no blockers need your attention.';
  }

  return {
    organizationId: orgId,
    generatedAt: now.toISOString(),
    periodDays,
    headline,
    scoreboard,
    nextActions,
    blockers: {
      waitingOnClient: waiting.length,
      overdueFollowUps: overdueTasks.length,
      unassignedOpenLeads: unassigned.length,
      items: blockerItems,
    },
    nextStep,
  };
}
