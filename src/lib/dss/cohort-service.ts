/**
 * DSS cohort service (11 Dec 2026) — digital-product mechanics:
 * self-serve enrolment into cohort/pod on payment, automatic
 * cap/waitlist, funnel events in AuditLog, admin handles exceptions
 * only. All new-model access via `any` until Prisma client regen
 * (Vercel regenerates at build; migration SQL ships with this build).
 */
import { cohortSeatDecision, podHasRoom, podsNeeded, feedbackDueAt } from './cohort-system';

export const DSS_FUNNEL_EVENTS = [
  'DSS_FUNNEL_VIEW', 'DSS_FUNNEL_APPLY', 'DSS_FUNNEL_PAY', 'DSS_FUNNEL_START',
  'DSS_FUNNEL_COMPLETE', 'DSS_FUNNEL_CERTIFY', 'DSS_FUNNEL_PLACE',
] as const;

export async function recordFunnelEvent(db: any, input: {
  organizationId: string; event: string; resourceId: string; metadata?: Record<string, any>;
}) {
  try {
    await db.auditLog.create({
      data: {
        organizationId: input.organizationId, actorType: 'SYSTEM', action: input.event,
        resourceType: 'DssFunnel', resourceId: input.resourceId,
        metadata: JSON.stringify(input.metadata || {}),
      },
    });
  } catch { /* analytics never breaks the product */ }
}

/**
 * Place an enrolment into the open cohort for its programme and a pod
 * with room (creating pods up to the cohort cap). Automatic on payment;
 * admin can re-place manually. Returns placement or waitlist state.
 */
export async function placeEnrollment(db: any, input: {
  enrollmentId: string; organizationId: string; programme?: string | null;
}): Promise<{ placed: boolean; status: string; cohortId?: string; podId?: string; message: string }> {
  const enrollment = await db.enrollment.findUnique({ where: { id: input.enrollmentId } });
  if (!enrollment) return { placed: false, status: 'NOT_FOUND', message: 'Enrolment not found.' };

  const cohorts = await db.cohort.findMany({
    where: { organizationId: input.organizationId, status: { in: ['OPEN', 'RUNNING'] } },
    orderBy: { startDate: 'asc' },
  }).catch(() => []);
  const cohort = cohorts.find((c: any) => !input.programme || !c.programme || c.programme === input.programme)
    || cohorts[0] || null;
  if (!cohort) {
    return { placed: false, status: enrollment.status, message: 'No open cohort yet — admissions will place you and confirm by email.' };
  }

  const activeCount = await db.enrollment.count({
    where: { cohortId: cohort.id, status: 'ACTIVE', id: { not: enrollment.id } },
  });
  const decision = cohortSeatDecision(activeCount, cohort.cap ?? 45);

  let podId: string | null = enrollment.podId || null;
  if (decision.status === 'ACTIVE' && !podId) {
    const pods = await db.dssPod.findMany({ where: { cohortId: cohort.id }, orderBy: { createdAt: 'asc' } }).catch(() => []);
    for (const pod of pods) {
      const size = await db.enrollment.count({ where: { podId: pod.id, status: 'ACTIVE' } });
      if (podHasRoom(size)) { podId = pod.id; break; }
    }
    if (!podId && pods.length < podsNeeded(cohort.cap ?? 45)) {
      const letter = String.fromCharCode(65 + pods.length);
      const pod = await db.dssPod.create({
        data: { name: `Pod ${letter}`, organizationId: input.organizationId, cohortId: cohort.id },
      }).catch(() => null);
      podId = pod?.id || null;
    }
  }

  await db.enrollment.update({
    where: { id: enrollment.id },
    data: { cohortId: cohort.id, status: decision.status, podId },
  }).catch(async () => {
    // Pre-migration database: podId column may not exist yet.
    await db.enrollment.update({ where: { id: enrollment.id }, data: { cohortId: cohort.id, status: decision.status } });
  });

  await recordFunnelEvent(db, {
    organizationId: input.organizationId,
    event: decision.status === 'ACTIVE' ? 'DSS_FUNNEL_START' : 'DSS_FUNNEL_APPLY',
    resourceId: enrollment.id,
    metadata: { cohortId: cohort.id, podId, status: decision.status },
  });

  return { placed: decision.status === 'ACTIVE', status: decision.status, cohortId: cohort.id, podId: podId || undefined, message: decision.message };
}

export async function giveCoachFeedback(db: any, input: {
  organizationId: string; sessionId: string; coachUserId?: string; coachName?: string; notes: string;
}) {
  const session = await db.practiceSession.findUnique({ where: { id: input.sessionId } });
  if (!session) throw new Error('Practice chat not found.');
  const submittedAt = session.completedAt || session.updatedAt || session.createdAt;
  const feedback = await db.dssCoachFeedback.upsert({
    where: { sessionId: input.sessionId },
    create: {
      organizationId: input.organizationId, sessionId: input.sessionId,
      studentUserId: session.userId, coachUserId: input.coachUserId || null,
      coachName: input.coachName || null, notes: input.notes,
      submittedAt, dueAt: feedbackDueAt(new Date(submittedAt)),
    },
    update: { notes: input.notes, coachUserId: input.coachUserId || null, coachName: input.coachName || null },
  });
  return feedback;
}
