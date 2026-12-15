import React from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, CheckCircle2, Download, MessagesSquare } from 'lucide-react';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import WatchBlock from './WatchBlock';
import CurriculumPanel from './CurriculumPanel';
import LessonText from './LessonText';
// LessonText: immersive lesson renderer (outcome banner, colour
// callouts, script cards, interactive quick check) in student tokens.
import { StudentPage, Card, ProgressBar, btnPrimary, btnQuiet } from '../../student-ui';
import { studentProgressIds, GUIDED_MODE } from '@/lib/dss/teach-first';
import { SPRINT_COURSE_SLUG } from '@/lib/dss/sprint-content';
import { STARTER_COURSE_SLUG } from '@/lib/dss/starter-content';
import { canAccessCourse } from '@/lib/dss/course-access';
import { FLAGSHIP_COURSE_SLUG, flagshipWeekWorkshops } from '@/lib/dss/flagship-content';
import { scoreSentence } from '@/lib/dss/student-copy';

/**
 * Lesson page (11 Dec 2026 rebuild): the lesson is the point — content
 * first and immediately visible on a phone, curriculum collapsed
 * behind a plain toggle, practice chat only after its teaching
 * lessons (teach → guided practice → scored attempt).
 */
export default async function ModulePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lesson?: string }>;
}) {
  const { id } = await params;
  const { lesson: requestedLessonId } = await searchParams;
  const session = await auth();
  if (!session?.user?.id) redirect('/login');
  const userId = session.user.id;

  const moduleData = await db.module.findUnique({
    where: { id },
    include: {
      lessons: { orderBy: { orderIndex: 'asc' } },
      course: { select: { id: true, slug: true, title: true, organizationId: true } },
    },
  });

  if (!moduleData) {
    return (
      <StudentPage>
        <Card>
          <h1 className="text-2xl font-bold text-student-navy">We could not find that workshop</h1>
          <p className="mt-2 text-student-body">Go back to your home page — your next lesson is waiting there.</p>
          <Link href="/dss/dashboard" className={`${btnPrimary} mt-5`}>Go to my home page</Link>
        </Card>
      </StudentPage>
    );
  }

  // Access follows enrolment (admins keep oversight access): a
  // Starter-only student cannot open Sprint/Flagship lessons, and an
  // unenrolled account cannot open any.
  const allowed = moduleData.courseId
    ? await canAccessCourse(db as any, {
        userId,
        courseId: moduleData.courseId,
        organizationId: moduleData.course?.organizationId || moduleData.organizationId,
      })
    : false;
  if (!allowed) {
    return (
      <StudentPage>
        <Card>
          <h1 className="text-2xl font-bold text-student-navy">These lessons are not on your account</h1>
          <p className="mt-2 text-student-body">
            Lessons open with enrolment in that programme. Your own lessons are on your
            student home — or, if you have already paid for this course, contact admissions
            and we will switch it on.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/dss/dashboard" className={btnPrimary}>Go to my home page</Link>
            <Link href="/dss" className={btnQuiet}>See programmes</Link>
          </div>
        </Card>
      </StudentPage>
    );
  }
  const isStarter = moduleData.course?.slug === STARTER_COURSE_SLUG;

  const progressIds = await studentProgressIds(db, userId);
  const lessonProgress = await db.lessonProgress.findMany({
    where: { studentId: { in: progressIds }, lesson: { moduleId: moduleData.id } },
  });
  const completedLessonIds = new Set(
    lessonProgress.filter((p) => p.status === 'COMPLETED').map((p) => p.lessonId),
  );
  const totalLessons = moduleData.lessons.length;
  const completedCount = moduleData.lessons.filter((l) => completedLessonIds.has(l.id)).length;
  const moduleComplete = totalLessons > 0 && completedCount >= totalLessons;

  let activeLessonIndex = requestedLessonId
    ? moduleData.lessons.findIndex((l) => l.id === requestedLessonId)
    : moduleData.lessons.findIndex((l) => !completedLessonIds.has(l.id));
  if (activeLessonIndex === -1) activeLessonIndex = Math.max(0, totalLessons - 1);
  const activeLesson = moduleData.lessons[activeLessonIndex];
  const nextLesson = moduleData.lessons[activeLessonIndex + 1] || null;
  const activeDone = activeLesson ? completedLessonIds.has(activeLesson.id) : false;

  // Practice chat mapping: Sprint module N teaches workshop N's drill.
  // Flagship weeks map to workshop drills BY SKILL (adopted 11 Dec
  // 2026): the week's first mapped workshop is its practice chat, and
  // teach-first gating checks the Flagship lessons for that skill.
  const isSprint = moduleData.course?.slug === SPRINT_COURSE_SLUG;
  const isFlagship = moduleData.course?.slug === FLAGSHIP_COURSE_SLUG;
  const flagshipWeek = isFlagship ? moduleData.orderIndex + 1 : null;
  const workshopNum = isSprint
    ? moduleData.orderIndex + 1
    : flagshipWeek
      ? (flagshipWeekWorkshops(flagshipWeek)[0] ?? null)
      : null;
  const matchingScenario = workshopNum
    ? await (db as any).practiceScenario.findFirst({
        where: { workshopNumber: workshopNum, isPublished: true },
        orderBy: { isCapstone: 'asc' },
        select: { id: true, title: true, isCapstone: true },
      })
    : null;
  const priorAttempts = matchingScenario
    ? await (db as any).practiceSession.findMany({
        where: { userId, scenarioId: matchingScenario.id },
        include: { evaluations: { orderBy: { evaluationVersion: 'desc' } } },
        orderBy: { createdAt: 'desc' },
      })
    : [];
  const guidedDone = priorAttempts.some(
    (a: any) => a.mode === GUIDED_MODE && ['COMPLETED', 'AWAITING_EVALUATION'].includes(a.status),
  );
  const latestScoredEval = priorAttempts
    .filter((a: any) => a.mode !== GUIDED_MODE)
    .flatMap((a: any) => a.evaluations || [])
    .find((e: any) => (e.state || 'COMPLETED') === 'COMPLETED');

  async function completeLesson(formData: FormData) {
    'use server';
    const authSession = await auth();
    if (!authSession?.user?.id) return;
    const lessonId = formData.get('lessonId') as string;
    const moduleId = formData.get('moduleId') as string;

    // Server-side enrolment gate: progress can only be recorded for a
    // course the student is enrolled in (or an admin oversees).
    const gateModule = await db.module.findUnique({
      where: { id: moduleId },
      select: { courseId: true, organizationId: true },
    });
    if (!gateModule?.courseId) return;
    const mayComplete = await canAccessCourse(db as any, {
      userId: authSession.user.id,
      courseId: gateModule.courseId,
      organizationId: gateModule.organizationId,
    });
    if (!mayComplete) return;

    // LessonProgress.studentId is StudentProfile.id (FK) — writing the
    // auth user id here was why progress never stuck.
    let profile = await db.studentProfile.findFirst({ where: { userId: authSession.user.id } });
    if (!profile) {
      const mod = await db.module.findUnique({ where: { id: moduleId }, select: { organizationId: true } });
      if (!mod) return;
      profile = await db.studentProfile.create({
        data: { userId: authSession.user.id, organizationId: mod.organizationId, track: 'CLOSER' },
      });
    }

    await db.lessonProgress.upsert({
      where: { studentId_lessonId: { studentId: profile.id, lessonId } },
      update: { status: 'COMPLETED', completedAt: new Date() },
      create: { studentId: profile.id, lessonId, status: 'COMPLETED', completedAt: new Date() },
    });

    const lessonCount = await db.lesson.count({ where: { moduleId } });
    const compCount = await db.lessonProgress.count({
      where: { studentId: profile.id, lesson: { moduleId }, status: 'COMPLETED' },
    });
    if (lessonCount > 0 && compCount >= lessonCount) {
      await db.moduleProgress.upsert({
        where: { studentId_moduleId: { studentId: profile.id, moduleId } },
        update: { status: 'COMPLETED', completedAt: new Date() },
        create: { studentId: profile.id, moduleId, status: 'COMPLETED', completedAt: new Date() },
      });
    }
    // Funnel COMPLETE: every lesson in the course done (once —
    // dedup by checking the audit log first).
    try {
      const mod = await db.module.findUnique({ where: { id: moduleId }, select: { courseId: true, organizationId: true } });
      if (mod?.courseId) {
        const total = await db.lesson.count({ where: { module: { courseId: mod.courseId } } });
        const done = await db.lessonProgress.count({
          where: { studentId: profile.id, status: 'COMPLETED', lesson: { module: { courseId: mod.courseId } } },
        });
        if (total > 0 && done >= total) {
          const { recordFunnelEvent } = await import('@/lib/dss/cohort-service');
          const already = await db.auditLog.findFirst({
            where: { action: 'DSS_FUNNEL_COMPLETE', resourceId: `${profile.id}:${mod.courseId}` },
          }).catch(() => null);
          if (!already) {
            await recordFunnelEvent(db as any, {
              organizationId: mod.organizationId, event: 'DSS_FUNNEL_COMPLETE',
              resourceId: `${profile.id}:${mod.courseId}`, metadata: { lessons: total },
            });
          }
        }
      }
    } catch { /* analytics never breaks learning */ }
    // Certificate auto-issue: last lesson after capstone already passed.
    try {
      const { autoIssueCertificateForCompletedCourse } = await import('@/lib/practice/credentials');
      await autoIssueCertificateForCompletedCourse(authSession.user.id);
    } catch { /* certificate never breaks learning */ }
    revalidatePath(`/dss/module/${moduleId}`);
    revalidatePath('/dss/dashboard');
  }

  return (
    <StudentPage>
      <div className="space-y-5">
        <div>
          <Link href="/dss/dashboard" className="inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap font-bold text-student-blue hover:underline">
            <ArrowLeft size={18} /> Back to my home page
          </Link>
          <p className="mt-1 text-sm font-semibold text-student-muted">
            {moduleData.course?.title || 'Digital Sales School'}
            {workshopNum ? ` · Workshop ${workshopNum}` : ''}
          </p>
          <h1 className="mt-1 text-2xl font-bold leading-tight text-student-navy sm:text-3xl">
            {moduleData.title}
          </h1>
          <div className="mt-4">
            <ProgressBar done={completedCount} total={totalLessons} label="Lessons done in this workshop" />
          </div>
        </div>

        <CurriculumPanel
          moduleId={moduleData.id}
          done={completedCount}
          total={totalLessons}
          lessons={moduleData.lessons.map((lesson, index) => {
            const done = completedLessonIds.has(lesson.id);
            const locked = index > 0 && !completedLessonIds.has(moduleData.lessons[index - 1].id) && !done;
            return {
              id: lesson.id,
              title: lesson.title,
              state: done && index !== activeLessonIndex
                ? 'done'
                : index === activeLessonIndex
                  ? 'current'
                  : locked
                    ? 'locked'
                    : 'ready',
              lockReason: locked
                ? `Finish “${moduleData.lessons[index - 1].title}” first`
                : undefined,
            } as const;
          })}
        />

        {activeLesson ? (
          <Card>
            <p className="text-sm font-bold uppercase tracking-wide text-student-blue">
              Lesson {activeLessonIndex + 1} of {totalLessons}
              {activeDone ? ' · Done' : ''}
            </p>
            <h2 className="mt-2 text-2xl font-bold leading-tight text-student-navy">
              {activeLesson.title}
            </h2>
            <p className="mt-2 text-student-body">
              Read or watch this lesson, do the practice task inside it, then tap “Mark
              complete” at the end of the class. {nextLesson
                ? `Next after this: “${nextLesson.title}”.`
                : 'This is the last lesson in this workshop.'}
            </p>

            <div className="mt-6 space-y-6">
              {workshopNum && <WatchBlock workshopNumber={workshopNum} />}
              {activeLesson.transcript ? (
                <LessonText
                  text={activeLesson.transcript}
                  workshopNumber={isSprint ? (workshopNum ?? undefined) : flagshipWeek ?? undefined}
                  bannerLabel={flagshipWeek ? `Flagship Week ${flagshipWeek} of 8` : undefined}
                />
              ) : (
                <div className="rounded-xl bg-student-warn-soft p-4 text-student-warn">
                  <p className="font-semibold">This lesson’s reading material is not loaded yet.</p>
                  <p className="mt-1 text-sm">
                    That is our gap, not yours. Use the videos above if there are any, and tell us
                    via “Ask for help” so we load it. You can still mark the lesson done when
                    your teacher has covered it with you.
                  </p>
                </div>
              )}
              {(isSprint || isFlagship || activeLesson.contentUrl) && (
                <div>
                  <h3 className="font-bold text-student-navy">Guides for this lesson</h3>
                  <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                    {isSprint && (
                      <>
                      <a href="/dss-sprint-study-guide.md" download className={`${btnQuiet} w-full sm:w-auto`}>
                        <Download size={18} className="shrink-0" />
                        Download the Sprint Study Guide (all 28 lessons)
                      </a>
                      <a href="/dss-sprint-study-guide.html" target="_blank" rel="noreferrer" className={`${btnQuiet} w-full sm:w-auto`}>
                        <Download size={18} className="shrink-0" />
                        Read the colourful Study Guide online
                      </a>
                      </>
                    )}
                    {isFlagship && (
                      <>
                      <a href="/dss-flagship-study-guide.md" download className={`${btnQuiet} w-full sm:w-auto`}>
                        <Download size={18} className="shrink-0" />
                        Download the Flagship Study Guide (all 32 lessons)
                      </a>
                      <a href="/dss-flagship-study-guide.html" target="_blank" rel="noreferrer" className={`${btnQuiet} w-full sm:w-auto`}>
                        <Download size={18} className="shrink-0" />
                        Read the colourful Study Guide online
                      </a>
                      </>
                    )}
                    {activeLesson.contentUrl && (
                      <a
                        href={activeLesson.contentUrl}
                        target="_blank"
                        rel="noreferrer"
                        className={`${btnQuiet} w-full sm:w-auto`}
                      >
                        <Download size={18} className="shrink-0" /> Download this lesson’s guide
                      </a>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-8 border-t border-student-line pt-5">
              {activeDone ? (
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex min-h-[52px] items-center gap-2 rounded-xl bg-student-success-soft px-4 py-2 font-bold text-student-success">
                    <CheckCircle2 size={20} /> Lesson complete
                  </span>
                  {nextLesson && (
                    <Link href={`/dss/module/${moduleData.id}?lesson=${nextLesson.id}`} className={btnPrimary}>
                      Next lesson <ArrowRight size={18} />
                    </Link>
                  )}
                </div>
              ) : (
                <form action={completeLesson}>
                  <input type="hidden" name="lessonId" value={activeLesson.id} />
                  <input type="hidden" name="moduleId" value={moduleData.id} />
                  <button type="submit" className={`${btnPrimary} w-full sm:w-auto`}>
                    <CheckCircle2 size={20} />{' '}
                    {nextLesson
                      ? `Mark complete — Lesson ${activeLessonIndex + 2} unlocks`
                      : matchingScenario
                        ? 'Mark complete — workshop finished, practice chat unlocks'
                        : 'Mark complete — workshop finished'}
                  </button>
                  <p className="mt-2 text-sm text-student-muted">
                    Only tap this when you have read or watched the lesson and done its practice
                    task. {nextLesson
                      ? `Next: “${nextLesson.title}”.`
                      : 'After this, your next step is the practice chat below.'}
                  </p>
                </form>
              )}
            </div>
          </Card>
        ) : (
          <Card>
            <h2 className="text-xl font-bold text-student-navy">No lessons in this workshop yet</h2>
            <p className="mt-2 text-student-body">
              Nothing to do here yet. Go back to your home page for your next step.
            </p>
            <Link href="/dss/dashboard" className={`${btnPrimary} mt-4`}>Go to my home page</Link>
          </Card>
        )}

        {isStarter && (
          <Card className="border-student-blue/40">
            <h2 className="flex items-center gap-2 text-xl font-bold text-student-navy">
              <MessagesSquare size={22} className="text-student-blue" />
              Your AI practice chats
            </h2>
            {moduleData.lessons
              .filter((l) => l.orderIndex < 5)
              .every((l) => completedLessonIds.has(l.id)) ? (
              <>
                <p className="mt-2 text-student-body">
                  Lessons 1–5 are done, so your three beginner practice chats are open:
                  The warm lead, “Send me details”, and The quiet lead. Guided practice
                  with feedback — no pass mark, and re-running a chat is encouraged.
                  Finish any two and open the feedback on each to complete Lesson 6.
                </p>
                <Link href="/dss/roleplay" className={`${btnPrimary} mt-4 w-full sm:w-auto`}>
                  Open practice chats <ArrowRight size={18} />
                </Link>
              </>
            ) : (
              <p className="mt-2 text-student-body">
                Your three beginner practice chats unlock after Lessons 1–5 — you practise
                what you have been taught. Finish those lessons first, then Lesson 6 sends
                you into practice.
              </p>
            )}
          </Card>
        )}

        {matchingScenario && (
          <Card className={moduleComplete ? 'border-student-blue/40' : ''}>
            <h2 className="flex items-center gap-2 text-xl font-bold text-student-navy">
              <MessagesSquare size={22} className="text-student-blue" />
              Practise what you just learned
            </h2>
            {moduleComplete ? (
              <>
                <p className="mt-2 text-student-body">
                  You finished this workshop’s lessons, so its practice chat is open: “
                  {matchingScenario.title}”.{' '}
                  {guidedDone
                    ? 'You already did guided practice, so you can take the scored attempt — or rehearse again first.'
                    : 'Start with guided practice: same chat, hints on, a worked example first, and it does not count toward your certificate. The scored attempt unlocks after that.'}
                  {latestScoredEval
                    ? ` Your latest scored attempt: ${scoreSentence(latestScoredEval.totalScore, latestScoredEval.maxPossibleScore)}.`
                    : ''}
                </p>
                <Link
                  href={`/dss/roleplay/briefing/${matchingScenario.id}?lessonId=${activeLesson?.id || ''}&moduleId=${moduleData.id}`}
                  className={`${btnPrimary} mt-4 w-full sm:w-auto`}
                >
                  {guidedDone ? 'Open practice chat' : 'Start guided practice'} <ArrowRight size={18} />
                </Link>
              </>
            ) : (
              <p className="mt-2 text-student-body">
                The practice chat for this workshop (“{matchingScenario.title}”) unlocks when you
                finish all {totalLessons} lessons here ({completedCount} done). First learn it,
                then practise it — nobody should be tested on what they were not taught.
              </p>
            )}
          </Card>
        )}
      </div>
    </StudentPage>
  );
}
