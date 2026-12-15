import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, CheckCircle2, Lock, MessagesSquare } from 'lucide-react';
import { auth } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { listAuthorisedScenarios } from '@/lib/practice/scenarios';
import { studentProgressIds, GUIDED_MODE, getStarterTeachStatus } from '@/lib/dss/teach-first';
import { SPRINT_COURSE_SLUG } from '@/lib/dss/sprint-content';
import { STARTER_COURSE_SLUG } from '@/lib/dss/starter-content';
import { FLAGSHIP_COURSE_SLUG } from '@/lib/dss/flagship-content';
import {
  enrolledCourseSlugsForUser,
  filterScenariosForSlugs,
  isDssAdminForOrg,
} from '@/lib/dss/course-access';
import { resolveDssOrganizationId } from '@/lib/dss/home-org';
import { isStarterScenarioSlug } from '@/lib/practice/starter-scenarios';
import {
  honestDrillCounters, plainDifficulty, plainChannel, plainRole,
  scoreSentence, SCORE_STORY, passMarkFor,
} from '@/lib/dss/student-copy';
import { StudentPage, Card, LockedNote, btnPrimary, btnQuiet } from '../student-ui';

export const metadata = {
  title: 'Practice chats | Digital Sales School',
  description: 'Guided practice and scored chats with AI buyers, unlocked by the lessons that teach them.',
};

const GROUPS = [
  { key: 0, label: 'All workshops' },
  { key: 1, label: 'Part 1 · Workshops 1–3' },
  { key: 2, label: 'Part 2 · Workshops 4–6' },
  { key: 3, label: 'Part 3 · Workshops 7–9' },
  { key: 4, label: 'Part 4 · Workshops 10–12 & final exam' },
];

/**
 * Practice chats (11 Dec 2026 rebuild): teach → guided practice →
 * scored attempt, visible on every card. Tabs wrap and always work;
 * locked chats say exactly which lesson teaches them; counters are
 * honest (guided rehearsal never counts as completed).
 */
export default async function DSSPracticeStudioPage({
  searchParams,
}: {
  searchParams: Promise<{ sprint?: string; scenarioId?: string; lessonId?: string; moduleId?: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) redirect('/login');
  const userId = session.user.id;
  const params = await searchParams;
  const activeGroup = params?.sprint ? parseInt(params.sprint, 10) : 0;

  // Access follows enrolment: Starter-only students see only the
  // beginner drills; Sprint/Flagship students see workshop drills;
  // unenrolled accounts see an honest empty state. Admins see all.
  const organizationId = await resolveDssOrganizationId(prisma as any, (session as any)?.organizationId);
  const enrolledSlugs = await enrolledCourseSlugsForUser(prisma as any, userId);
  const isAdmin = await isDssAdminForOrg(prisma as any, userId, organizationId);
  const starterOnly =
    enrolledSlugs.includes(STARTER_COURSE_SLUG) &&
    !enrolledSlugs.includes(SPRINT_COURSE_SLUG) &&
    !enrolledSlugs.includes(FLAGSHIP_COURSE_SLUG);
  const starterTeach =
    enrolledSlugs.includes(STARTER_COURSE_SLUG) || isAdmin
      ? await getStarterTeachStatus(prisma as any, userId)
      : null;
  const allScenarios = filterScenariosForSlugs(
    await listAuthorisedScenarios({ organizationId: null }),
    enrolledSlugs,
    { isAdmin },
  );
  const scenarios = allScenarios.filter((s) => {
    if (!activeGroup) return true;
    const w = s.workshopNumber || 0;
    if (activeGroup === 1) return w >= 1 && w <= 3;
    if (activeGroup === 2) return w >= 4 && w <= 6;
    if (activeGroup === 3) return w >= 7 && w <= 9;
    if (activeGroup === 4) return w >= 10 || s.isCapstone;
    return true;
  });

  // Teaching status per workshop, from the Sprint modules.
  const sprintCourse = await prisma.course.findUnique({ where: { slug: SPRINT_COURSE_SLUG } });
  const sprintModules = sprintCourse
    ? await prisma.module.findMany({
        where: { courseId: sprintCourse.id },
        include: { lessons: { orderBy: { orderIndex: 'asc' } } },
        orderBy: { orderIndex: 'asc' },
      })
    : [];
  const progressIds = await studentProgressIds(prisma, userId);
  const allSprintLessonIds = sprintModules.flatMap((m) => m.lessons.map((l) => l.id));
  const progress = allSprintLessonIds.length
    ? await prisma.lessonProgress.findMany({
        where: { studentId: { in: progressIds }, lessonId: { in: allSprintLessonIds } },
      })
    : [];
  const completedIds = new Set(
    progress.filter((p) => p.status === 'COMPLETED').map((p) => p.lessonId),
  );
  const teachByWorkshop = new Map<number, { complete: boolean; nextLesson: any; moduleId: string | null }>();
  for (const mod of sprintModules) {
    const workshop = mod.orderIndex + 1;
    const relevant = workshop >= 12 ? sprintModules.flatMap((m) => m.lessons.map((l) => ({ ...l, moduleId: m.id }))) : mod.lessons.map((l) => ({ ...l, moduleId: mod.id }));
    const next = relevant.find((l) => !completedIds.has(l.id)) || null;
    teachByWorkshop.set(workshop, {
      complete: relevant.length > 0 && !next,
      nextLesson: next,
      moduleId: mod.id,
    });
  }

  const studentSessions = await (prisma as any).practiceSession.findMany({
    where: { userId },
    include: {
      scenario: { select: { id: true, title: true, workshopNumber: true } },
      evaluations: { orderBy: { evaluationVersion: 'desc' } },
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  const counters = honestDrillCounters(studentSessions);
  const inProgress = studentSessions.find((s: any) => s.status === 'IN_PROGRESS');
  const waiting = studentSessions.find(
    (s: any) =>
      s.status === 'AWAITING_EVALUATION' ||
      (s.status === 'COMPLETED' &&
        !(s.evaluations || []).some((e: any) => (e.state || 'COMPLETED') === 'COMPLETED')),
  );
  const targetScenario = params?.scenarioId
    ? allScenarios.find((s) => s.id === params.scenarioId || s.slug === params.scenarioId)
    : null;

  const stateFor = (scenarioId: string) => {
    const attempts = studentSessions.filter((s: any) => s.scenarioId === scenarioId);
    const guidedDone = attempts.some(
      (a: any) => a.mode === GUIDED_MODE && ['COMPLETED', 'AWAITING_EVALUATION'].includes(a.status),
    );
    const scoredEval = attempts
      .filter((a: any) => a.mode !== GUIDED_MODE)
      .flatMap((a: any) => a.evaluations || [])
      .find((e: any) => (e.state || 'COMPLETED') === 'COMPLETED');
    return { guidedDone, scoredEval };
  };

  // Start here (origin/main): the next drill in workshop order the
  // student has not passed yet — shown only when nothing more urgent
  // (assigned drill, unfinished chat, unfinished score) owns the page,
  // and still teach-first: locked means go to the lesson, not the drill.
  const recommendedScenario =
    !targetScenario && !inProgress && !waiting
      ? [...allScenarios]
          .sort((a, b) => (a.workshopNumber ?? 99) - (b.workshopNumber ?? 99))
          .find((s) => !stateFor(s.id).scoredEval?.passedThreshold) || null
      : null;
  const recommendedTeach = recommendedScenario?.workshopNumber
    ? teachByWorkshop.get(recommendedScenario.workshopNumber)
    : recommendedScenario && isStarterScenarioSlug(recommendedScenario.slug) && starterTeach
      ? {
          complete: starterTeach.lessonsComplete,
          nextLesson: starterTeach.nextLesson
            ? { ...(starterTeach.nextLesson as any), moduleId: (starterTeach.nextLesson as any).moduleId || starterTeach.module?.id }
            : null,
          moduleId: starterTeach.module?.id || null,
        }
      : undefined;

  return (
    <StudentPage>
      <div className="space-y-6">
        <header>
          <h1 className="flex items-center gap-2 text-3xl font-bold text-student-navy">
            <MessagesSquare size={30} className="text-student-blue" /> Practice chats
          </h1>
          <p className="mt-2 max-w-2xl text-student-body">
            Chat with AI buyers to practise selling. Safe practice — no real customer, safe to make mistakes. The order is always:
            <strong className="text-student-navy"> learn the lesson → guided practice with hints{starterOnly ? '' : ' → scored attempt'}</strong>.
            You are never tested on what you were not taught.
            {starterOnly && ' Starter practice is coaching with feedback — no pass mark, and re-running a chat is encouraged.'}
          </p>
          {!starterOnly && <p className="mt-2 text-sm text-student-muted">{SCORE_STORY}</p>}
          {!starterOnly && (
          <p className="mt-2 max-w-2xl text-sm text-student-muted">
            Interview prep lives here too: AI interviewer drills (experience trap, pay talk,
            trial tasks, final round) unlock in Part 4, after your proof-pack lessons —{' '}
            <Link href="/dss/roleplay?sprint=4" className="font-bold text-student-blue underline">
              see Part 4 drills
            </Link>
            . You see your brief and plain feedback; the interviewer’s hidden concerns stay hidden, like a real interview.
          </p>
          )}
        </header>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Card>
            <p className="text-sm font-semibold text-student-muted">Scored chats finished</p>
            <p className="mt-1 text-3xl font-bold text-student-navy">{counters.completed}</p>
            <p className="text-sm text-student-muted">{counters.passed} passed the pass mark</p>
          </Card>
          <Card>
            <p className="text-sm font-semibold text-student-muted">Guided practice done</p>
            <p className="mt-1 text-3xl font-bold text-student-navy">{counters.guided}</p>
            <p className="text-sm text-student-muted">Rehearsal only — never counts toward your certificate</p>
          </Card>
          <Card>
            <p className="text-sm font-semibold text-student-muted">Waiting for a score</p>
            <p className="mt-1 text-3xl font-bold text-student-navy">{counters.waitingForScore}</p>
            <p className="text-sm text-student-muted">Saved chats whose score is not finished yet</p>
          </Card>
        </div>

        {waiting && (
          <Card className="border-student-warn/40 bg-student-warn-soft">
            <h2 className="text-lg font-bold text-student-navy">One score is not finished yet</h2>
            <p className="mt-1 text-student-body">
              “{waiting.scenario?.title}” is saved. Get your score without redoing the chat.
            </p>
            <Link href={`/dss/roleplay/review/${waiting.id}`} className={`${btnPrimary} mt-4`}>
              Get my score <ArrowRight size={18} />
            </Link>
          </Card>
        )}

        {inProgress && !targetScenario && (
          <Card>
            <h2 className="text-lg font-bold text-student-navy">You have an unfinished chat</h2>
            <p className="mt-1 text-student-body">
              “{inProgress.scenario?.title}” — pick up where you left off. Nothing is lost.
            </p>
            <Link href={`/dss/roleplay/session/${inProgress.id}`} className={`${btnPrimary} mt-4`}>
              Continue that chat <ArrowRight size={18} />
            </Link>
          </Card>
        )}

        {targetScenario && (
          <Card className="border-student-blue/40">
            <p className="text-sm font-bold uppercase tracking-wide text-student-blue">
              Your assigned drill — do this one
              {targetScenario.workshopNumber ? ` · Workshop ${targetScenario.workshopNumber}` : ''}
            </p>
            <p className="mt-1 text-sm text-student-muted">
              Your lesson sent you here to practise what it just taught, while it is fresh.
            </p>
            <h2 className="mt-1 text-xl font-bold text-student-navy">{targetScenario.title}</h2>
            <p className="mt-1 text-student-body">{targetScenario.studentBrief}</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                href={`/dss/roleplay/briefing/${targetScenario.id}${params?.lessonId ? `?lessonId=${params.lessonId}` : ''}${params?.moduleId ? `${params?.lessonId ? '&' : '?'}moduleId=${params.moduleId}` : ''}`}
                className={btnPrimary}
              >
                See briefing & start <ArrowRight size={18} />
              </Link>
              {params?.moduleId && (
                <Link href={`/dss/module/${params.moduleId}${params?.lessonId ? `?lesson=${params.lessonId}` : ''}`} className={btnQuiet}>
                  Back to the lesson
                </Link>
              )}
            </div>
          </Card>
        )}

        {recommendedScenario && (
          <Card className="border-student-blue/40">
            <p className="text-sm font-bold uppercase tracking-wide text-student-blue">
              Start here — your next drill
              {recommendedScenario.workshopNumber
                ? ` · Workshop ${recommendedScenario.workshopNumber}`
                : ''}
            </p>
            <h2 className="mt-1 text-xl font-bold text-student-navy">{recommendedScenario.title}</h2>
            <p className="mt-1 text-student-body">
              This is the next practice chat in order that you have not passed yet. You can retry
              any drill as many times as you like.
            </p>
            <div className="mt-4">
              {recommendedTeach?.complete ? (
                <Link href={`/dss/roleplay/briefing/${recommendedScenario.id}`} className={btnPrimary}>
                  See briefing & start <ArrowRight size={18} />
                </Link>
              ) : (
                <LockedNote
                  reason={recommendedScenario.workshopNumber
                    ? `Locked until you finish Workshop ${recommendedScenario.workshopNumber}’s lessons${recommendedTeach?.nextLesson ? ` — next: “${recommendedTeach.nextLesson.title}”` : ''}. First learn it, then practise it.`
                    : `Locked until you finish Starter Lessons 1–5${recommendedTeach?.nextLesson ? ` — next: “${recommendedTeach.nextLesson.title}”` : ''}. First learn it, then practise it.`}
                  href={
                    recommendedTeach?.nextLesson
                      ? `/dss/module/${recommendedTeach.nextLesson.moduleId}?lesson=${recommendedTeach.nextLesson.id}`
                      : undefined
                  }
                  linkLabel="Go to that lesson"
                />
              )}
            </div>
          </Card>
        )}

        {allScenarios.some((s) => s.workshopNumber) && (
        <nav aria-label="Workshop groups" className="flex flex-wrap gap-2">
          {GROUPS.map((g) => (
            <Link
              key={g.key}
              href={g.key === 0 ? '/dss/roleplay' : `/dss/roleplay?sprint=${g.key}`}
              aria-current={activeGroup === g.key ? 'page' : undefined}
              className={`inline-flex min-h-[48px] items-center rounded-xl px-4 py-2 font-bold ${
                activeGroup === g.key
                  ? 'bg-student-navy text-white'
                  : 'border border-student-line bg-student-surface text-student-navy hover:bg-student-raised'
              }`}
            >
              {g.label}
            </Link>
          ))}
        </nav>
        )}

        {scenarios.length === 0 ? (
          <Card>
            <h2 className="text-xl font-bold text-student-navy">
              {enrolledSlugs.length === 0 && !isAdmin
                ? 'No practice chats on your account yet'
                : 'No practice chats here yet'}
            </h2>
            <p className="mt-2 text-student-body">
              {enrolledSlugs.length === 0 && !isAdmin
                ? 'Practice chats open with enrolment: Starter opens three beginner chats after Lessons 1–5; Sprint and Flagship open their workshop drills. Choose a programme to start, or contact admissions if you have already paid.'
                : 'Try another workshop group above, or continue your lessons — practice unlocks after the lessons that teach it.'}
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link href="/dss/courses" className={btnPrimary}>Go to my lessons</Link>
              {enrolledSlugs.length === 0 && !isAdmin && (
                <Link href="/dss" className={btnQuiet}>See programmes</Link>
              )}
            </div>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {scenarios.map((s) => {
              const isStarterDrill = isStarterScenarioSlug(s.slug);
              const teach = s.workshopNumber ? teachByWorkshop.get(s.workshopNumber) : undefined;
              const lessonsComplete = isStarterDrill
                ? Boolean(starterTeach?.lessonsComplete) || isAdmin
                : Boolean(teach?.complete);
              const { guidedDone, scoredEval } = stateFor(s.id);
              const maxScore = s.applicableRubricKeys.length * 2;
              return (
                <Card key={s.id} className="flex flex-col">
                  <p className="text-sm font-bold text-student-blue">
                    {s.isCapstone
                      ? 'Final exam chat'
                      : isStarterDrill
                        ? 'Starter practice · Lesson 6'
                        : `Workshop ${s.workshopNumber} practice`} ·{' '}
                    {plainDifficulty(s.difficulty)}
                  </p>
                  <h2 className="mt-1 text-lg font-bold leading-snug text-student-navy">{s.title}</h2>
                  <p className="mt-1 text-sm text-student-muted">
                    {plainChannel(s.channel)} · about {s.estimatedMinutes} minutes ·{' '}
                    {plainRole(s.targetRole)}
                  </p>
                  <p className="mt-3 text-student-body">{s.studentBrief}</p>
                  <p className="mt-3 rounded-xl bg-student-raised p-3 text-sm text-student-body">
                    Buyer: <strong className="text-student-navy">{s.buyerPersona.name}</strong>,{' '}
                    {s.buyerPersona.title} at {s.buyerPersona.company}
                  </p>
                  <p className="mt-3 text-sm text-student-muted">
                    {isStarterDrill
                      ? 'Guided practice with feedback — no pass mark in Starter. Re-running is encouraged.'
                      : <>Checks {s.applicableRubricKeys.length} skills · scored out of {maxScore} ·
                        pass mark {passMarkFor(maxScore)}</>}
                  </p>
                  {scoredEval && (
                    <p className="mt-2 inline-flex items-center gap-2 font-semibold text-student-navy">
                      <CheckCircle2 size={18} className={scoredEval.passedThreshold ? 'text-student-success' : 'text-student-warn'} />
                      Latest scored attempt: {scoreSentence(scoredEval.totalScore, scoredEval.maxPossibleScore)}
                    </p>
                  )}
                  <div className="mt-auto pt-4">
                    {!lessonsComplete ? (
                      <div className="rounded-xl bg-student-warn-soft p-4 text-student-warn">
                        <p className="flex items-start gap-2 text-sm leading-relaxed">
                          <Lock size={18} className="mt-0.5 shrink-0" />
                          <span>
                            {isStarterDrill ? (
                              <>Locked until you finish Starter Lessons 1–5
                              {starterTeach?.nextLesson ? <> — next: “{starterTeach.nextLesson.title}”</> : ''}.
                              First learn it, then practise it.</>
                            ) : (
                              <>Locked until you finish Workshop {s.workshopNumber}’s lessons
                              {teach?.nextLesson ? <> — next: “{teach.nextLesson.title}”</> : ''}.
                              First learn it, then practise it.</>
                            )}
                          </span>
                        </p>
                        {(isStarterDrill ? starterTeach?.nextLesson : teach?.nextLesson) && (
                          <Link
                            href={`/dss/module/${(isStarterDrill ? (starterTeach!.nextLesson as any).moduleId || starterTeach!.module?.id : teach!.nextLesson.moduleId)}?lesson=${(isStarterDrill ? starterTeach!.nextLesson!.id : teach!.nextLesson.id)}`}
                            className={`${btnPrimary} mt-3 w-full`}
                          >
                            Go to that lesson
                          </Link>
                        )}
                      </div>
                    ) : (
                      <>
                        <p className="mb-3 text-sm font-semibold text-student-navy">
                          {isStarterDrill
                            ? guidedDone
                              ? 'You have practised this one — run it again and apply your one fix.'
                              : 'Guided practice with hints and feedback. Mistakes are free here.'
                            : guidedDone
                              ? 'Guided practice done — scored attempt is open.'
                              : 'Start with guided practice (hints on, does not count).'}
                        </p>
                        <Link href={`/dss/roleplay/briefing/${s.id}`} className={`${btnPrimary} w-full`}>
                          {isStarterDrill
                            ? 'See briefing & start practice'
                            : guidedDone ? 'Open briefing & scored attempt' : 'See briefing & guided practice'}
                          <ArrowRight size={18} />
                        </Link>
                      </>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}

        {studentSessions.length > 0 && (
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-bold text-student-navy">Your past chats & feedback</h2>
              <Link href="/dss/analytics" className="font-bold text-student-blue hover:underline">
                See all my progress
              </Link>
            </div>
            <ul className="mt-3 divide-y divide-student-line">
              {studentSessions.slice(0, 8).map((attempt: any) => {
                const ev = (attempt.evaluations || []).find(
                  (e: any) => (e.state || 'COMPLETED') === 'COMPLETED',
                );
                return (
                  <li key={attempt.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <span className="min-w-0">
                      <span className="block font-semibold text-student-navy">{attempt.scenario?.title}</span>
                      <span className="block text-sm text-student-muted">
                        {attempt.mode === GUIDED_MODE
                          ? 'Guided practice — rehearsal only'
                          : ev
                            ? scoreSentence(ev.totalScore, ev.maxPossibleScore)
                            : attempt.status === 'IN_PROGRESS'
                              ? 'Started, not finished'
                              : 'Score not finished yet'}
                      </span>
                    </span>
                    <Link
                      href={ev || attempt.status !== 'IN_PROGRESS' ? `/dss/roleplay/review/${attempt.id}` : `/dss/roleplay/session/${attempt.id}`}
                      className="font-bold text-student-blue hover:underline"
                    >
                      {ev ? 'See feedback' : attempt.status === 'IN_PROGRESS' ? 'Continue' : 'Get my score'}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
      </div>
    </StudentPage>
  );
}
