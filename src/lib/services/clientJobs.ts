/**
 * Unified client jobs view (Phase W-4).
 *
 * A client's work with Zeerocodes lives in three tracks that grew up
 * separately: package services (ClientService + ServiceDeliveryTask,
 * approved in /services), concierge projects (ProjectRequest +
 * ProjectMilestone, signed off in the project workspace), and sales
 * pilots (PilotEngagement, managed in /sales-support). Each track had
 * its own surface, so a client with work in two tracks had to know
 * where each kind of job lived.
 *
 * buildClientJobs is a pure projection over records the caller has
 * already fetched for the signed-in organisation (org scoping happens
 * in the page query — session organisation only, never the request).
 * It produces one comparable row per job:
 *
 *   - plain-language status (the raw lifecycle enums are operator
 *     vocabulary, not client vocabulary);
 *   - REAL progress, counted from the deliverable records themselves
 *     (tasks COMPLETED of total; milestones APPROVED of total; pilot
 *     capacity used of agreed). Nothing here reads the stored
 *     ClientService.progressPercent (a seeded display value) and
 *     nothing invents a number when a job has no deliverables yet —
 *     progress is null and the card simply shows its status;
 *   - what needs the CLIENT's attention, only where the client can
 *     actually act: deliverables awaiting their approval, milestones
 *     awaiting sign-off, a proposal awaiting their decision, an
 *     invoice awaiting payment, a pilot awaiting acceptance/payment;
 *   - a link into the track's EXISTING detail/approval flow — this
 *     view routes, it never reimplements approval;
 *   - the reviews this client has given on the job's deliverables
 *     (W-4 quality record) — their own ratings only, and never any
 *     worker rate or payable data, which clients must not see.
 */

export type ClientJobKind = 'PACKAGE' | 'CONCIERGE' | 'PILOT';

export interface ClientJobReview {
  sourceId: string;
  sourceTitle: string;
  rating: number;
  comment: string | null;
}

export interface ClientJob {
  id: string;
  kind: ClientJobKind;
  kindLabel: string;
  title: string;
  subtitle: string | null;
  statusLabel: string;
  progressDone: number | null;
  progressTotal: number | null;
  progressPercent: number | null;
  progressLabel: string | null;
  attention: string | null;
  href: string;
  hrefLabel: string;
  reviews: ClientJobReview[];
  createdAt: string;
}

export interface ClientJobServiceInput {
  id: string;
  name: string;
  category: string;
  status: string;
  createdAt: string;
  deliveryTasks: Array<{ id: string; title: string; status: string; clientApproved: boolean }>;
}

export interface ClientJobProjectInput {
  id: string;
  reference: string;
  status: string;
  services: string[];
  businessName: string | null;
  createdAt: string;
  latestProposalStatus: string | null;
  milestones: Array<{ id: string; title: string; status: string; clientApproved: boolean }>;
}

export interface ClientJobPilotInput {
  id: string;
  title: string;
  status: string;
  serviceType: string;
  usedCapacity: number;
  agreedCapacity: number;
  capacityUnit: string;
  createdAt: string;
}

export interface ClientJobReviewInput {
  sourceType: string;
  sourceId: string;
  sourceTitle: string;
  rating: number;
  comment: string | null;
}

const SERVICE_STATUS_LABELS: Record<string, string> = {
  PENDING_SETUP: 'Setting up',
  ACTIVE: 'In progress',
  PAUSED: 'Paused',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};

const PROJECT_STATUS_LABELS: Record<string, string> = {
  PENDING_ASSIGNMENT: 'Matching you with a specialist',
  ASSIGNED: 'Specialist assigned',
  CONSULTING: 'Consultation in progress',
  PROPOSAL_SENT: 'Proposal ready for your review',
  PROPOSAL_APPROVED: 'Proposal approved',
  PROPOSAL_REJECTED: 'Proposal declined',
  INVOICED: 'Invoice issued',
  PAID: 'Paid — delivery starting',
  IN_DELIVERY: 'In delivery',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};

const PILOT_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Being prepared',
  AWAITING_ACCEPTANCE: 'Awaiting your acceptance',
  AWAITING_READINESS: 'Readiness review under way',
  AWAITING_PAYMENT: 'Awaiting payment',
  SCHEDULED: 'Scheduled to start',
  ACTIVE: 'Active',
  PAUSED: 'Paused',
  ENDING: 'Wrapping up',
  ENDED: 'Ended',
  CANCELLED: 'Cancelled',
};

function percent(done: number, total: number): number | null {
  if (total <= 0) return null;
  return Math.min(100, Math.round((done / total) * 100));
}

function plural(count: number, singular: string, pluralForm?: string): string {
  return count === 1 ? singular : pluralForm || `${singular}s`;
}

export function buildClientJobs(input: {
  services: ClientJobServiceInput[];
  projects: ClientJobProjectInput[];
  pilots: ClientJobPilotInput[];
  reviews: ClientJobReviewInput[];
}): ClientJob[] {
  const reviewsBySourceId = new Map<string, ClientJobReview>();
  for (const review of input.reviews) {
    reviewsBySourceId.set(review.sourceId, {
      sourceId: review.sourceId,
      sourceTitle: review.sourceTitle,
      rating: review.rating,
      comment: review.comment,
    });
  }

  const jobs: ClientJob[] = [];

  for (const service of input.services) {
    const tasks = service.deliveryTasks || [];
    const completed = tasks.filter((t) => t.status === 'COMPLETED').length;
    const awaitingApproval = tasks.filter(
      (t) => t.status === 'COMPLETED' && !t.clientApproved
    ).length;

    jobs.push({
      id: service.id,
      kind: 'PACKAGE',
      kindLabel: 'Package service',
      title: service.name,
      subtitle: service.category.replace(/_/g, ' '),
      statusLabel: SERVICE_STATUS_LABELS[service.status] || service.status.replace(/_/g, ' '),
      progressDone: tasks.length > 0 ? completed : null,
      progressTotal: tasks.length > 0 ? tasks.length : null,
      progressPercent: percent(completed, tasks.length),
      progressLabel:
        tasks.length > 0 ? `${completed} of ${tasks.length} deliverables completed` : null,
      attention:
        awaitingApproval > 0
          ? `${awaitingApproval} ${plural(awaitingApproval, 'deliverable')} awaiting your approval`
          : null,
      href: `/services#service-${service.id}`,
      hrefLabel: 'View deliverables',
      reviews: tasks
        .map((t) => reviewsBySourceId.get(t.id))
        .filter((r): r is ClientJobReview => Boolean(r)),
      createdAt: service.createdAt,
    });
  }

  for (const project of input.projects) {
    const milestones = project.milestones || [];
    const approved = milestones.filter(
      (m) => m.status === 'APPROVED' || m.clientApproved
    ).length;
    const awaitingSignOff = milestones.filter((m) => m.status === 'SUBMITTED').length;

    let attention: string | null = null;
    if (awaitingSignOff > 0) {
      attention = `${awaitingSignOff} ${plural(awaitingSignOff, 'milestone')} awaiting your sign-off`;
    } else if (project.status === 'PROPOSAL_SENT') {
      attention = 'A proposal is awaiting your decision';
    } else if (project.status === 'INVOICED') {
      attention = 'An invoice is awaiting payment';
    }

    jobs.push({
      id: project.id,
      kind: 'CONCIERGE',
      kindLabel: 'Concierge project',
      title: project.businessName || `Project ${project.reference}`,
      subtitle: `${project.reference} · ${project.services.join(', ').replace(/_/g, ' ')}`,
      statusLabel: PROJECT_STATUS_LABELS[project.status] || project.status.replace(/_/g, ' '),
      progressDone: milestones.length > 0 ? approved : null,
      progressTotal: milestones.length > 0 ? milestones.length : null,
      progressPercent: percent(approved, milestones.length),
      progressLabel:
        milestones.length > 0
          ? `${approved} of ${milestones.length} milestones approved`
          : null,
      attention,
      href: `/growth/projects/${project.reference}`,
      hrefLabel: 'Open project workspace',
      reviews: milestones
        .map((m) => reviewsBySourceId.get(m.id))
        .filter((r): r is ClientJobReview => Boolean(r)),
      createdAt: project.createdAt,
    });
  }

  for (const pilot of input.pilots) {
    const hasCapacity = pilot.agreedCapacity > 0;
    const used = Math.min(pilot.usedCapacity, pilot.agreedCapacity);

    let attention: string | null = null;
    if (pilot.status === 'AWAITING_ACCEPTANCE') {
      attention = 'This engagement is awaiting your acceptance';
    } else if (pilot.status === 'AWAITING_PAYMENT') {
      attention = 'Payment is outstanding for this engagement';
    }

    jobs.push({
      id: pilot.id,
      kind: 'PILOT',
      kindLabel: 'Sales pilot',
      title: pilot.title,
      subtitle: pilot.serviceType.replace(/_/g, ' '),
      statusLabel: PILOT_STATUS_LABELS[pilot.status] || pilot.status.replace(/_/g, ' '),
      progressDone: hasCapacity ? used : null,
      progressTotal: hasCapacity ? pilot.agreedCapacity : null,
      progressPercent: hasCapacity ? percent(used, pilot.agreedCapacity) : null,
      progressLabel: hasCapacity
        ? `${used} of ${pilot.agreedCapacity} ${pilot.capacityUnit.toLowerCase()} used`
        : null,
      attention,
      href: '/sales-support',
      hrefLabel: 'Open sales support',
      reviews: [],
      createdAt: pilot.createdAt,
    });
  }

  // Jobs needing the client first, then most recent first.
  return jobs.sort((a, b) => {
    const attentionDelta = Number(Boolean(b.attention)) - Number(Boolean(a.attention));
    if (attentionDelta !== 0) return attentionDelta;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

/** How many jobs are waiting on the client right now. */
export function countJobsNeedingAttention(jobs: ClientJob[]): number {
  return jobs.filter((job) => job.attention).length;
}
