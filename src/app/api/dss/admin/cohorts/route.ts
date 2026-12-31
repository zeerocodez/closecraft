import { NextResponse } from 'next/server';
import { logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import { requireDssAdmin, hasSession } from '@/lib/dss/admin-guard';
import {
  clampCohortCap, outcomesFunnel, sponsoredAvailability, feedbackSlaState, atRiskReasons,
} from '@/lib/dss/cohort-system';
import { placeEnrollment, giveCoachFeedback } from '@/lib/dss/cohort-service';
import { sendFeedbackReadyEmail } from '@/lib/dss/emails';
import { parseLagosDateTime } from '@/lib/dss/lagos-time';

const plain = (msg: string, status = 400) => NextResponse.json({ error: msg }, { status });

async function guard() {
  const admin = await requireDssAdmin();
  if (!admin) return { error: plain((await hasSession()) ? 'Admin access needed.' : 'Please sign in.', (await hasSession()) ? 403 : 401) };
  return { admin };
}

export async function GET() {
  const g = await guard();
  if (g.error) return g.error;
  const orgId = (g.admin as any).organizationId;
  const d = db as any;
  try {
    const cohorts = await d.cohort.findMany({
      where: { organizationId: orgId }, orderBy: { startDate: 'asc' },
      include: { enrollments: { include: { student: { include: { user: { select: { id: true, name: true, email: true } } } }, course: { select: { slug: true, title: true } } } } },
    }).catch(() => []);
    const pods = await d.dssPod.findMany({ where: { organizationId: orgId }, orderBy: { createdAt: 'asc' } }).catch(() => []);
    const readiness = await d.dssReadinessCheck.findMany({
      where: { organizationId: orgId }, orderBy: { createdAt: 'desc' }, take: 100,
    }).catch(() => []);

    // Funnel + at-risk from real records.
    const enrollments = cohorts.flatMap((c: any) => c.enrollments || []);
    const studentIds = enrollments.map((e: any) => e.studentId);
    const userIds = enrollments.map((e: any) => e.student?.userId).filter(Boolean);
    const [progress, credentials, placements, sessions, feedbacks] = await Promise.all([
      d.lessonProgress.findMany({ where: { studentId: { in: studentIds } } }).catch(() => []),
      d.verifiableCredential.findMany({ where: { userId: { in: userIds }, status: 'ACTIVE' } }).catch(() => []),
      d.placement.findMany({ where: { studentId: { in: studentIds }, status: { in: ['ACTIVE', 'COMPLETED'] } } }).catch(() => []),
      d.practiceSession.findMany({
        where: { organizationId: orgId, status: 'COMPLETED' },
        include: { evaluations: { orderBy: { evaluationVersion: 'desc' }, take: 1 }, scenario: { select: { title: true } } },
        orderBy: { completedAt: 'desc' }, take: 100,
      }).catch(() => []),
      d.dssCoachFeedback.findMany({ where: { organizationId: orgId } }).catch(() => []),
    ]);
    const totalLessonsByCourse = new Map<string, number>();
    for (const e of enrollments) {
      if (e.courseId && !totalLessonsByCourse.has(e.courseId)) {
        const modules = await d.module.findMany({ where: { courseId: e.courseId }, include: { lessons: { select: { id: true } } } }).catch(() => []);
        totalLessonsByCourse.set(e.courseId, modules.reduce((n: number, m: any) => n + m.lessons.length, 0));
      }
    }
    const funnelStudents = enrollments.filter((e: any) => e.status !== 'WAITLISTED').map((e: any) => {
      const done = progress.filter((p: any) => p.studentId === e.studentId && p.status === 'COMPLETED').length;
      const total = totalLessonsByCourse.get(e.courseId) || 0;
      return {
        enrolled: true,
        week1Started: done > 0,
        completionPercent: total > 0 ? Math.round((done / total) * 100) : 0,
        certified: credentials.some((c: any) => c.userId === e.student?.userId),
        placed: placements.some((p: any) => p.studentId === e.studentId),
        _e: e, _done: done,
      };
    });
    const applied = await d.lead.count({ where: { organizationId: orgId, source: { contains: 'DSS' } } }).catch(() => 0);
    const funnel = outcomesFunnel(funnelStudents, applied, enrollments.length);

    const feedbackBySession = new Map<string, any>(feedbacks.map((f: any) => [f.sessionId, f]));
    const slaQueue = sessions.map((s: any) => {
      const fb = feedbackBySession.get(s.id);
      const sla = feedbackSlaState(new Date(s.completedAt || s.updatedAt), fb ? new Date(fb.createdAt) : null);
      return {
        sessionId: s.id, title: s.scenario?.title || 'Practice chat', userId: s.userId,
        submittedAt: s.completedAt || s.updatedAt, score: s.evaluations?.[0]?.percentage ?? null,
        sla: sla.state, dueAt: sla.dueAt, hasFeedback: Boolean(fb),
      };
    }).filter((x: any) => !x.hasFeedback);

    // One entry per student (11 Dec 2026: Emmanuel appeared twice —
    // both-routes enrolments produced one row per enrolment).
    const atRiskByStudent = new Map<string, { name: string; reasons: string[] }>();
    for (const s of funnelStudents) {
      const last = progress.filter((p: any) => p.studentId === s._e.studentId && p.completedAt)
        .sort((a: any, b: any) => +new Date(b.completedAt) - +new Date(a.completedAt))[0];
      const reasons = atRiskReasons({
        lastActiveAt: last ? new Date(last.completedAt) : null,
        completionPercent: s.completionPercent, expectedPercent: 50, recentAveragePercent: null,
      });
      if (reasons.length === 0) continue;
      const key = s._e.studentId || s._e.student?.user?.email || s._e.id;
      const existing = atRiskByStudent.get(key);
      if (existing) {
        existing.reasons = [...new Set([...existing.reasons, ...reasons])];
      } else {
        atRiskByStudent.set(key, {
          name: s._e.student?.user?.name || s._e.student?.user?.email || 'Student',
          reasons,
        });
      }
    }
    const atRisk = [...atRiskByStudent.values()];

    const liveSessions = await d.dssLiveSession.findMany({
      where: { organizationId: orgId }, orderBy: { startsAt: 'asc' }, take: 30,
    }).catch(() => []);
    const liveQuestions = await d.dssLiveQuestion.findMany({
      where: { sessionId: { in: liveSessions.map((x: any) => x.id) } }, orderBy: { createdAt: 'asc' },
    }).catch(() => []);
    const liveAttendance = await d.dssLiveAttendance.findMany({
      where: { sessionId: { in: liveSessions.map((x: any) => x.id) } },
    }).catch(() => []);

    const sponsoredAllocated = enrollments.filter((e: any) => (e.funding || 'SELF') !== 'SELF').length;
    const sponsoredTotal = cohorts.reduce((n: number, c: any) => n + (c.sponsoredSeats || 0), 0);

    return NextResponse.json({
      cohorts: cohorts.map((c: any) => ({
        id: c.id, name: c.name, programme: c.programme, cap: c.cap ?? 45, status: c.status || 'OPEN',
        startDate: c.startDate, endDate: c.endDate, applicationDeadline: c.applicationDeadline,
        sponsoredSeats: c.sponsoredSeats || 0,
        active: (c.enrollments || []).filter((e: any) => e.status === 'ACTIVE').length,
        waitlisted: (c.enrollments || []).filter((e: any) => e.status === 'WAITLISTED').length,
        enrollments: (c.enrollments || []).map((e: any) => ({
          id: e.id, status: e.status, podId: e.podId || null, funding: e.funding || 'SELF',
          name: e.student?.user?.name || e.student?.user?.email || 'Student',
          email: e.student?.user?.email, course: e.course?.title || '',
        })),
      })),
      pods, readiness, funnel, slaQueue, atRisk,
      liveSessions: liveSessions.map((x: any) => ({
        ...x,
        questions: liveQuestions.filter((q: any) => q.sessionId === x.id),
        attendanceCount: liveAttendance.filter((a: any) => a.sessionId === x.id).length,
      })),
      sponsored: sponsoredAvailability(sponsoredTotal, sponsoredAllocated),
      exceptions: {
        slaOverdue: slaQueue.filter((x: any) => x.sla === 'OVERDUE').length,
        atRisk: atRisk.length,
        podsWithoutCoach: pods.filter((p: any) => !p.coachName && !p.coachUserId).length,
        waitlisted: enrollments.filter((e: any) => e.status === 'WAITLISTED').length,
      },
    });
  } catch (err) {
    logApiError('[DSS cohorts GET]', err);
    return plain('Could not load cohorts. If this is the first run, apply the cohort migration SQL, then refresh.', 500);
  }
}

export async function POST(req: Request) {
  const g = await guard();
  if (g.error) return g.error;
  const orgId = (g.admin as any).organizationId;
  const userId = (g.admin as any).userId;
  const d = db as any;
  let body: any;
  try { body = await req.json(); } catch { return plain('Please send the form again.'); }
  try {
    switch (body.action) {
      case 'create-cohort': {
        if (!body.name || !body.startDate) return plain('Give the cohort a name and a start date.');
        const cohort = await d.cohort.create({
          data: {
            name: String(body.name).slice(0, 120), organizationId: orgId,
            programme: body.programme || 'SPRINT',
            startDate: new Date(body.startDate),
            endDate: body.endDate ? new Date(body.endDate) : null,
            applicationDeadline: body.applicationDeadline ? new Date(body.applicationDeadline) : null,
            cap: clampCohortCap(Number(body.cap ?? 45)),
            sponsoredSeats: Math.max(0, Math.floor(Number(body.sponsoredSeats || 0))),
            status: 'OPEN',
          },
        });
        return NextResponse.json({ ok: true, cohortId: cohort.id, message: 'Cohort created. Students who pay are placed automatically; you handle exceptions only.' });
      }
      case 'create-pod': {
        if (!body.cohortId || !body.name) return plain('Choose a cohort and name the pod.');
        const pod = await d.dssPod.create({
          data: { name: String(body.name).slice(0, 60), cohortId: body.cohortId, organizationId: orgId, coachName: body.coachName || null },
        });
        return NextResponse.json({ ok: true, podId: pod.id });
      }
      case 'assign-coach': {
        if (!body.podId || !body.coachName) return plain('Choose a pod and enter the coach name.');
        await d.dssPod.update({ where: { id: body.podId }, data: { coachName: String(body.coachName).slice(0, 80) } });
        return NextResponse.json({ ok: true, message: 'Coach assigned. Their feedback promise: within 24 hours.' });
      }
      case 'place-enrollment': {
        if (!body.enrollmentId) return plain('Choose a student.');
        const result = await placeEnrollment(d, { enrollmentId: body.enrollmentId, organizationId: orgId, programme: body.programme });
        return NextResponse.json({ ok: true, ...result });
      }
      case 'set-funding': {
        if (!body.enrollmentId || !['SELF', 'SPONSORED_FULL', 'SPONSORED_PARTIAL'].includes(body.funding)) {
          return plain('Choose a student and a funding type.');
        }
        await d.enrollment.update({ where: { id: body.enrollmentId }, data: { funding: body.funding } });
        return NextResponse.json({ ok: true, message: 'Funding recorded. Sponsored seats are counted honestly in the funnel.' });
      }
      case 'coach-feedback': {
        if (!body.sessionId || !(body.notes || '').trim()) return plain('Write the feedback first — one clear strength, one thing to improve.');
        const feedback = await giveCoachFeedback(d, {
          organizationId: orgId, sessionId: body.sessionId, coachUserId: userId,
          coachName: body.coachName || 'Head coach', notes: String(body.notes).slice(0, 4000),
        });
        const student = await d.user.findUnique({ where: { id: feedback.studentUserId } }).catch(() => null);
        if (student?.email) {
          await sendFeedbackReadyEmail({ email: student.email, name: student.name, sessionId: body.sessionId });
        }
        return NextResponse.json({ ok: true, message: 'Feedback saved. The student can see it on their score page.' });
      }
      case 'create-live-session': {
        if (!body.title || !body.startsAt) return plain('Give the live class a title and date/time (Africa/Lagos).');
        // The form sends naive Lagos wall time; parse it as Lagos, not as
        // server (UTC) time — that was the 8pm-shows-as-9pm bug.
        const startsAt = parseLagosDateTime(body.startsAt);
        if (!startsAt) return plain('That date/time did not read correctly. Pick the Lagos date and time again.');
        if (body.joinUrl && !/^https:\/\/(meet\.google\.com|([a-z0-9-]+\.)?zoom\.(us|com))\//i.test(body.joinUrl)) {
          return plain('Join link must be a Google Meet or Zoom link.');
        }
        const live = await d.dssLiveSession.create({
          data: {
            organizationId: orgId, cohortId: body.cohortId || null,
            title: String(body.title).slice(0, 140), startsAt,
            joinUrl: body.joinUrl || null, hostName: body.hostName || 'Emmanuel (head coach)',
          },
        });
        return NextResponse.json({ ok: true, sessionId: live.id, message: 'Weekend live class scheduled. Students see it on their dashboard with the join button.' });
      }
      case 'set-replay': {
        if (!body.sessionId || !body.replayUrl) return plain('Choose the class and paste the replay link.');
        await d.dssLiveSession.update({ where: { id: body.sessionId }, data: { replayUrl: String(body.replayUrl).slice(0, 500) } });
        return NextResponse.json({ ok: true, message: 'Replay posted for students who missed class.' });
      }
      case 'answer-question': {
        if (!body.questionId) return plain('Choose a question.');
        await d.dssLiveQuestion.update({ where: { id: body.questionId }, data: { answered: true } });
        return NextResponse.json({ ok: true });
      }
      default:
        return plain('Unknown action.');
    }
  } catch (err) {
    logApiError('[DSS cohorts POST]', err);
    return plain('That did not save. If this is the first run, apply the cohort migration SQL, then try again.', 500);
  }
}
