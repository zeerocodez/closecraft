'use server';

import prisma from '@/lib/prisma';
import { auth } from '@/lib/auth';
import { revalidatePath } from 'next/cache';
import { projectStudentScenario, listAuthorisedScenarios, seedScenariosIfEmpty } from '@/lib/practice/scenarios';
import { generateBuyerResponse } from '@/lib/practice/simulation';
import { evaluatePracticeSession } from '@/lib/practice/evaluation';
import { finishAndScoreSession } from '@/lib/practice/finish-evaluation';
import { getTeachStatus, getStarterTeachStatus, drillGate, GUIDED_MODE } from '@/lib/dss/teach-first';
import {
  enrolledCourseSlugsForUser,
  filterScenariosForSlugs,
  isDssAdminForOrg,
  scenarioAccessForSlugs,
} from '@/lib/dss/course-access';
import { resolveDssOrganizationId } from '@/lib/dss/home-org';
import { isStarterScenarioSlug } from '@/lib/practice/starter-scenarios';
import { calculateComparableTrend, computeCoachRecommendation } from '@/lib/practice/analytics';
import { issueVerifiableCredential, autoIssueCertificateIfEarned } from '@/lib/practice/credentials';
import { ApprovedOfferFacts, ServerBuyerFacts, BuyerPersona } from '@/lib/practice/types';
import { guidedHint, EVAL_PROMPT_VERSION } from '@/lib/practice/engine-core';

/**
 * Guided practice has one canonical mode string (GUIDED_PRACTICE, from
 * teach-first). Sessions started by the buyer-engine build used
 * 'GUIDED'; recognise both so guided behaviour (hints, unscored
 * feedback, teach-first gate) never depends on which build created
 * the session.
 */
function isGuidedMode(mode: string | null | undefined): boolean {
  return mode === GUIDED_MODE || mode === 'GUIDED';
}

function safeRevalidatePath(path: string) {
  try {
    revalidatePath(path);
  } catch {
    // In Next.js App Router, revalidatePath cannot be executed during GET SSR rendering
  }
}

/**
 * Ensures user is authenticated and returns user details.
 */
async function requireAuth() {
  const session = await auth();
  if (!session?.user?.id) {
    throw new Error('Unauthorized: please sign in to access practical training.');
  }
  return {
    userId: session.user.id,
    userEmail: session.user.email,
    userName: session.user.name,
    organizationId: (session as any)?.organizationId as string | undefined,
    userRole: (session as any)?.role || 'USER',
  };
}

/**
 * Saves or updates onboarding purpose and learner profile.
 */
export async function saveLearnerOnboardingPurpose(data: {
  onboardingPurpose: 'SKILLS_DEVELOPMENT' | 'BUSINESS_PROCESS';
  targetRole?: string;
  currentExperience?: string;
  preferredChannel?: string;
  mainSkillGoal?: string;
  availablePracticeMinutes?: number;
  timeZone?: string;
  currency?: string;
}) {
  const { userId } = await requireAuth();

  const profile = await prisma.learnerProfile.upsert({
    where: { userId },
    create: {
      userId,
      onboardingPurpose: data.onboardingPurpose,
      targetRole: data.targetRole || 'Appointment Setter',
      currentExperience: data.currentExperience || 'BEGINNER',
      preferredChannel: data.preferredChannel || 'WHATSAPP',
      mainSkillGoal: data.mainSkillGoal || 'Discovery & Diagnosis',
      availablePracticeMinutes: data.availablePracticeMinutes || 15,
      timeZone: data.timeZone || 'Africa/Lagos',
      currency: data.currency || 'NGN',
    },
    update: {
      onboardingPurpose: data.onboardingPurpose,
      targetRole: data.targetRole,
      currentExperience: data.currentExperience,
      preferredChannel: data.preferredChannel,
      mainSkillGoal: data.mainSkillGoal,
      availablePracticeMinutes: data.availablePracticeMinutes,
      timeZone: data.timeZone,
      currency: data.currency,
    },
  });

  safeRevalidatePath('/practice');
  return { success: true, profile };
}

/**
 * Retrieves the current learner profile.
 */
export async function getLearnerProfile() {
  const { userId } = await requireAuth();
  return prisma.learnerProfile.findUnique({
    where: { userId },
  });
}

/**
 * Lists authorised scenarios for the active user (sanitized projections).
 */
export async function getAuthorisedScenarios(filters?: {
  difficulty?: string;
  workshopNumber?: number;
  scenarioFamily?: string;
  targetRole?: string;
  channel?: string;
  searchQuery?: string;
  isCapstone?: boolean;
}) {
  const { userId, organizationId } = await requireAuth();
  const scenarios = await listAuthorisedScenarios({
    ...filters,
    organizationId,
  });
  // Access follows DSS enrolment (admins see all): Starter drills for
  // Starter students, workshop drills for Sprint/Flagship students.
  const dssOrgId = await resolveDssOrganizationId(prisma as any, organizationId);
  const enrolledSlugs = await enrolledCourseSlugsForUser(prisma as any, userId);
  const isAdmin = await isDssAdminForOrg(prisma as any, userId, dssOrgId);
  return filterScenariosForSlugs(scenarios, enrolledSlugs, { isAdmin });
}

/**
 * Starts or resumes a practice session.
 */
export async function startPracticeSession(data: {
  scenarioId: string;
  parentAttemptId?: string;
  changedCondition?: string;
  mode?: 'PRACTICE' | 'DRILL' | 'ASSIGNMENT' | 'CAPSTONE' | 'GUIDED_PRACTICE' | 'GUIDED';
  assignmentId?: string;
  lessonId?: string;
  moduleId?: string;
}) {
  const { userId, organizationId } = await requireAuth();
  await seedScenariosIfEmpty();

  const cleanScenarioId = data.scenarioId?.trim();
  let scenario = cleanScenarioId ? await prisma.practiceScenario.findUnique({
    where: { id: cleanScenarioId },
  }) : null;

  // Fallback to fuzzy prefix match or first available published scenario if ID is partially truncated
  if (!scenario && cleanScenarioId) {
    const prefix = cleanScenarioId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 15);
    if (prefix.length >= 8) {
      scenario = await prisma.practiceScenario.findFirst({
        where: {
          id: { startsWith: prefix },
          isPublished: true,
        },
      });
    }
    if (!scenario) {
      scenario = await prisma.practiceScenario.findFirst({
        where: { isPublished: true },
        orderBy: { workshopNumber: 'asc' },
      });
    }
  }

  if (!scenario) {
    throw new Error('Scenario not found or no published scenarios available.');
  }

  // Tenant access check: if scenario belongs to an organization, user must belong to it
  if (scenario.organizationId && scenario.organizationId !== organizationId) {
    throw new Error('Forbidden: you do not have access to this organization scenario.');
  }

  // Enrolment scoping, enforced server-side (15 Dec 2026): Starter
  // drills require Starter enrolment; workshop drills require Sprint
  // or Flagship enrolment. DSS admins keep oversight access. Comp and
  // student-zero access arrive as real enrolments, so they pass.
  const dssOrgId = await resolveDssOrganizationId(prisma as any, organizationId);
  const enrolledSlugs = await enrolledCourseSlugsForUser(prisma as any, userId);
  const isAdmin = await isDssAdminForOrg(prisma as any, userId, dssOrgId);
  const access = scenarioAccessForSlugs(enrolledSlugs, scenario, { isAdmin });
  if (!access.allowed) {
    throw new Error(access.reason);
  }

  // Teach → guided practice → assessed drill, enforced server-side
  // for DSS curriculum scenarios (Emmanuel, 11 Dec 2026). A student is
  // never sent to evaluation on untaught material.
  const requestedMode =
    data.mode === 'GUIDED'
      ? GUIDED_MODE
      : data.mode || (scenario.isCapstone ? 'CAPSTONE' : 'PRACTICE');
  if (isStarterScenarioSlug(scenario.slug)) {
    // Starter practice is guided coaching only — no scored attempt,
    // no pass mark — and opens after Starter Lessons 1–5.
    if (!isGuidedMode(requestedMode)) {
      throw new Error('Starter practice is guided coaching with feedback — there is no scored attempt in Starter. Start guided practice instead.');
    }
    if (!isAdmin) {
      const teach = await getStarterTeachStatus(prisma as any, userId);
      if (!teach.lessonsComplete) {
        throw new Error(teach.lockReason);
      }
    }
  }
  if (scenario.workshopNumber) {
    const teach = await getTeachStatus(prisma, userId, scenario.workshopNumber);
    const prior = await prisma.practiceSession.findMany({
      where: { userId, scenarioId: scenario.id },
      select: { mode: true, status: true },
    });
    const gate = drillGate({
      mode: requestedMode,
      isCapstone: Boolean(scenario.isCapstone),
      lessonsComplete: teach.lessonsComplete,
      guidedDone: prior.some(
        (x: any) => isGuidedMode(x.mode) && ['COMPLETED','AWAITING_EVALUATION'].includes(x.status),
      ),
      alreadyScored: prior.some(
        (x: any) => !isGuidedMode(x.mode) && x.status === 'COMPLETED',
      ),
    });
    if (!gate.allowed) {
      throw new Error(gate.reason || teach.lockReason);
    }
  }

  // If retrying, check parent attempt
  let parentAttempt = null;
  if (data.parentAttemptId) {
    parentAttempt = await prisma.practiceSession.findUnique({
      where: { id: data.parentAttemptId },
    });
    if (parentAttempt && parentAttempt.userId !== userId) {
      throw new Error('Forbidden: cannot retry an attempt that does not belong to you.');
    }
  }

  // Determine effective assignment linkage. assignmentId is a foreign
  // key to PracticeAssignment, but several callers pass a lesson or
  // module id here; writing those straight through (including a
  // 'lesson-<id>' encoding) violated the FK and the launch failed
  // with a masked framework error shown to the student (11 Dec
  // 2026). Only link a real assignment row; lesson completion is
  // credited via the scenario's sourceLessonId at finish time.
  let effectiveAssignmentId: string | null = null;
  if (data.assignmentId) {
    const assignment = await prisma.practiceAssignment.findUnique({
      where: { id: data.assignmentId },
      select: { id: true },
    });
    effectiveAssignmentId = assignment?.id ?? null;
  }

  // Create session
  const session = await prisma.practiceSession.create({
    data: {
      userId,
      scenarioId: scenario.id,
      organizationId: scenario.organizationId || organizationId || null,
      scenarioVersion: scenario.version,
      rubricVersion: scenario.rubricVersion,
      status: 'IN_PROGRESS',
      mode: requestedMode,
      parentAttemptId: data.parentAttemptId || null,
      changedCondition: data.changedCondition || null,
      assignmentId: effectiveAssignmentId,
      currentTurnCount: 1,
    },
  });

  // Seed the initial turn from the buyer
  await prisma.practiceTurn.create({
    data: {
      sessionId: session.id,
      turnNumber: 1,
      senderType: 'BUYER',
      content: scenario.initialMessage,
    },
  });

  safeRevalidatePath('/practice');
  return {
    sessionId: session.id,
    scenario: projectStudentScenario(scenario),
    initialTurn: {
      turnNumber: 1,
      senderType: 'BUYER',
      content: scenario.initialMessage,
    },
  };
}

/**
 * Submits a student turn and retrieves the buyer's response.
 * Idempotent with clientRequestId to prevent duplicate turn submissions.
 */
export async function submitPracticeTurn(data: {
  sessionId: string;
  clientRequestId: string;
  content: string;
}) {
  const { userId } = await requireAuth();

  const session = await prisma.practiceSession.findUnique({
    where: { id: data.sessionId },
    include: {
      scenario: true,
      turns: { orderBy: { turnNumber: 'asc' } },
    },
  });

  if (!session) {
    throw new Error('Practice session not found.');
  }

  if (session.userId !== userId) {
    throw new Error('Forbidden: this practice session belongs to another user.');
  }

  if (session.status === 'COMPLETED' || session.status === 'AWAITING_EVALUATION') {
    throw new Error('This practice chat is finished. Get your score to see how you did.');
  }

  // Idempotency check: if clientRequestId already processed, return existing turns.
  // If the student turn was saved but the buyer reply never landed
  // (network drop, provider timeout), generate it now — a student is
  // never left staring at a dead conversation.
  const existingTurn = session.turns.find((t) => t.clientRequestId === data.clientRequestId);
  let studentTurn: any = existingTurn || null;
  if (existingTurn) {
    const nextBuyerTurn = session.turns.find(
      (t) => t.turnNumber === existingTurn.turnNumber + 1 && t.senderType === 'BUYER'
    );
    if (nextBuyerTurn) {
      return {
        success: true,
        studentTurn: existingTurn,
        buyerTurn: nextBuyerTurn,
        turnCount: session.turns.length,
        maxTurns: session.scenario.maxTurns,
      };
    }
    try {
      const recovered = await generateAndPersistBuyerTurn(session, existingTurn);
      return {
        success: true,
        studentTurn: existingTurn,
        buyerTurn: recovered.buyerTurn,
        isEndingTurn: recovered.isEndingTurn,
        turnCount: recovered.buyerTurn.turnNumber,
        maxTurns: session.scenario.maxTurns,
        hint: recovered.hint,
      };
    } catch (buyerErr) {
      console.error('[submitPracticeTurn] buyer reply recovery failed; student turn saved:', buyerErr);
      return {
        success: false,
        retryable: true,
        studentTurn: existingTurn,
        buyerTurn: null,
        error:
          'Your message is saved, but the buyer’s reply did not come through. Tap “Get the buyer’s reply” to continue.',
        turnCount: existingTurn.turnNumber,
        maxTurns: session.scenario.maxTurns,
        hint: null,
      };
    }
  }

  const nextTurnNumber = studentTurn ? studentTurn.turnNumber : session.turns.length + 1;

  // 1. Persist the student turn first (unless this is a reply retry).
  if (!studentTurn) {
    studentTurn = await prisma.practiceTurn.create({
      data: {
        sessionId: session.id,
        turnNumber: nextTurnNumber,
        senderType: 'STUDENT',
        content: data.content.trim(),
        clientRequestId: data.clientRequestId,
      },
    });
  }

  // 2. Generate and persist the buyer response. If generation fails,
  // the student turn is already saved: return a plain retryable
  // result (never a raw error) and the retry reuses the same
  // clientRequestId, so the orphan-recovery path above answers it
  // without duplicating the student's message.
  try {
    const { buyerTurn, isEndingTurn, hint } = await generateAndPersistBuyerTurn(session, studentTurn);

    return {
      success: true,
      studentTurn,
      buyerTurn,
      isEndingTurn,
      turnCount: buyerTurn.turnNumber,
      maxTurns: session.scenario.maxTurns,
      hint,
    };
  } catch (buyerErr) {
    console.error('[submitPracticeTurn] buyer reply failed; student turn saved:', buyerErr);
    return {
      success: false,
      retryable: true,
      studentTurn,
      buyerTurn: null,
      error:
        'Your message is saved, but the buyer’s reply did not come through. Tap “Get the buyer’s reply” to continue.',
      turnCount: studentTurn.turnNumber,
      maxTurns: session.scenario.maxTurns,
      hint: null,
    };
  }
}

/**
 * Generates the buyer reply for a persisted student turn and saves it.
 * Shared by the normal path and orphan-turn recovery. Guided mode
 * also returns a plain-words next-move hint for the student.
 */
async function generateAndPersistBuyerTurn(
  session: any,
  studentTurn: { turnNumber: number; content: string }
) {
  const history = session.turns
    .filter((t: any) => t.turnNumber < studentTurn.turnNumber)
    .map((t: any) => ({
      senderType: t.senderType as 'STUDENT' | 'BUYER',
      content: t.content,
    }));

  // Throws on provider failure; callers turn that into a plain
  // retryable result with the student turn already saved.
  const buyerResponse = await generateBuyerResponse({
    scenarioTitle: session.scenario.title,
    scenarioDifficulty: session.scenario.difficulty,
    studentBrief: session.scenario.studentBrief,
    approvedOfferFacts: session.scenario.approvedOfferFacts as unknown as ApprovedOfferFacts,
    serverBuyerFacts: session.scenario.serverBuyerFacts as unknown as ServerBuyerFacts,
    buyerPersona: session.scenario.buyerPersona as unknown as BuyerPersona,
    history,
    studentMessage: studentTurn.content,
    turnNumber: studentTurn.turnNumber,
    maxTurns: session.scenario.maxTurns,
    channel: session.scenario.channel,
    guided: session.mode === 'GUIDED' || session.mode === GUIDED_MODE,
  });

  const buyerTurnNumber = studentTurn.turnNumber + 1;
  const buyerTurn = await prisma.practiceTurn.create({
    data: {
      sessionId: session.id,
      turnNumber: buyerTurnNumber,
      senderType: 'BUYER',
      content: buyerResponse.buyerReply,
      revealedFacts: buyerResponse.revealedFacts,
    },
  });

  await prisma.practiceSession.update({
    where: { id: session.id },
    data: { currentTurnCount: buyerTurnNumber },
  });

  // Persist buyer-engine telemetry (11 Dec 2026 audit: engineMode was
  // computed but never stored, so model-vs-fallback was invisible).
  // Best-effort audit row — never blocks the student's drill, never
  // rendered to students.
  if (session.organizationId) {
    try {
      await prisma.auditLog.create({
        data: {
          actorType: 'AI',
          action: 'DSS_BUYER_TURN',
          resourceType: 'PracticeSession',
          resourceId: session.id,
          organizationId: session.organizationId,
          metadata: JSON.stringify({
            engineMode: buyerResponse.engineMode,
            usageTokens: buyerResponse.usageTokens,
            estimatedCostUsd: buyerResponse.estimatedCostUsd,
            latencyMs: buyerResponse.latencyMs,
            turnNumber: buyerTurnNumber,
          }),
        },
      });
    } catch { /* telemetry is best-effort */ }
  }

  const studentTurnCount = history.filter((h: any) => h.senderType === 'STUDENT').length + 1;
  const hint = isGuidedMode(session.mode)
    ? guidedHint({
        learningObjective: session.scenario.learningObjective,
        studentTurnCount,
        lastBuyerMessage: buyerResponse.buyerReply,
      })
    : null;

  return {
    buyerTurn,
    isEndingTurn: buyerResponse.isEndingTurn || buyerTurnNumber >= session.scenario.maxTurns,
    hint,
  };
}

/**
 * Finishes the session and scores it. Transcript + notes are persisted
 * before scoring (see finish-evaluation.ts); scoring is idempotent and
 * retryable, and post-score side effects can never turn a saved score
 * into a failure shown to the student.
 */
export async function finishAndEvaluateSession(
  data: string | { sessionId: string; submittedNotes?: string }
) {
  const sessionId = typeof data === 'string' ? data : data.sessionId;
  const submittedNotes = typeof data === 'string' ? undefined : data.submittedNotes?.trim();
  const { userId } = await requireAuth();

  // The reliability helper owns persistence/idempotency; this wrapper
  // feeds the engine the curriculum context it needs for taught-only
  // scoring and guided feedback-only mode, and captures the engine
  // metadata the helper does not store.
  const sessionMeta = await prisma.practiceSession
    .findUnique({
      where: { id: sessionId },
      select: { mode: true, scenario: { select: { workshopNumber: true } } },
    })
    .catch(() => null);
  let engineMeta: { engineMode?: string; usageTokens?: number | null } = {};
  const result = await finishAndScoreSession(
    {
      db: prisma,
      evaluate: async (input: any) => {
        const evalResult: any = await evaluatePracticeSession({
          ...input,
          workshopNumber: sessionMeta?.scenario?.workshopNumber ?? null,
          guided: isGuidedMode(sessionMeta?.mode),
        });
        engineMeta = {
          engineMode: evalResult.engineMode,
          usageTokens: evalResult.usageTokens ?? null,
        };
        return evalResult;
      },
    },
    { sessionId, userId, submittedNotes },
  );

  if (!result.success) {
    return {
      success: false,
      retryable: Boolean(result.retryable),
      error: result.error || 'Your practice chat is saved. Tap retry to get your score.',
    };
  }

  if (!result.alreadyScored && result.evaluation?.id) {
    // Record which engine scored this and the idempotency key for the
    // frozen evidence. Non-blocking: a saved score is never failed
    // by bookkeeping.
    try {
      await prisma.practiceEvaluation.update({
        where: { id: result.evaluation.id },
        data: {
          modelUsed: engineMeta.engineMode || null,
          usageTokens: engineMeta.usageTokens ?? null,
          promptVersion: EVAL_PROMPT_VERSION,
          idempotencyKey: result.evaluation.evidenceSnapshotId
            ? `${sessionId}:${result.evaluation.evidenceSnapshotId}`
            : null,
        },
      });
    } catch (metaErr) {
      console.warn('[finishAndEvaluateSession] Evaluation metadata non-blocking:', metaErr);
    }
  }

  if (!result.alreadyScored && result.session) {
    const session = result.session;
    // Each side effect is isolated: none may fail the student's score.
    if (session.assignmentId && !session.assignmentId.startsWith('lesson-')) {
      try {
        await prisma.practiceAssignment.update({
          where: { id: session.assignmentId },
          data: { status: 'SUBMITTED' },
        });
      } catch (assignErr) {
        console.warn('[finishAndEvaluateSession] Assignment update non-blocking:', assignErr);
      }
    }

    const effectiveLessonId = session.assignmentId?.startsWith('lesson-')
      ? session.assignmentId.replace('lesson-', '')
      : (session.scenario as any)?.sourceLessonId;

    if (effectiveLessonId) {
      try {
        const studentProfile = await prisma.studentProfile.findUnique({
          where: { userId },
        });
        if (studentProfile) {
          await prisma.lessonProgress.upsert({
            where: {
              studentId_lessonId: {
                studentId: studentProfile.id,
                lessonId: effectiveLessonId,
              },
            },
            create: {
              studentId: studentProfile.id,
              lessonId: effectiveLessonId,
              status: 'COMPLETED',
              completedAt: new Date(),
            },
            update: {
              status: 'COMPLETED',
              completedAt: new Date(),
            },
          });
        }
      } catch (lessonErr) {
        console.warn('[finishAndEvaluateSession] Non-blocking lessonProgress update:', lessonErr);
      }
    }

    try {
      const recommendation = await computeCoachRecommendation(userId);
      if (recommendation.suggestedScenarioId) {
        await prisma.coachRecommendation.create({
          data: {
            userId,
            targetSkill: recommendation.targetSkill,
            plainReason: recommendation.plainReason,
            triggeringEvidence: recommendation.triggeringEvidence as any,
            suggestedScenarioId: recommendation.suggestedScenarioId,
            status: 'ACTIVE',
          },
        });
      }
    } catch (coachErr) {
      console.warn('[finishAndEvaluateSession] Coach recommendation non-blocking:', coachErr);
    }
  }

  // Certificate auto-issue (Emmanuel, 11 Dec 2026): capstone passed at
  // 12/16 with no critical flag → certificate issued immediately, no
  // manual step. Runs on the already-scored path too, so a retry after
  // any earlier failure still delivers it. Never fails the score.
  let certificate: { issued: boolean; code?: string } | null = null;
  try {
    const scenario = (result.session as any)?.scenario;
    if (result.evaluation?.id && scenario) {
      certificate = await autoIssueCertificateIfEarned({
        userId,
        evaluationId: result.evaluation.id,
        isCapstone: Boolean(scenario.isCapstone),
        totalScore: result.evaluation.totalScore ?? 0,
        hasUnresolvedCriticalFlag: Boolean(result.evaluation.hasUnresolvedCriticalFlag),
      });
    }
  } catch (certErr) {
    console.warn('[finishAndEvaluateSession] Certificate auto-issue non-blocking:', certErr);
  }

  safeRevalidatePath('/practice');
  safeRevalidatePath('/practice/intelligence');
  safeRevalidatePath('/practice/coach');
  safeRevalidatePath('/dss/dashboard');
  safeRevalidatePath('/dss/roleplay');
  safeRevalidatePath('/dss/certificates');

  return {
    success: true,
    evaluation: result.evaluation,
    alreadyScored: Boolean(result.alreadyScored),
    certificate,
  };
}

/**
 * Requests an in-practice coaching hint.
 * Increments hintsUsed and marks the attempt as assisted.
 * Disabled for formal capstone assessments.
 */
export async function recordPracticeHintAction(sessionId: string) {
  const { userId } = await requireAuth();

  const session = await prisma.practiceSession.findUnique({
    where: { id: sessionId },
    include: {
      scenario: true,
      turns: { orderBy: { turnNumber: 'desc' }, take: 1 },
    },
  });

  if (!session) {
    throw new Error('Practice session not found.');
  }

  if (session.userId !== userId) {
    throw new Error('Forbidden: this session belongs to another user.');
  }

  if (session.status !== 'IN_PROGRESS') {
    throw new Error('Practice hints can only be requested during an active practice session.');
  }

  if (session.scenario.isCapstone && !isGuidedMode(session.mode)) {
    throw new Error('Hints are off in the scored final exam. Guided practice keeps hints on.');
  }

  const isGuided = isGuidedMode(session.mode);
  const newHintsUsed = (session.hintsUsed || 0) + 1;

  await prisma.practiceSession.update({
    where: { id: sessionId },
    data: {
      hintsUsed: newHintsUsed,
      // Guided practice is hint-rich by design and unscored, so hints
      // there never mark an attempt as assisted.
      isAssisted: isGuided ? session.isAssisted : true,
    },
  });

  // Dynamic context-aware hint grounded in scenario facts & objectives
  let hint = `Remember your objective: "${session.scenario.learningObjective}". Clarify the buyer's actual pain and verify their decision process before proposing commercials.`;
  const slug = session.scenario.slug || '';
  if (slug.includes('inventory')) {
    hint = `Review the approved scope: custom inventory software is explicitly EXCLUDED. If the prospect insists on an inventory module, diagnose whether their core need can be met with the standard 5-page site, or disqualify the scope professionally.`;
  } else if (slug.includes('approval')) {
    hint = `The prospect mentions decision dependencies. Clarify who needs to sign off (e.g. Chairman/Board) and what specific criteria they need. Remember payment terms remain unconfirmed—do not promise an installment plan.`;
  }

  return {
    success: true,
    hint,
    hintsUsed: newHintsUsed,
    isAssisted: isGuided ? Boolean(session.isAssisted) : true,
  };
}

/**
 * Retrieves the full review data for a practice session attempt.
 */
export async function getPracticeAttemptReview(sessionId: string) {
  const { userId, userRole, organizationId } = await requireAuth();

  const session = await prisma.practiceSession.findUnique({
    where: { id: sessionId },
    include: {
      scenario: true,
      turns: { orderBy: { turnNumber: 'asc' } },
      evaluations: {
        orderBy: { evaluationVersion: 'desc' },
        include: {
          criterionScores: true,
          reviewer: { select: { id: true, name: true, role: true } },
        },
      },
      parentAttempt: {
        include: {
          scenario: true,
          evaluations: { take: 1, orderBy: { evaluationVersion: 'desc' } },
        },
      },
      retries: {
        include: {
          evaluations: { take: 1, orderBy: { evaluationVersion: 'desc' } },
        },
      },
    },
  });

  if (!session) {
    throw new Error('Attempt not found.');
  }

  // Personal privacy check: personal practice is private unless submitted as an assignment
  const isOwner = session.userId === userId;
  const isTrainerOrManager =
    ['ADMIN', 'SUPER_ADMIN', 'OPERATOR', 'MANAGER'].includes(userRole) &&
    session.organizationId === organizationId;

  if (!isOwner && !isTrainerOrManager && !session.assignmentId) {
    throw new Error('Forbidden: you do not have permission to inspect this attempt.');
  }

  return {
    session: {
      id: session.id,
      scenarioId: session.scenarioId,
      scenarioTitle: session.scenario.title,
      scenarioSlug: session.scenario.slug,
      difficulty: session.scenario.difficulty,
      rubricVersion: session.rubricVersion,
      status: session.status,
      mode: session.mode,
      changedCondition: session.changedCondition,
      parentAttemptId: session.parentAttemptId,
      assignmentId: session.assignmentId,
      submittedNotes: session.submittedNotes,
      evidenceHash: session.evidenceHash,
      hintsUsed: session.hintsUsed,
      isAssisted: session.isAssisted,
      createdAt: session.createdAt,
      completedAt: session.completedAt,
    },
    scenario: projectStudentScenario(session.scenario),
    turns: session.turns,
    // A FAILED scoring attempt is never presented as a result; the
    // student sees "score not finished yet" with a retry instead.
    latestEvaluation:
      session.evaluations.find((e: any) => (e.state || 'COMPLETED') === 'COMPLETED') || null,
    scorePending:
      session.status === 'AWAITING_EVALUATION' ||
      (session.status === 'COMPLETED' &&
        !session.evaluations.some((e: any) => (e.state || 'COMPLETED') === 'COMPLETED')),
    evaluationHistory: session.evaluations,
    parentAttempt: session.parentAttempt,
    retries: session.retries,
  };
}

/**
 * Fetches Performance Intelligence data (like-with-like comparable trend + evidence history).
 */
export async function getPerformanceIntelligenceData(options?: {
  scenarioFamily?: string;
  rubricVersion?: string;
  difficulty?: string;
}) {
  const { userId } = await requireAuth();

  const trend = await calculateComparableTrend(userId, options);

  const completedSessions = await prisma.practiceSession.findMany({
    where: {
      userId,
      status: 'COMPLETED',
    },
    include: {
      scenario: {
        select: {
          id: true,
          title: true,
          slug: true,
          difficulty: true,
          scenarioFamily: true,
          workshopNumber: true,
        },
      },
      evaluations: {
        where: { state: 'COMPLETED' },
        orderBy: { evaluationVersion: 'desc' },
        take: 1,
        include: {
          criterionScores: true,
          reviewer: { select: { id: true, name: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: 30,
  });

  return {
    trend,
    attempts: completedSessions.map((s) => ({
      sessionId: s.id,
      scenarioTitle: s.scenario.title,
      scenarioSlug: s.scenario.slug,
      difficulty: s.scenario.difficulty,
      scenarioFamily: s.scenario.scenarioFamily,
      workshopNumber: s.scenario.workshopNumber,
      completedAt: s.completedAt,
      evaluation: s.evaluations[0] || null,
    })),
  };
}

/**
 * Fetches the active Coach Plan for the user.
 */
export async function getCoachPlanData() {
  const { userId } = await requireAuth();

  // Active recommendation
  let activeRec = await prisma.coachRecommendation.findFirst({
    where: { userId, status: 'ACTIVE' },
    include: { suggestedScenario: true },
    orderBy: { createdAt: 'desc' },
  });

  if (!activeRec) {
    const computed = await computeCoachRecommendation(userId);
    if (computed.suggestedScenarioId) {
      activeRec = await prisma.coachRecommendation.create({
        data: {
          userId,
          targetSkill: computed.targetSkill,
          plainReason: computed.plainReason,
          triggeringEvidence: computed.triggeringEvidence as any,
          suggestedScenarioId: computed.suggestedScenarioId,
          status: 'ACTIVE',
        },
        include: { suggestedScenario: true },
      });
    }
  }

  // Pending assignments
  const dueAssignments = await prisma.practiceAssignment.findMany({
    where: {
      assignedToUserId: userId,
      status: 'PENDING',
    },
    include: { scenario: true, assignedByUser: { select: { name: true } } },
    orderBy: { dueDate: 'asc' },
  });

  // Recent unfinished session to resume
  const unfinishedSession = await prisma.practiceSession.findFirst({
    where: { userId, status: 'IN_PROGRESS' },
    include: { scenario: true },
    orderBy: { updatedAt: 'desc' },
  });

  return {
    recommendation: activeRec
      ? {
          id: activeRec.id,
          targetSkill: activeRec.targetSkill,
          plainReason: activeRec.plainReason,
          triggeringEvidence: activeRec.triggeringEvidence,
          suggestedScenario: activeRec.suggestedScenario
            ? projectStudentScenario(activeRec.suggestedScenario)
            : null,
          createdAt: activeRec.createdAt,
        }
      : null,
    dueAssignments: dueAssignments.map((a) => ({
      id: a.id,
      title: a.title,
      dueDate: a.dueDate,
      scenario: projectStudentScenario(a.scenario),
      assignedBy: a.assignedByUser.name || 'Trainer',
    })),
    unfinishedSession: unfinishedSession
      ? {
          id: unfinishedSession.id,
          scenarioTitle: unfinishedSession.scenario.title,
          currentTurnCount: unfinishedSession.currentTurnCount,
          maxTurns: unfinishedSession.scenario.maxTurns,
          updatedAt: unfinishedSession.updatedAt,
        }
      : null,
  };
}

/**
 * Submits a human trainer review or correction on an assessed session.
 */
export async function submitTrainerReview(data: {
  evaluationId: string;
  reviewerDecision: 'APPROVED' | 'CORRECTION_REQUESTED' | 'REASSESSMENT_REQUIRED';
  reviewerNotes: string;
  amendedScores?: Array<{ criterionKey: string; score: 0 | 1 | 2; reasoning?: string }>;
}) {
  const { userId, userRole } = await requireAuth();

  const isTrainer = ['ADMIN', 'SUPER_ADMIN', 'OPERATOR', 'MANAGER'].includes(userRole);
  if (!isTrainer) {
    throw new Error('Forbidden: only authorised trainers and operators can submit official reviews.');
  }

  const evaluation = await prisma.practiceEvaluation.findUnique({
    where: { id: data.evaluationId },
    include: { criterionScores: true },
  });

  if (!evaluation) {
    throw new Error('Evaluation record not found.');
  }

  // Update criterion scores if amended
  if (data.amendedScores && data.amendedScores.length > 0) {
    for (const amended of data.amendedScores) {
      await prisma.practiceCriterionScore.updateMany({
        where: {
          evaluationId: evaluation.id,
          criterionKey: amended.criterionKey,
        },
        data: {
          score: amended.score,
          ...(amended.reasoning ? { reasoning: amended.reasoning } : {}),
        },
      });
    }
  }

  // Recalculate totals
  const updatedScores = await prisma.practiceCriterionScore.findMany({
    where: { evaluationId: evaluation.id },
  });

  const totalScore = updatedScores.reduce((sum, c) => sum + (c.score || 0), 0);
  const percentage = Math.round((totalScore / evaluation.maxPossibleScore) * 100);

  const updatedEval = await prisma.practiceEvaluation.update({
    where: { id: evaluation.id },
    data: {
      reviewerId: userId,
      reviewerDecision: data.reviewerDecision,
      reviewerNotes: data.reviewerNotes,
      reviewedAt: new Date(),
      totalScore,
      percentage,
      passedThreshold: totalScore >= 12 && !evaluation.hasUnresolvedCriticalFlag,
    },
  });

  safeRevalidatePath('/practice/readiness');
  return { success: true, evaluation: updatedEval };
}

/**
 * Issues a verifiable credential following an approved capstone review.
 */
export async function issueCredentialAction(data: {
  userId: string;
  capstoneEvaluationId: string;
  trackTitle: string;
}) {
  const { userId: reviewerUserId, userRole, organizationId } = await requireAuth();

  const isAuthorisedReviewer = ['ADMIN', 'SUPER_ADMIN', 'OPERATOR', 'MANAGER'].includes(userRole);
  if (!isAuthorisedReviewer) {
    throw new Error('Forbidden: client browsers cannot issue authoritative credentials.');
  }

  const credential = await issueVerifiableCredential({
    userId: data.userId,
    organizationId,
    capstoneEvaluationId: data.capstoneEvaluationId,
    reviewerUserId,
    trackTitle: data.trackTitle,
  });

  safeRevalidatePath('/practice/readiness');
  return { success: true, credential };
}

/**
 * Creates an organization-scoped Sales Playbook.
 */
export async function createSalesPlaybookAction(data: {
  title: string;
  offerBrief: string;
  targetIcp?: string;
  pricingTerms?: any;
  commonObjections?: any;
  sourceDocumentName?: string;
}) {
  const { userId, organizationId, userRole } = await requireAuth();
  if (!organizationId) {
    throw new Error('An active organization context is required to create sales playbooks.');
  }

  const isManager = ['OWNER', 'ADMIN', 'MANAGER', 'SUPER_ADMIN'].includes(userRole);
  if (!isManager) {
    throw new Error('Forbidden: only managers can create organization sales playbooks.');
  }

  const playbook = await prisma.salesPlaybook.create({
    data: {
      organizationId,
      createdById: userId,
      title: data.title.trim(),
      offerBrief: data.offerBrief.trim(),
      targetIcp: data.targetIcp?.trim() || null,
      pricingTerms: data.pricingTerms || null,
      commonObjections: data.commonObjections || null,
      sourceDocumentName: data.sourceDocumentName || null,
      status: 'ACTIVE',
    },
  });

  safeRevalidatePath('/practice/playbooks');
  return { success: true, playbook };
}

/**
 * CRM Integration: "Prepare for conversation" tool.
 * Reads a lead (verifying tenant ownership) and creates a private rehearsal session.
 */
export async function prepareForCrmOpportunity(leadId: string) {
  const { userId, organizationId } = await requireAuth();
  if (!organizationId) {
    throw new Error('Organization context required.');
  }

  const lead = await prisma.lead.findUnique({
    where: { id: leadId },
  });

  if (!lead || lead.organizationId !== organizationId) {
    throw new Error('Lead not found or access denied.');
  }

  // Create or retrieve a customized rehearsal scenario based on the lead
  const slug = `rehearsal-lead-${lead.id.substring(0, 8)}`;
  let scenario = await prisma.practiceScenario.findUnique({
    where: { slug },
  });

  if (!scenario) {
    scenario = await prisma.practiceScenario.create({
      data: {
        slug,
        title: `Rehearsal: ${lead.name} (${lead.source || 'Inbound'})`,
        difficulty: 'INTERMEDIATE',
        scenarioFamily: 'CRM_OPPORTUNITY_PREP',
        targetRole: 'CLOSER',
        channel: 'WHATSAPP',
        estimatedMinutes: 8,
        maxTurns: 5,
        studentBrief: `You have an active selling conversation coming up with ${lead.name}. Stated inquiry: "${lead.message || 'Expressed interest in sales support.'}". Prepare by qualifying their timeline, diagnosing bottlenecks, and booking a clear next milestone.`,
        learningObjective: 'Diagnose specific operational fit, handle pricing questions, and establish mutual decision criteria.',
        initialMessage: `Hi, I was looking at your solution after our inquiry about "${lead.message?.substring(0, 40) || 'pricing'}". We are comparing two providers. What specifically makes you different?`,
        approvedOfferFacts: {
          name: 'Closecraft Inbound Acceleration',
          price: lead.estimatedValue ? `₦${lead.estimatedValue.toLocaleString()}` : '₦250,000 / mo',
          currency: lead.currency || 'NGN',
          scope: ['Direct WhatsApp integration', 'Lead qualification routing', 'Closer appointment booking'],
          exclusions: ['No generic guarantees without lead volume'],
          deliveryPrerequisites: ['Verified business WhatsApp number'],
          explicitlyUnknownTerms: ['Competitor feature roadmaps'],
        },
        serverBuyerFacts: {
          realPain: 'Losing high intent leads due to slow response times.',
          actualBudget: 'Approved commercial budget.',
          decisionProcess: 'Needs operational confirmation before signing.',
          hiddenBlockers: ['Skeptical of prolonged setup disruption.'],
        },
        buyerPersona: {
          name: lead.name,
          title: 'Prospective Client',
          company: 'Prospective Business',
          temperament: 'ANALYTICAL',
          communicationStyle: 'Direct, busy, values clarity.',
          boundaryConditions: ['Wants specific answers, not generic pitch slides.'],
        },
        applicableRubricKeys: ['buyer_fit_qualification', 'discovery', 'decision_commercial'],
        rubricVersion: 'DSS-8CRIT-V1',
        isCapstone: false,
        organizationId,
      },
    });
  }

  return startPracticeSession({
    scenarioId: scenario.id,
    mode: 'PRACTICE',
  });
}

/**
 * Submits a completed practice attempt to the DSS cohort trainer for portfolio review.
 */
export async function submitForTrainerReview(sessionId: string) {
  const { userId } = await requireAuth();

  const session = await prisma.practiceSession.findUnique({
    where: { id: sessionId },
  });

  if (!session) {
    throw new Error('Practice session not found.');
  }

  if (session.userId !== userId) {
    throw new Error('Forbidden: cannot submit another student\'s attempt.');
  }

  const updated = await prisma.practiceSession.update({
    where: { id: sessionId },
    data: {
      isPrivate: false,
    },
  });

  safeRevalidatePath(`/dss/roleplay/review/${sessionId}`);
  safeRevalidatePath('/dss/roleplay');
  return { success: true, session: updated };
}

/**
 * Retries scoring for a completed session whose evaluation failed or
 * never landed. The transcript is already frozen; the student never
 * redoes the practice to get a score.
 */
export async function retryEvaluationAction(sessionId: string) {
  const { userId } = await requireAuth();
  const session = await prisma.practiceSession.findUnique({
    where: { id: sessionId },
    select: { id: true, userId: true, status: true, submittedNotes: true },
  });
  if (!session) throw new Error('Session not found.');
  if (session.userId !== userId) throw new Error('Forbidden: this session belongs to another user.');
  if (session.status !== 'COMPLETED' && session.status !== 'AWAITING_EVALUATION') {
    throw new Error('Finish the practice first, then your score can be calculated.');
  }
  return finishAndEvaluateSession({
    sessionId,
    submittedNotes: session.submittedNotes || undefined,
  });
}
