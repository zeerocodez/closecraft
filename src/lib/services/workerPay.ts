/**
 * Worker pay for delivery tasks and concierge milestones (Phase W-2).
 *
 * The rate card (WorkerRateCard) holds the operator-set NGN rate per
 * service — one row per task category and per growth service type.
 * Rates are snapshotted onto each task/milestone at creation, so a
 * later rate-card edit never rewrites pay for work already agreed.
 * When a deliverable is approved, a WorkerPayable is generated for
 * the assignee; an operator then approves it and records the payout
 * reference (maker-checker: the system proposes, a human approves and
 * a human records payment — same discipline as ProfessionalPayable).
 *
 * Everything here is defensive: before Emmanuel applies the W-2
 * migration the new tables do not exist, and a missing rate must
 * degrade to "no payable", never break an approval flow.
 */
import { db } from '@/lib/db';

// The W-2 models are new in the schema; access them via `any` so this
// file type-checks even where a local generated client lags the schema
// (deploy builds always generate a fresh client).
const rateCards = () => (db as any).workerRateCard;
const payables = () => (db as any).workerPayable;

export type WorkerRateScope = 'TASK_CATEGORY' | 'GROWTH_SERVICE';

export async function getWorkerRate(scope: WorkerRateScope, key: string): Promise<number | null> {
  try {
    const card = await rateCards().findUnique({
      where: { scope_key: { scope, key } },
    });
    return card && card.isActive ? card.rate : null;
  } catch {
    return null;
  }
}

export async function generateWorkerPayableForTask(
  taskId: string
): Promise<{ created: boolean; reason?: string }> {
  try {
    const task = await db.serviceDeliveryTask.findUnique({ where: { id: taskId } });
    if (!task) return { created: false, reason: 'task-not-found' };
    if (!task.assignedStaffId) return { created: false, reason: 'unassigned' };
    const rate = (task as any).workerRate as number | null | undefined;
    if (!rate || rate <= 0) return { created: false, reason: 'no-rate-set' };

    await payables().create({
      data: {
        workerType: 'STAFF',
        staffProfileId: task.assignedStaffId,
        sourceType: 'DELIVERY_TASK',
        sourceId: task.id,
        sourceTitle: task.title,
        organizationId: task.organizationId,
        amount: rate,
        calculationBasis: JSON.stringify({ rateSource: 'TASK_RATE_SNAPSHOT', category: task.category }),
      },
    });
    return { created: true };
  } catch (err: any) {
    // Unique (sourceType, sourceId) violation = payable already exists.
    if (err?.code === 'P2002') return { created: false, reason: 'already-generated' };
    console.warn('[WorkerPay] task payable generation skipped:', err?.message || err);
    return { created: false, reason: 'unavailable' };
  }
}

export async function generateWorkerPayableForMilestone(
  milestoneId: string
): Promise<{ created: boolean; reason?: string }> {
  try {
    const milestone = await db.projectMilestone.findUnique({
      where: { id: milestoneId },
      include: { projectRequest: { select: { assignedPartnerId: true, reference: true, organizationId: true } } },
    });
    if (!milestone) return { created: false, reason: 'milestone-not-found' };
    const m = milestone as any;
    const partnerId: string | null = m.assignedPartnerId ?? milestone.projectRequest.assignedPartnerId ?? null;
    if (!partnerId) return { created: false, reason: 'unassigned' };
    const rate = m.workerRate as number | null | undefined;
    if (!rate || rate <= 0) return { created: false, reason: 'no-rate-set' };

    await payables().create({
      data: {
        workerType: 'PROFESSIONAL',
        professionalProfileId: partnerId,
        sourceType: 'PROJECT_MILESTONE',
        sourceId: milestone.id,
        sourceTitle: milestone.title,
        organizationId: milestone.projectRequest.organizationId,
        amount: rate,
        calculationBasis: JSON.stringify({
          rateSource: 'MILESTONE_RATE_SNAPSHOT',
          serviceType: milestone.serviceType,
          projectReference: milestone.projectRequest.reference,
          milestoneLevelAssignee: Boolean(m.assignedPartnerId),
        }),
      },
    });
    return { created: true };
  } catch (err: any) {
    if (err?.code === 'P2002') return { created: false, reason: 'already-generated' };
    console.warn('[WorkerPay] milestone payable generation skipped:', err?.message || err);
    return { created: false, reason: 'unavailable' };
  }
}
