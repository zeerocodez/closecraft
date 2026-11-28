/**
 * Unified worker home + claim board (Phase W-3).
 *
 * Until now the two fulfilment pools had no shared home: staff tasks
 * surfaced only inside the operator console (or incidentally on /rep),
 * and the partner hub (/rep/growth) showed a professional only their
 * projects — never their per-milestone assignments, never their pay,
 * and there was no way to pick up unassigned work without an operator
 * in the middle.
 *
 * This module is the single read/write path behind /work:
 *
 *   getWorkerHomeData(userId) — everything that is the signed-in
 *     user's, across both pools, plus the work they may claim and
 *     their own WorkerPayable records (W-2). Profiles are resolved
 *     from the userId server-side; nothing here ever trusts a profile
 *     id from the request. StaffProfile and ProfessionalProfile are
 *     platform-level identities (neither carries an organizationId),
 *     so scoping is by profile id — the same model the operator
 *     console and the partner hub already use.
 *
 *   claimDeliveryTask / claimProjectRequest — the claim board.
 *     Operators keep full assign/override power (unchanged); workers
 *     may claim UNASSIGNED work only. Every claim is a single
 *     conditional update (updateMany scoped to "still unassigned"),
 *     so two workers racing for the same job cannot both win: the
 *     loser's update touches zero rows and returns an honest
 *     'already-claimed'.
 *
 * Concierge claim unit — project, not milestone. Milestones do not
 * exist until a partner has run the consultation and the client has
 * accepted a proposal (they are created in respondToProjectProposal,
 * inheriting the project's partner). Project assignment is therefore
 * a prerequisite in the code, and the claimable concierge unit is the
 * unassigned ProjectRequest (status PENDING_ASSIGNMENT). Claiming one
 * mirrors the operator's assignPartnerToProjectRequest: partner set,
 * assignedAt stamped, status ASSIGNED — and milestones created later
 * inherit the claimer exactly as they inherit an assigned partner.
 */
import { db } from '@/lib/db';
import { getWorkerRate } from '@/lib/services/workerPay';
import { notifyOperatorJobClaimed } from '@/lib/notifications/jobEvents';

// WorkerPayable is a W-2 model; access via `any` so this file
// type-checks even where a local generated client lags the schema.
const payables = () => (db as any).workerPayable;

// DeliverableReview is a W-4 model; same defensive access pattern.
const deliverableReviews = () => (db as any).deliverableReview;

export type ClaimResult =
  | { claimed: true }
  | { claimed: false; reason: 'not-a-worker' | 'not-eligible' | 'not-found' | 'already-claimed' };

async function auditClaim(params: {
  organizationId: string;
  actorUserId: string;
  action: string;
  resourceType: string;
  resourceId: string;
  reason: string;
}): Promise<void> {
  await db.auditLog
    .create({
      data: {
        organizationId: params.organizationId,
        actorId: params.actorUserId,
        actorType: 'USER',
        actorRole: 'STAFF',
        action: params.action,
        resourceType: params.resourceType,
        resourceId: params.resourceId,
        reason: params.reason,
      },
    })
    .catch(() => null);
}

export async function getWorkerHomeData(userId: string) {
  const [staff, professional] = await Promise.all([
    db.staffProfile.findUnique({ where: { userId } }).catch(() => null),
    db.professionalProfile.findUnique({ where: { userId } }).catch(() => null),
  ]);

  const staffEligible = Boolean(staff && staff.status === 'ACTIVE');
  const professionalEligible = Boolean(professional && professional.isPoolApproved);

  const [
    myTasks,
    claimableTasks,
    myProjects,
    myMilestones,
    claimableProjects,
    myPayables,
    myReviews,
  ] = await Promise.all([
    staff
      ? db.serviceDeliveryTask.findMany({
          where: { assignedStaffId: staff.id },
          include: {
            organization: { select: { name: true } },
            clientService: { select: { name: true } },
          },
          orderBy: [{ status: 'asc' }, { dueDate: 'asc' }],
          take: 100,
        })
      : Promise.resolve([]),
    staffEligible
      ? db.serviceDeliveryTask.findMany({
          where: { assignedStaffId: null, status: 'TODO' },
          include: {
            organization: { select: { name: true } },
            clientService: { select: { name: true } },
          },
          orderBy: [{ priority: 'desc' }, { dueDate: 'asc' }],
          take: 100,
        })
      : Promise.resolve([]),
    professional
      ? db.projectRequest.findMany({
          where: { assignedPartnerId: professional.id },
          include: { brief: { select: { businessName: true } } },
          orderBy: { createdAt: 'desc' },
          take: 100,
        })
      : Promise.resolve([]),
    professional
      ? db.projectMilestone.findMany({
          where: { assignedPartnerId: professional.id },
          include: {
            projectRequest: { select: { reference: true, status: true } },
          },
          orderBy: [{ status: 'asc' }, { sequenceOrder: 'asc' }],
          take: 100,
        })
      : Promise.resolve([]),
    professionalEligible
      ? db.projectRequest.findMany({
          where: { assignedPartnerId: null, status: 'PENDING_ASSIGNMENT' },
          include: { brief: { select: { businessName: true, industry: true } } },
          orderBy: { createdAt: 'asc' },
          take: 100,
        })
      : Promise.resolve([]),
    staff || professional
      ? payables()
          .findMany({
            where: {
              OR: [
                ...(staff ? [{ staffProfileId: staff.id }] : []),
                ...(professional ? [{ professionalProfileId: professional.id }] : []),
              ],
            },
            orderBy: { createdAt: 'desc' },
            take: 100,
          })
          .catch(() => [])
      : Promise.resolve([]),
    // W-4: my client quality record — reviews attributed to MY
    // profiles only, same scoping discipline as my payables.
    staff || professional
      ? deliverableReviews()
          .findMany({
            where: {
              OR: [
                ...(staff ? [{ staffProfileId: staff.id }] : []),
                ...(professional ? [{ professionalProfileId: professional.id }] : []),
              ],
            },
            orderBy: { createdAt: 'desc' },
            take: 100,
          })
          .catch(() => [])
      : Promise.resolve([]),
  ]);

  return {
    staff,
    professional,
    staffEligible,
    professionalEligible,
    myTasks,
    claimableTasks,
    myProjects,
    myMilestones,
    claimableProjects,
    myPayables,
    myReviews,
  };
}

/**
 * Claims one unassigned delivery task for the signed-in staff member.
 * Race-safe: the assignment lands only if the task is still
 * unassigned and still TODO at the moment of the update.
 */
export async function claimDeliveryTask(userId: string, taskId: string): Promise<ClaimResult> {
  const staff = await db.staffProfile.findUnique({ where: { userId } }).catch(() => null);
  if (!staff) return { claimed: false, reason: 'not-a-worker' };
  if (staff.status !== 'ACTIVE') return { claimed: false, reason: 'not-eligible' };

  const task = await db.serviceDeliveryTask.findUnique({ where: { id: taskId } });
  if (!task) return { claimed: false, reason: 'not-found' };

  // Rate snapshot, the W-2 way: a rate stamped at creation stands
  // (card edits never rewrite agreed pay); only a task created before
  // any rate existed gets the current card rate filled in on claim.
  const workerRate =
    (task as any).workerRate ?? (await getWorkerRate('TASK_CATEGORY', task.category));

  const result = await db.serviceDeliveryTask.updateMany({
    where: { id: taskId, assignedStaffId: null, status: 'TODO' },
    data: { assignedStaffId: staff.id, workerRate } as any,
  });
  if (result.count !== 1) return { claimed: false, reason: 'already-claimed' };

  await auditClaim({
    organizationId: task.organizationId,
    actorUserId: userId,
    action: 'SERVICE_DELIVERY_TASK_CLAIMED',
    resourceType: 'SERVICE_DELIVERY_TASK',
    resourceId: task.id,
    reason: `Task '${task.title}' claimed from the board by staff profile ${staff.id}`,
  });

  const claimer = await db.user
    .findUnique({ where: { id: userId }, select: { name: true } })
    .catch(() => null);
  await notifyOperatorJobClaimed({
    organizationId: task.organizationId,
    claimerName: claimer?.name || 'A staff member',
    jobKind: 'DELIVERY_TASK',
    jobTitle: task.title,
  });

  return { claimed: true };
}

/**
 * Claims one unassigned concierge project for the signed-in,
 * pool-approved professional. Race-safe in the same way: the update
 * only lands while the project is still unassigned and still
 * PENDING_ASSIGNMENT. Milestones created later inherit the claimer
 * as the project partner (the existing proposal-acceptance path).
 */
export async function claimProjectRequest(userId: string, projectRequestId: string): Promise<ClaimResult> {
  const professional = await db.professionalProfile
    .findUnique({ where: { userId } })
    .catch(() => null);
  if (!professional) return { claimed: false, reason: 'not-a-worker' };
  if (!professional.isPoolApproved) return { claimed: false, reason: 'not-eligible' };

  const project = await db.projectRequest.findUnique({ where: { id: projectRequestId } });
  if (!project) return { claimed: false, reason: 'not-found' };

  const result = await db.projectRequest.updateMany({
    where: { id: projectRequestId, assignedPartnerId: null, status: 'PENDING_ASSIGNMENT' },
    data: { assignedPartnerId: professional.id, assignedAt: new Date(), status: 'ASSIGNED' },
  });
  if (result.count !== 1) return { claimed: false, reason: 'already-claimed' };

  await auditClaim({
    organizationId: project.organizationId,
    actorUserId: userId,
    action: 'PROJECT_REQUEST_CLAIMED',
    resourceType: 'PROJECT_REQUEST',
    resourceId: project.id,
    reason: `Project ${project.reference} claimed from the board by partner ${professional.fullName}`,
  });

  await notifyOperatorJobClaimed({
    organizationId: project.organizationId,
    claimerName: professional.fullName,
    jobKind: 'PROJECT_REQUEST',
    jobTitle: project.reference,
  });

  return { claimed: true };
}
