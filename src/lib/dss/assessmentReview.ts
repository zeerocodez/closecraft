/**
 * AG-4 (Agentic Platform Plan §2-B3 / §3 item 5 / §6 item 4) — the DSS AI
 * assessor is a proposer, not an authority.
 *
 * The assessor (src/lib/inngest/dss.ts) used to write the grade and unlock
 * the next module by itself — and it did so against fields the schema does
 * not have (`Submission.content`, `AssessmentScore.feedback/passed`,
 * `ModuleProgress.isUnlocked`), so its save step could never have run as
 * written. This module is the supervised pipeline on the real schema:
 *
 *   AI grades → recordAssessmentProposal():
 *     the AI's score/feedback land on AIGrade (the schema's AI-grade store),
 *     the full proposal — score, feedback, passed recommendation and
 *     identifiedWeaknesses — is preserved in AuditLog
 *     ('AI_ASSESSMENT_PROPOSED'), and the Submission moves to UNDER_REVIEW.
 *     NO grade is applied and NOTHING is unlocked by the AI.
 *
 *   A faculty member decides (DSS admin → Assessments):
 *     confirmAssessmentProposal() applies the grade (Submission → GRADED,
 *       AIGrade carries the confirmed score/feedback) and — only on a pass —
 *       unlocks the next module via ModuleProgress status 'UNLOCKED', the
 *       same next-module lookup the old auto-path used. Optional overrides
 *       adjust score/feedback/passed; the original AI proposal stays in the
 *       audit record untouched (repo rule: never erase the original AI
 *       decision when a human overrides it).
 *     rejectAssessmentProposal() marks the Submission REJECTED; the module
 *       stays locked and the unapplied proposal remains on record.
 *
 *   Both decisions write an AuditLog row recording who decided, when, and
 *   what was decided. Submissions that are not UNDER_REVIEW (including every
 *   pre-existing GRADED/REJECTED record) are refused with no writes — the
 *   demotion governs new submissions only.
 *
 * Submission.status is a free String in the schema; UNDER_REVIEW is the one
 * value this module adds to its vocabulary (SUBMITTED/GRADED/REJECTED are
 * the schema's own).
 */

export const PROPOSAL_STATUS = 'UNDER_REVIEW';

export interface AssessmentProposal {
  score: number;
  feedback: string;
  passed: boolean;
  identifiedWeaknesses: string[];
}

export interface AssessmentOverrides {
  score?: number;
  feedback?: string;
  passed?: boolean;
}

type Db = any;

function audit(
  db: Db,
  entry: {
    organizationId: string;
    actorType: 'AI' | 'USER';
    actorId?: string | null;
    action: string;
    submissionId: string;
    newState: unknown;
  },
) {
  return db.auditLog.create({
    data: {
      organizationId: entry.organizationId,
      actorType: entry.actorType,
      actorId: entry.actorId ?? null,
      action: entry.action,
      resourceType: 'Submission',
      resourceId: entry.submissionId,
      newState: JSON.stringify(entry.newState),
    },
  });
}

/** The preserved AI proposal for a submission, from its audit record. */
export async function loadAssessmentProposal(
  db: Db,
  submissionId: string,
): Promise<AssessmentProposal | null> {
  const row = await db.auditLog.findFirst({
    where: {
      resourceType: 'Submission',
      resourceId: submissionId,
      action: 'AI_ASSESSMENT_PROPOSED',
    },
    orderBy: { createdAt: 'desc' },
  });
  if (!row?.newState) return null;
  try {
    const parsed = JSON.parse(row.newState);
    if (typeof parsed?.score !== 'number' || typeof parsed?.passed !== 'boolean') return null;
    return {
      score: parsed.score,
      feedback: typeof parsed.feedback === 'string' ? parsed.feedback : '',
      passed: parsed.passed,
      identifiedWeaknesses: Array.isArray(parsed.identifiedWeaknesses)
        ? parsed.identifiedWeaknesses.filter((w: unknown) => typeof w === 'string')
        : [],
    };
  } catch {
    return null;
  }
}

/**
 * Record the AI assessor's output as a PROPOSAL. Applies no grade and
 * unlocks nothing. Refuses (no writes) when the submission is missing,
 * already decided, or its organisation cannot be established for the audit
 * record — an unauditable AI state must never exist.
 */
export async function recordAssessmentProposal(
  db: Db,
  input: {
    submissionId: string;
    organizationId?: string | null;
    proposal: AssessmentProposal;
  },
): Promise<{ recorded: boolean; reason?: string }> {
  const submission = await db.submission.findUnique({ where: { id: input.submissionId } });
  if (!submission) return { recorded: false, reason: 'SUBMISSION_NOT_FOUND' };
  if (submission.status === 'GRADED' || submission.status === 'REJECTED') {
    return { recorded: false, reason: 'ALREADY_DECIDED' };
  }
  if (!input.organizationId) return { recorded: false, reason: 'ORGANIZATION_NOT_FOUND' };

  const score = Math.round(input.proposal.score);
  await db.aIGrade.upsert({
    where: { submissionId: input.submissionId },
    update: { score, feedback: input.proposal.feedback },
    create: { submissionId: input.submissionId, score, feedback: input.proposal.feedback },
  });
  await db.submission.update({
    where: { id: input.submissionId },
    data: { status: PROPOSAL_STATUS },
  });
  await audit(db, {
    organizationId: input.organizationId,
    actorType: 'AI',
    action: 'AI_ASSESSMENT_PROPOSED',
    submissionId: input.submissionId,
    newState: { ...input.proposal, score },
  });
  return { recorded: true };
}

async function loadUnderReviewSubmission(db: Db, submissionId: string) {
  const submission = await db.submission.findUnique({
    where: { id: submissionId },
    include: { assignment: true, aiGrade: true },
  });
  if (!submission) return { error: 'SUBMISSION_NOT_FOUND' as const };
  if (submission.status !== PROPOSAL_STATUS || !submission.aiGrade) {
    return { error: 'NOT_UNDER_REVIEW' as const };
  }
  return { submission };
}

async function resolveModule(db: Db, submission: any) {
  const moduleId = submission.assignment?.moduleId;
  if (!moduleId) return null;
  return db.module.findUnique({ where: { id: moduleId } });
}

/**
 * Apply a human-confirmed grade. With no overrides this applies the AI
 * proposal verbatim; overrides replace individual fields. Unlocks the next
 * module only when the final decision is a pass.
 */
export async function confirmAssessmentProposal(
  db: Db,
  input: {
    submissionId: string;
    decidedByUserId: string;
    organizationId: string;
    overrides?: AssessmentOverrides;
  },
): Promise<{ applied: boolean; reason?: string; unlockedModuleId?: string | null }> {
  const loaded = await loadUnderReviewSubmission(db, input.submissionId);
  if ('error' in loaded) return { applied: false, reason: loaded.error };
  const { submission } = loaded;

  const moduleRecord = await resolveModule(db, submission);
  if (!moduleRecord) return { applied: false, reason: 'MODULE_NOT_FOUND' };
  if (moduleRecord.organizationId !== input.organizationId) {
    return { applied: false, reason: 'WRONG_ORGANIZATION' };
  }

  const proposal = await loadAssessmentProposal(db, input.submissionId);
  if (!proposal) return { applied: false, reason: 'PROPOSAL_NOT_FOUND' };

  const finalScore = Math.round(input.overrides?.score ?? proposal.score);
  const finalPassed = input.overrides?.passed ?? proposal.passed;
  const finalFeedback = input.overrides?.feedback ?? proposal.feedback;

  // Apply the grade: the confirmed values become the student's grade record.
  // The original AI proposal is NOT erased — it stays in the
  // AI_ASSESSMENT_PROPOSED audit row and is echoed in the decision row.
  await db.aIGrade.update({
    where: { submissionId: input.submissionId },
    data: { score: finalScore, feedback: finalFeedback },
  });
  await db.submission.update({
    where: { id: input.submissionId },
    data: { status: 'GRADED' },
  });

  // Unlock exactly as the old auto-path intended — same next-module lookup —
  // but on the schema's real field (ModuleProgress.status), and only now
  // that a human has confirmed a pass.
  let unlockedModuleId: string | null = null;
  if (finalPassed && moduleRecord.courseId) {
    const nextModule = await db.module.findFirst({
      where: { courseId: moduleRecord.courseId, orderIndex: { gt: moduleRecord.orderIndex } },
      orderBy: { orderIndex: 'asc' },
    });
    if (nextModule) {
      await db.moduleProgress.upsert({
        where: {
          studentId_moduleId: { studentId: submission.studentId, moduleId: nextModule.id },
        },
        update: { status: 'UNLOCKED' },
        create: { studentId: submission.studentId, moduleId: nextModule.id, status: 'UNLOCKED' },
      });
      unlockedModuleId = nextModule.id;
    }
  }

  await audit(db, {
    organizationId: input.organizationId,
    actorType: 'USER',
    actorId: input.decidedByUserId,
    action: 'AI_ASSESSMENT_CONFIRMED',
    submissionId: input.submissionId,
    newState: {
      aiProposal: proposal,
      final: { score: finalScore, passed: finalPassed, feedback: finalFeedback },
      overridden:
        finalScore !== proposal.score ||
        finalPassed !== proposal.passed ||
        finalFeedback !== proposal.feedback,
      unlockedModuleId,
    },
  });
  return { applied: true, unlockedModuleId };
}

/**
 * Reject the AI proposal: the submission is marked REJECTED, the module
 * stays locked, no grade is applied, and the AI's proposal remains on
 * record (AIGrade + audit) as an unapplied proposal.
 */
export async function rejectAssessmentProposal(
  db: Db,
  input: {
    submissionId: string;
    decidedByUserId: string;
    organizationId: string;
    reason?: string;
  },
): Promise<{ rejected: boolean; reason?: string }> {
  const loaded = await loadUnderReviewSubmission(db, input.submissionId);
  if ('error' in loaded) return { rejected: false, reason: loaded.error };
  const { submission } = loaded;

  const moduleRecord = await resolveModule(db, submission);
  if (!moduleRecord) return { rejected: false, reason: 'MODULE_NOT_FOUND' };
  if (moduleRecord.organizationId !== input.organizationId) {
    return { rejected: false, reason: 'WRONG_ORGANIZATION' };
  }

  const proposal = await loadAssessmentProposal(db, input.submissionId);

  await db.submission.update({
    where: { id: input.submissionId },
    data: { status: 'REJECTED' },
  });
  await audit(db, {
    organizationId: input.organizationId,
    actorType: 'USER',
    actorId: input.decidedByUserId,
    action: 'AI_ASSESSMENT_REJECTED',
    submissionId: input.submissionId,
    newState: { aiProposal: proposal, reason: input.reason ?? null },
  });
  return { rejected: true };
}

/**
 * How a submission's status reads to the student. A grade is final — and a
 * score may be shown — only after a human has confirmed it (GRADED). An
 * UNDER_REVIEW submission shows the review state, never a final grade.
 */
export function submissionStatusView(status: string): { label: string; isFinal: boolean } {
  switch (status) {
    case PROPOSAL_STATUS:
      return {
        label: 'Under review — a faculty member confirms your grade before it is final.',
        isFinal: false,
      };
    case 'GRADED':
      return { label: 'Graded', isFinal: true };
    case 'REJECTED':
      return { label: 'Not accepted', isFinal: true };
    default:
      return { label: 'Submitted — awaiting assessment', isFinal: false };
  }
}
