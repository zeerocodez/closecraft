import crypto from 'crypto';

/**
 * Finish-and-score a practice chat, reliably (11 Dec 2026 rebuild).
 *
 * Emmanuel's drill crashed at the scoring step ("network error") and
 * the old code marked the session COMPLETED before scoring, recorded a
 * FAILED evaluation as if it were a result, and let a coach-
 * recommendation failure after a successful score turn the whole thing
 * into a failure. Student work must never be lost and scoring must
 * always be retryable from the saved transcript.
 *
 * Order of operations here:
 * 1. If a finished score already exists, return it (idempotent —
 *    double taps and retries never create duplicate scores).
 * 2. Persist the student's notes + transcript snapshot and mark the
 *    session AWAITING_EVALUATION *before* scoring.
 * 3. Score. On success: save the evaluation, mark COMPLETED.
 *    On failure: record the failed attempt for support, leave the
 *    session AWAITING_EVALUATION, return a plain retryable error.
 *    The transcript is already saved, so "Get my score" can retry
 *    without the student redoing the chat.
 */

export interface FinishEvaluationDeps {
  db: any;
  evaluate: (input: any) => Promise<any>;
}

export interface FinishEvaluationResult {
  success: boolean;
  evaluation?: any;
  alreadyScored?: boolean;
  retryable?: boolean;
  error?: string;
  session?: any;
}

export const SCORING_RETRY_MESSAGE =
  'Your practice chat is saved. We could not finish your score just now — tap “Get my score” to try again. You do not need to redo the chat.';

export async function finishAndScoreSession(
  deps: FinishEvaluationDeps,
  input: { sessionId: string; userId: string; submittedNotes?: string },
): Promise<FinishEvaluationResult> {
  const { db, evaluate } = deps;
  const submittedNotes = input.submittedNotes?.trim() || undefined;

  const session = await db.practiceSession.findUnique({
    where: { id: input.sessionId },
    include: {
      scenario: true,
      turns: { orderBy: { turnNumber: 'asc' } },
      evaluations: { orderBy: { evaluationVersion: 'desc' } },
    },
  });

  if (!session) return { success: false, error: 'We could not find that practice chat.' };
  if (session.userId !== input.userId) {
    return { success: false, error: 'That practice chat belongs to another student.' };
  }

  const evaluations = session.evaluations || [];
  const finished = evaluations.find((e: any) => (e.state || 'COMPLETED') === 'COMPLETED');
  if (finished) {
    if (session.status !== 'COMPLETED') {
      await db.practiceSession.update({
        where: { id: session.id },
        data: { status: 'COMPLETED', completedAt: session.completedAt || new Date() },
      });
    }
    return { success: true, evaluation: finished, alreadyScored: true, session };
  }

  const studentTurns = (session.turns || []).filter((t: any) => t.senderType === 'STUDENT');
  if (studentTurns.length === 0) {
    return {
      success: false,
      error: 'Chat with the buyer a little first — then finish to get your score.',
      session,
    };
  }

  const notesToSave = submittedNotes ?? session.submittedNotes ?? null;

  // Persist everything before scoring: transcript is already in
  // practiceTurn rows; save notes + snapshot hash + waiting state now.
  const evidenceHash = crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        transcript: (session.turns || []).map((t: any) => ({
          id: t.id,
          turnNumber: t.turnNumber,
          sender: t.senderType,
          content: t.content,
        })),
        submittedNotes: notesToSave,
        scenarioVersion: session.scenarioVersion,
        rubricVersion: session.rubricVersion,
      }),
    )
    .digest('hex');

  await db.practiceSession.update({
    where: { id: session.id },
    data: {
      status: 'AWAITING_EVALUATION',
      submittedNotes: notesToSave,
      evidenceHash,
    },
  });

  const nextVersion =
    evaluations.reduce((max: number, e: any) => Math.max(max, e.evaluationVersion || 1), 0) + 1;

  const transcript = (session.turns || []).map((t: any) => ({
    id: t.id,
    turnNumber: t.turnNumber,
    senderType: t.senderType,
    content: t.content,
    createdAt: t.createdAt,
    clientRequestId: t.clientRequestId,
  }));

  let evalResult: any;
  try {
    evalResult = await evaluate({
      scenarioTitle: session.scenario.title,
      learningObjective: session.scenario.learningObjective,
      applicableCriteria: session.scenario.applicableRubricKeys,
      approvedOfferFacts: session.scenario.approvedOfferFacts,
      serverBuyerFacts: session.scenario.serverBuyerFacts,
      transcript,
      submittedNotes: notesToSave || undefined,
      requiredSubmissions: session.scenario.requiredSubmissions || [],
      isCapstone: session.scenario.isCapstone,
      hintsUsed: session.hintsUsed || 0,
      isAssisted: session.isAssisted || false,
    });
  } catch (err: any) {
    console.error('[finishAndScoreSession] scoring failed, transcript saved for retry:', err);
    try {
      await db.practiceEvaluation.create({
        data: {
          sessionId: session.id,
          evaluationVersion: nextVersion,
          state: 'FAILED',
          errorMessage: err?.message || 'Scoring temporarily unavailable.',
          objectiveOutcome: 'Score not finished yet',
          strongestBehaviour: 'Your practice chat is saved.',
          prioritisedCorrection: 'Tap “Get my score” to try scoring again.',
          evidenceForCorrection: '',
          improvedResponseExample: '',
          totalScore: 0,
          maxPossibleScore: (session.scenario.applicableRubricKeys || []).length * 2,
          percentage: 0,
        },
      });
    } catch (recordErr) {
      console.error('[finishAndScoreSession] could not record failed attempt:', recordErr);
    }
    return { success: false, retryable: true, error: SCORING_RETRY_MESSAGE, session };
  }

  const savedEvaluation = await db.practiceEvaluation.create({
    data: {
      sessionId: session.id,
      evaluationVersion: nextVersion,
      state: 'COMPLETED',
      promptVersion: 'EVAL-2026.1',
      scenarioVersion: session.scenarioVersion,
      rubricVersion: session.rubricVersion,
      evidenceSnapshotId: evalResult.evidenceSnapshotId,
      totalScore: evalResult.totalScore,
      maxPossibleScore: evalResult.maxPossibleScore,
      percentage: evalResult.percentage,
      passedThreshold: evalResult.passedThreshold,
      objectiveOutcome: evalResult.objectiveOutcome,
      strongestBehaviour: evalResult.strongestBehaviour,
      prioritisedCorrection: evalResult.prioritisedCorrection,
      evidenceForCorrection: evalResult.evidenceForCorrection,
      improvedResponseExample: evalResult.improvedResponseExample,
      followUpExerciseSuggestion: evalResult.followUpExerciseSuggestion,
      criticalFlags: evalResult.criticalFlags,
      hasUnresolvedCriticalFlag: evalResult.hasUnresolvedCriticalFlag,
      evaluatorRole: 'AI',
      criterionScores: {
        create: (evalResult.criterionScores || []).map((c: any) => ({
          criterionKey: c.criterionKey,
          criterionLabel: c.criterionLabel,
          score: c.score,
          assessmentStatus: c.assessmentStatus,
          omissionReason: c.omissionReason,
          notAssessedReason: c.notAssessedReason,
          isApplicable: c.isApplicable,
          observedEvidence: c.observedEvidence,
          quotedTurnIds: c.quotedTurnIds,
          reasoning: c.reasoning,
          evidenceSufficiency: c.evidenceSufficiency,
        })),
      },
    },
    include: { criterionScores: true },
  });

  await db.practiceSession.update({
    where: { id: session.id },
    data: { status: 'COMPLETED', completedAt: new Date() },
  });

  return { success: true, evaluation: savedEvaluation, session };
}
