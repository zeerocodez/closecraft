/**
 * Deliverable quality record (Phase W-4).
 *
 * Until now, a client approving a delivery task or signing off a
 * concierge milestone left no structured quality signal — the only
 * trace was a free-text feedback field on the deliverable itself.
 * This module records the client's optional 1–5 rating (+ optional
 * comment) as a durable DeliverableReview, attributed to the worker
 * who delivered the work (snapshotted at approval time, mirroring
 * the WorkerPayable attribution in workerPay.ts).
 *
 * Optionality is a hard rule: the rating is captured AFTER the
 * approval has already completed, and every function here is
 * defensive — no rating, an out-of-range rating, or the W-4
 * migration not having run yet all degrade to "no review recorded"
 * and can never fail, block, or delay the approval itself.
 *
 * One review per deliverable: the record is upserted on
 * (sourceType, sourceId). Both approval flows allow a deliverable to
 * be sent back and approved again (task REQUEST_CHANGES resets the
 * client approval; a milestone can be re-reviewed after REVISION),
 * so a re-approval refreshes the existing review — the client's
 * latest judgement wins — instead of stacking duplicates.
 *
 * The record deliberately carries NO money fields. Clients never see
 * workerRate or WorkerPayable data; workers see only their own
 * ratings (workerHome.ts scopes by the caller's own profile ids).
 */
import { db } from '@/lib/db';

// DeliverableReview is a W-4 model; access via `any` so this file
// type-checks even where a local generated client lags the schema
// (deploy builds always generate a fresh client).
const reviews = () => (db as any).deliverableReview;

export interface DeliverableReviewInput {
  rating?: number | null;
  comment?: string | null;
  reviewerUserId: string;
}

export type RecordReviewResult =
  | { recorded: true }
  | { recorded: false; reason: 'no-rating' | 'invalid-rating' | 'not-found' | 'unavailable' };

function validRating(rating?: number | null): number | null {
  if (rating === undefined || rating === null) return null;
  const value = Math.trunc(Number(rating));
  if (!Number.isFinite(value) || value < 1 || value > 5) return null;
  return value;
}

async function upsertReview(data: {
  organizationId: string;
  sourceType: 'DELIVERY_TASK' | 'PROJECT_MILESTONE';
  sourceId: string;
  sourceTitle: string;
  workerType: 'STAFF' | 'PROFESSIONAL' | null;
  staffProfileId: string | null;
  professionalProfileId: string | null;
  rating: number;
  comment: string | null;
  reviewerUserId: string;
}): Promise<RecordReviewResult> {
  try {
    await reviews().upsert({
      where: { sourceType_sourceId: { sourceType: data.sourceType, sourceId: data.sourceId } },
      create: data,
      update: {
        organizationId: data.organizationId,
        sourceTitle: data.sourceTitle,
        workerType: data.workerType,
        staffProfileId: data.staffProfileId,
        professionalProfileId: data.professionalProfileId,
        rating: data.rating,
        comment: data.comment,
        reviewerUserId: data.reviewerUserId,
      },
    });
    return { recorded: true };
  } catch (err: any) {
    // Pre-migration the table does not exist yet — the approval that
    // triggered this has already succeeded and must stay successful.
    console.warn('[DeliverableReview] capture skipped:', err?.message || err);
    return { recorded: false, reason: 'unavailable' };
  }
}

/**
 * Records the client's review for an approved delivery task. The
 * worker snapshot is the task's staff assignee at approval time.
 * Call only from the CLIENT approval path (isClientApproval) — an
 * operator's internal review is not a client quality signal.
 */
export async function recordDeliverableReviewForTask(
  taskId: string,
  input: DeliverableReviewInput
): Promise<RecordReviewResult> {
  if (input.rating === undefined || input.rating === null) return { recorded: false, reason: 'no-rating' };
  const rating = validRating(input.rating);
  if (rating === null) return { recorded: false, reason: 'invalid-rating' };

  const task = await db.serviceDeliveryTask.findUnique({ where: { id: taskId } }).catch(() => null);
  if (!task) return { recorded: false, reason: 'not-found' };

  return upsertReview({
    organizationId: task.organizationId,
    sourceType: 'DELIVERY_TASK',
    sourceId: task.id,
    sourceTitle: task.title,
    workerType: task.assignedStaffId ? 'STAFF' : null,
    staffProfileId: task.assignedStaffId ?? null,
    professionalProfileId: null,
    rating,
    comment: input.comment?.trim() || null,
    reviewerUserId: input.reviewerUserId,
  });
}

/**
 * Records the client's review for a signed-off milestone. The worker
 * snapshot mirrors payable attribution: the milestone's own assignee
 * (W-2 split work), falling back to the project's partner.
 */
export async function recordDeliverableReviewForMilestone(
  milestoneId: string,
  input: DeliverableReviewInput
): Promise<RecordReviewResult> {
  if (input.rating === undefined || input.rating === null) return { recorded: false, reason: 'no-rating' };
  const rating = validRating(input.rating);
  if (rating === null) return { recorded: false, reason: 'invalid-rating' };

  const milestone = await db.projectMilestone
    .findUnique({
      where: { id: milestoneId },
      include: { projectRequest: { select: { assignedPartnerId: true, organizationId: true } } },
    })
    .catch(() => null);
  if (!milestone) return { recorded: false, reason: 'not-found' };

  const partnerId: string | null =
    (milestone as any).assignedPartnerId ?? milestone.projectRequest.assignedPartnerId ?? null;

  return upsertReview({
    organizationId: milestone.projectRequest.organizationId,
    sourceType: 'PROJECT_MILESTONE',
    sourceId: milestone.id,
    sourceTitle: milestone.title,
    workerType: partnerId ? 'PROFESSIONAL' : null,
    staffProfileId: null,
    professionalProfileId: partnerId,
    rating,
    comment: input.comment?.trim() || null,
    reviewerUserId: input.reviewerUserId,
  });
}

/**
 * All reviews a client organisation has given. Defensive: degrades
 * to empty before the W-4 migration so client pages always load.
 */
export async function getReviewsForOrganization(organizationId: string) {
  return reviews()
    .findMany({
      where: { organizationId },
      orderBy: { updatedAt: 'desc' },
      take: 200,
    })
    .catch(() => []);
}

/**
 * Aggregate + recent feedback for one worker's home. Count and
 * average are computed from the real review records only — with no
 * reviews the average is null (never a placeholder number).
 */
export function summarizeWorkerReviews<T extends { rating: number }>(workerReviews: T[]) {
  const count = workerReviews.length;
  const average =
    count > 0
      ? Math.round((workerReviews.reduce((sum, r) => sum + r.rating, 0) / count) * 10) / 10
      : null;
  return { count, average, recent: workerReviews.slice(0, 5) };
}
