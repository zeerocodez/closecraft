import React from 'react';
import Link from 'next/link';
import { ArrowRight, Award, BadgeCheck, BookOpen, Briefcase, CheckCircle2, FileText, LifeBuoy, HeartHandshake, MessagesSquare } from 'lucide-react';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { resolveDssOrganizationId } from '@/lib/dss/home-org';
import { listTuitionPlansForLearner, verifyPaystackTransaction } from '@/lib/dss/tuition-plan';
import { studentProgressIds } from '@/lib/dss/teach-first';
import { SPRINT_COURSE_SLUG } from '@/lib/dss/sprint-content';
import { FLAGSHIP_COURSE_SLUG } from '@/lib/dss/flagship-content';
import { STARTER_COURSE_SLUG } from '@/lib/dss/starter-content';
import { enrolledCourseSlugsForUser } from '@/lib/dss/course-access';
import { availableStarterCredit, grantStarterCredit } from '@/lib/dss/starter-credit';
import { honestDrillCounters, scoreSentence, SCORE_STORY } from '@/lib/dss/student-copy';
import { StudentPage, Card, JourneyMap, ProgressBar, btnPrimary, btnQuiet } from '../student-ui';
import TuitionPlanCard from './TuitionPlanCard';
import LiveClassCard from './LiveClassCard';
import PremiumDashboardShell from '@/components/dashboard/PremiumDashboardShell';
import { pickNextAction } from '@/lib/dashboard/premium';
import { cohortPacing, WEEKLY_RHYTHM } from '@/lib/dss/cohort-system';

export const metadata = {
  title: 'Your DSS home | Digital Sales School',
  description: 'Your next lesson, your practice chats, and your path to certification.',
};

/**
 * Student home (11 Dec 2026 rebuild). One dominant next action, and it
 * always respects teach → guided practice → assessed drill: while
 * teaching is incomplete, the next action is the lesson, never a drill.
 * Every number is real; zero shows zero.
 */
export default async function DSSDashboardPage() {
  const session = await auth();
  const userId = session?.user?.id;
  const organizationId = await resolveDssOrganizationId(db as any, (session as any)?.organizationId);

  if (!organizationId || !userId) {
    return (
      <StudentPage>
        <Card>
          <h1 className="text-2xl font-bold text-student-navy">Please sign in again</h1>
          <p className="mt-2 text-student-body">
            We could not load your student home. Your progress is saved — sign in again, or ask
            admissions for help.
          </p>
          <Link href="/login" className={`${btnPrimary} mt-5`}>Sign in</Link>
        </Card>
      </StudentPage>
    );
  }

  let studentProfile = await db.studentProfile.findFirst({
    where: { userId },
    include: { enrollments: { include: { cohort: true }, orderBy: { enrolledAt: 'desc' } } },
  });
  if (!studentProfile) {
    studentProfile = await db.studentProfile.create({
      data: { userId, organizationId, track: 'CLOSER' },
      include: { enrollments: { include: { cohort: true }, orderBy: { enrolledAt: 'desc' } } },
    });
  }

  let tuitionPlans: any[] = [];
  if (session?.user?.email) {
    try {
      tuitionPlans = await listTuitionPlansForLearner(db as any, session.user.email, verifyPaystackTransaction);
    } catch (err) {
      console.error('[DSS Dashboard] Tuition plan lookup failed', err);
    }
  }
  const visibleTuitionPlans = tuitionPlans.filter((p) => p.status !== 'SUPERSEDED');
  // A Starter plan reconciled to SETTLED means the fee is fully paid:
  // grant the ₦20,000 upgrade credit (idempotent, keyed on the
  // original order) even if a webhook was missed.
  if (session?.user?.email) {
    for (const plan of visibleTuitionPlans) {
      if (plan.productSlug === 'dss-starter' && plan.status === 'SETTLED') {
        await grantStarterCredit(db as any, {
          learnerEmail: session.user.email,
          sourceOrderReference: plan.orderReference,
        }).catch((err) => console.error('[DSS Dashboard] Starter credit grant failed', err));
      }
    }
  }

  const enrolledCourseIds = Array.from(
    new Set(
      (studentProfile.enrollments || [])
        .filter((e: any) => e.status === 'ACTIVE' && e.courseId)
        .map((e: any) => e.courseId as string),
    ),
  );
  // Access follows enrolment only: no enrolment = no modules, never
  // every course in the organisation (15 Dec 2026 audit fix).
  const modules = enrolledCourseIds.length === 0 ? [] : await db.module.findMany({
    where: { organizationId, courseId: { in: enrolledCourseIds } },
    include: { lessons: { orderBy: { orderIndex: 'asc' } }, course: { select: { slug: true, title: true } } },
    orderBy: [{ courseId: 'asc' }, { orderIndex: 'asc' }],
  });

  const progressIds = await studentProgressIds(db, userId);
  const lessonProgress = await db.lessonProgress.findMany({
    where: { studentId: { in: progressIds } },
  });
  const completedLessonIds = new Set(
    lessonProgress.filter((p) => p.status === 'COMPLETED').map((p) => p.lessonId),
  );
  const allLessons = modules.flatMap((m) => m.lessons.map((l) => ({ ...l, module: m })));
  const totalLessons = allLessons.length;
  const completedLessons = allLessons.filter((l) => completedLessonIds.has(l.id)).length;
  // Next action ordering (flagship mapping, 11 Dec 2026): finish the
  // programme you have started; a fresh both-routes student starts
  // with the Sprint (shorter first win), flagship-only and sprint-only
  // students simply follow their own course in order.
  const courseRank = (slug?: string | null) => {
    const courseLessons = allLessons.filter((l) => l.module.course?.slug === slug);
    const started = courseLessons.some((l) => completedLessonIds.has(l.id));
    const finished =
      courseLessons.length > 0 && courseLessons.every((l) => completedLessonIds.has(l.id));
    if (started && !finished) return 0;
    if (slug === STARTER_COURSE_SLUG) return 1;
    if (slug === SPRINT_COURSE_SLUG) return 2;
    if (slug === FLAGSHIP_COURSE_SLUG) return 3;
    return 4;
  };
  const orderedLessons = [...allLessons].sort((a, b) => {
    const rank = courseRank(a.module.course?.slug) - courseRank(b.module.course?.slug);
    if (rank !== 0) return rank;
    if (a.module.courseId !== b.module.courseId) {
      return String(a.module.courseId).localeCompare(String(b.module.courseId));
    }
    if (a.module.orderIndex !== b.module.orderIndex) {
      return a.module.orderIndex - b.module.orderIndex;
    }
    return a.orderIndex - b.orderIndex;
  });
  const nextLesson = orderedLessons.find((l) => !completedLessonIds.has(l.id)) || null;
  const enrolledSlugs = new Set(await enrolledCourseSlugsForUser(db as any, userId));
  const starterOnly =
    enrolledSlugs.has(STARTER_COURSE_SLUG) &&
    !enrolledSlugs.has(SPRINT_COURSE_SLUG) &&
    !enrolledSlugs.has(FLAGSHIP_COURSE_SLUG);
  const courseWeeks =
    (enrolledSlugs.has(SPRINT_COURSE_SLUG) ? 4 : 0) +
    (enrolledSlugs.has(FLAGSHIP_COURSE_SLUG) ? 8 : 0) +
    (starterOnly ? 2 : 0) || 4;
  const starterCredit = enrolledSlugs.has(STARTER_COURSE_SLUG) && session?.user?.email
    ? await availableStarterCredit(db as any, session.user.email).catch(() => null)
    : null;

  // Completion mechanics (Emmanuel, 11 Dec 2026: aim for at least 80%
  // completion) — real progress only: milestone encouragement, a weekly
  // target that finishes the course on time, and a shame-free catch-up.
  const completionPercent = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;
  const weekStart = new Date();
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  weekStart.setHours(0, 0, 0, 0);
  const lessonsThisWeek = lessonProgress.filter(
    (p: any) => p.status === 'COMPLETED' && p.completedAt && new Date(p.completedAt) >= weekStart,
  ).length;
  const weeklyTarget = totalLessons > 0 ? Math.max(1, Math.ceil(totalLessons / courseWeeks)) : 0;
  const milestone =
    completionPercent >= 100 ? 'Course complete — every lesson done. That puts you ahead of most self-study students.'
    : completionPercent >= 75 ? '75% done — three-quarters of the course behind you. The finish is close.'
    : completionPercent >= 50 ? 'Halfway there — 50% done. Momentum is on your side.'
    : completionPercent >= 25 ? '25% done — a quarter of the course finished. Keep the rhythm.'
    : completedLessons > 0 ? 'You have started — that already puts you ahead of everyone who only registered.'
    : 'One lesson today starts your momentum. Short sessions count.';

  const practiceSessions = await (db as any).practiceSession.findMany({
    where: { userId },
    include: {
      scenario: { select: { id: true, title: true, workshopNumber: true, isCapstone: true } },
      evaluations: { orderBy: { evaluationVersion: 'desc' } },
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  const counters = honestDrillCounters(practiceSessions);
  const waitingSession = practiceSessions.find(
    (s: any) =>
      s.status === 'AWAITING_EVALUATION' ||
      (s.status === 'COMPLETED' &&
        !(s.evaluations || []).some((e: any) => (e.state || 'COMPLETED') === 'COMPLETED')),
  );
  const latestScored = practiceSessions.find((s: any) =>
    (s.evaluations || []).some((e: any) => (e.state || 'COMPLETED') === 'COMPLETED'),
  );
  const latestEval = latestScored?.evaluations?.find(
    (e: any) => (e.state || 'COMPLETED') === 'COMPLETED',
  );

  const credential = await (db as any).verifiableCredential
    .findFirst({ where: { userId, status: 'ACTIVE' }, orderBy: { issuedAt: 'desc' } })
    .catch(() => null);
  const capstonePassed = practiceSessions.some(
    (s: any) =>
      s.scenario?.isCapstone &&
      s.mode !== 'GUIDED_PRACTICE' &&
      (s.evaluations || []).some(
        (e: any) => (e.state || 'COMPLETED') === 'COMPLETED' && e.passedThreshold,
      ),
  );

  const cohortEnrollment: any = (studentProfile.enrollments || []).find((e: any) => e.cohort) || null;
  let pod: any = null;
  if (cohortEnrollment?.podId) {
    pod = await (db as any).dssPod.findUnique({ where: { id: cohortEnrollment.podId } }).catch(() => null);
  }
  const pacing = cohortEnrollment?.cohort
    ? cohortPacing({ startDate: new Date(cohortEnrollment.cohort.startDate), endDate: cohortEnrollment.cohort.endDate ? new Date(cohortEnrollment.cohort.endDate) : null, completionPercent })
    : null;

  const liveSession = await (db as any).dssLiveSession.findFirst({
    where: {
      organizationId,
      OR: [{ cohortId: cohortEnrollment?.cohort?.id || '__none__' }, { cohortId: null }],
      startsAt: { gte: new Date(Date.now() - 7 * 86400_000) },
    },
    orderBy: { startsAt: 'asc' },
  }).catch(() => null);

  const firstName = session?.user?.name?.split(' ')[0] || 'there';
  const journeyCurrent = credential || capstonePassed
    ? 'work'
    : totalLessons > 0 && completedLessons >= totalLessons
      ? 'certified'
      : counters.completed > 0
        ? 'scored'
        : completedLessons > 0
          ? 'practise'
          : 'learn';

  return (
    <StudentPage>
<PremiumDashboardShell eyebrow="DSS dashboard" title="Learn. Practise. Get scored." subtitle="World-class standard, step by step. Completion is not certification; no job guarantee." next={pickNextAction('dss',{})} rows={[]} empty="Your lessons and scored practice appear below. Start with the next lesson." />
      <div className="min-w-0 space-y-6">
        <header>
          <h1 className="text-3xl font-bold leading-tight text-student-navy">Hello, {firstName}</h1>
          <p className="mt-1 text-base text-student-muted">
            {totalLessons === 0
              ? 'No course is on your account yet. Here is what happens next.'
              : completedLessons === 0
                ? 'Welcome. You start by learning — practice chats unlock after the lessons that teach them.'
                : 'Here is your next step. One thing at a time.'}
          </p>
        </header>

        {!starterOnly && <JourneyMap current={journeyCurrent as any} />}

        {!starterOnly && cohortEnrollment?.cohort && pacing && (
          <Card>
            <p className="text-sm font-bold uppercase tracking-wide text-student-blue">Your cohort</p>
            <h2 className="mt-1 text-xl font-bold text-student-navy">{cohortEnrollment.cohort.name}</h2>
            <p className="mt-1 text-student-body">
              {pod ? <>You are in <strong>{pod.name}</strong>{pod.coachName ? <> with coach <strong>{pod.coachName}</strong></> : ' — your coach will be confirmed by admissions'}.</>
                : 'Your pod and coach will be confirmed by admissions — nothing for you to do.'}
              {' '}Starts {new Date(cohortEnrollment.cohort.startDate).toLocaleDateString()}.
              {cohortEnrollment.status === 'WAITLISTED' && ' You are on the waitlist because this cohort is full — we will contact you if a seat opens.'}
            </p>
            <p className="mt-2 font-semibold text-student-navy">{pacing.headline}</p>
            <p className="text-student-body">{pacing.state}</p>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-student-body">
              {WEEKLY_RHYTHM.map((line) => <li key={line}>{line}</li>)}
            </ul>
          </Card>
        )}

        {liveSession && (
          <Card><LiveClassCard session={JSON.parse(JSON.stringify(liveSession))} /></Card>
        )}

        {visibleTuitionPlans.map((plan) => (
          <TuitionPlanCard key={plan.id} plan={plan} />
        ))}

        {enrolledSlugs.has(STARTER_COURSE_SLUG) && (
          <Card className="border-student-blue/40">
            <p className="text-sm font-bold uppercase tracking-wide text-student-blue">Your Starter credit</p>
            {starterCredit ? (
              <>
                <h2 className="mt-1 text-xl font-bold text-student-navy">₦20,000 credit ready</h2>
                <p className="mt-1 text-student-body">
                  Your full Starter fee is credited toward the Career Sprint or Flagship when
                  you upgrade. It is applied once, at checkout, when you use the same email.
                </p>
                <Link href="/dss" className={`${btnPrimary} mt-4`}>
                  See Sprint &amp; Flagship <ArrowRight size={18} />
                </Link>
              </>
            ) : (
              <>
                <h2 className="mt-1 text-xl font-bold text-student-navy">₦20,000 credit on full payment</h2>
                <p className="mt-1 text-student-body">
                  Your Starter lessons are open now. The full ₦20,000 upgrade credit becomes
                  available once your Starter fee is fully paid — if you paid in instalments,
                  it unlocks when the balance above is complete.
                </p>
              </>
            )}
          </Card>
        )}

        {waitingSession && (
          <Card className="border-student-warn/40 bg-student-warn-soft">
            <h2 className="text-lg font-bold text-student-navy">One score is not finished yet</h2>
            <p className="mt-1 text-student-body">
              Your practice chat “{waitingSession.scenario?.title}” is saved. Tap below to get
              your score — you do not need to redo the chat.
            </p>
            <Link href={`/dss/roleplay/review/${waitingSession.id}`} className={`${btnPrimary} mt-4`}>
              Get my score <ArrowRight size={18} />
            </Link>
          </Card>
        )}

        {/* The one dominant next action — teach first, always. */}
        <Card className="border-student-blue/40">
          <p className="text-sm font-bold uppercase tracking-wide text-student-blue">Do this next</p>
          {nextLesson ? (
            <>
              <h2 className="mt-2 text-2xl font-bold text-student-navy">{nextLesson.title}</h2>
              <p className="mt-2 text-student-body">
                Lesson in {nextLesson.module.title}. Read or watch it, then tap “Mark lesson
                done”. Lessons unlock one at a time, and finishing this workshop’s lessons
                unlocks its practice chat — you practise what you have been taught.
              </p>
              <Link
                href={`/dss/module/${nextLesson.module.id}?lesson=${nextLesson.id}`}
                className={`${btnPrimary} mt-5 w-full sm:w-auto`}
              >
                <BookOpen size={20} />
                {completedLessons === 0 ? 'Start this lesson' : 'Continue this lesson'}
              </Link>
            </>
          ) : totalLessons === 0 ? (
            <>
              <h2 className="mt-2 text-2xl font-bold text-student-navy">No course on your account yet</h2>
              <p className="mt-2 text-student-body">
                You are not enrolled in a DSS course yet, so there are no lessons or practice
                chats to open. Choose a programme to start — Starter is the gentle first step —
                or, if you have already paid, contact admissions and we will switch your
                lessons on.
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link href="/dss" className={btnPrimary}>See programmes</Link>
                <Link href="/dss/ask" className={btnQuiet}>Ask admissions</Link>
              </div>
            </>
          ) : capstonePassed || credential ? (
            <>
              <h2 className="mt-2 text-2xl font-bold text-student-navy">You passed the final exam</h2>
              <p className="mt-2 text-student-body">
                Well done. Your certificate is ready to view and share. Next is Stage 5: live
                practice with real employers — we will guide you into it.
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link href="/dss/certificates" className={btnPrimary}>
                  <Award size={20} /> See my certificate
                </Link>
                <Link href="/dss/placement" className={btnQuiet}>
                  See work placement <ArrowRight size={18} />
                </Link>
              </div>
            </>
          ) : starterOnly ? (
            <>
              <h2 className="mt-2 text-2xl font-bold text-student-navy">Starter complete — your next-step plan</h2>
              <p className="mt-2 text-student-body">
                You finished all seven Starter lessons. Your next step is the decision you
                wrote in Lesson 7: practise the basics longer, or upgrade to the Career Sprint
                or Flagship with your ₦20,000 credit
                {starterCredit ? ' (ready now)' : ' once your Starter fee is fully paid'}.
                Re-running the practice chats is always open to you.
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link href="/dss" className={btnPrimary}>
                  See Sprint &amp; Flagship <ArrowRight size={18} />
                </Link>
                <Link href="/dss/roleplay" className={btnQuiet}>
                  Practise again <ArrowRight size={18} />
                </Link>
              </div>
            </>
          ) : (
            <>
              <h2 className="mt-2 text-2xl font-bold text-student-navy">All lessons done — final exam next</h2>
              <p className="mt-2 text-student-body">
                You finished every lesson. Now do a guided practice of the final exam chat, then
                the scored final exam. Pass mark: 12 of 16 points.
              </p>
              <Link href="/dss/examinations" className={`${btnPrimary} mt-5`}>
                <Award size={20} /> See how the final exam works
              </Link>
            </>
          )}
          {totalLessons > 0 && (
            <div className="mt-6">
              <ProgressBar done={completedLessons} total={totalLessons} label="Lessons finished" />
            </div>
          )}
        </Card>

        {totalLessons > 0 && completedLessons < totalLessons && (
          <Card className="border-emerald-600/30 bg-emerald-50/60">
            <h2 className="text-lg font-bold text-student-navy">Your momentum — {completionPercent}% complete</h2>
            <p className="mt-1 text-student-body">{milestone}</p>
            <p className="mt-2 text-student-body">
              {lessonsThisWeek >= weeklyTarget
                ? `Weekly target met: ${lessonsThisWeek} of ${weeklyTarget} lessons this week. That pace finishes on time.`
                : lessonsThisWeek > 0
                  ? `${lessonsThisWeek} of ${weeklyTarget} lessons this week keeps you on track to finish in ${courseWeeks} weeks. ${weeklyTarget - lessonsThisWeek} more this week does it.`
                  : `Target: ${weeklyTarget} lessons this week finishes the course in ${courseWeeks} weeks. Behind? No shame — one 15-minute lesson today is the catch-up.`}
            </p>
            {nextLesson && (
              <Link href={`/dss/module/${nextLesson.module.id}?lesson=${nextLesson.id}`} className={`${btnPrimary} mt-4 w-full sm:w-auto`}>
                Continue where I stopped <ArrowRight size={18} />
              </Link>
            )}
          </Card>
        )}

        {/* Dashboard links as clear tappable buttons (Emmanuel, 11 Dec
            2026) — a newbie should never have to guess what is a link.
            The dominant next action above stays visually first. */}
        <nav aria-label="Go to" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { href: '/dss/courses', label: 'My lessons', hint: 'Learn, one lesson at a time', icon: BookOpen },
            { href: '/dss/roleplay', label: 'Practice drills', hint: 'Guided practice, then scored chats', icon: MessagesSquare },
            { href: '/dss/certificates', label: 'My scores & certificate', hint: 'Your results and certificate', icon: BadgeCheck },
            { href: '/dss/placement', label: 'Work Placement', hint: 'Stage 5 live practice with employers', icon: Briefcase },
            { href: '/dss/resources', label: 'Guides & scripts', hint: 'Words you can use, ready to copy', icon: FileText },
            { href: '/dss/help-room', label: 'Help room', hint: 'Ask your classmates, study together', icon: HeartHandshake },
            { href: '/dss/ask', label: 'Ask for help', hint: 'Stuck? Ask us anything', icon: LifeBuoy },
            { href: '/dss/help', label: 'Help Centre', hint: 'Plain answers: prices, cohorts, certificates', icon: LifeBuoy },
          ].filter((item) => !starterOnly || !['/dss/certificates', '/dss/placement'].includes(item.href)).map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="flex min-h-[64px] items-center gap-3 rounded-2xl border border-student-line bg-student-surface px-5 py-3 shadow-[0_1px_2px_rgba(10,46,110,0.06)] transition-colors hover:border-student-blue hover:bg-student-blue-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-student-blue"
            >
              <item.icon size={24} className="shrink-0 text-student-blue" />
              <span className="min-w-0">
                <span className="block text-base font-bold text-student-navy">{item.label}</span>
                <span className="block text-sm text-student-muted">{item.hint}</span>
              </span>
              <ArrowRight size={18} className="ml-auto shrink-0 text-student-muted" />
            </Link>
          ))}
        </nav>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Card>
            <p className="text-sm font-semibold text-student-muted">Practice chats scored</p>
            <p className="mt-1 text-3xl font-bold text-student-navy">{counters.completed}</p>
            <p className="mt-1 text-sm text-student-muted">
              {counters.completed === 0
                ? 'None yet. Guided practice comes first and does not count here.'
                : `${counters.passed} passed the pass mark.`}
            </p>
          </Card>
          <Card>
            <p className="text-sm font-semibold text-student-muted">Guided practice done</p>
            <p className="mt-1 text-3xl font-bold text-student-navy">{counters.guided}</p>
            <p className="mt-1 text-sm text-student-muted">
              Rehearsal with hints. Never counts toward your certificate.
            </p>
          </Card>
          <Card>
            <p className="text-sm font-semibold text-student-muted">Your latest score</p>
            <p className="mt-1 text-3xl font-bold text-student-navy">
              {latestEval ? `${latestEval.totalScore} of ${latestEval.maxPossibleScore}` : '—'}
            </p>
            <p className="mt-1 text-sm text-student-muted">
              {latestEval
                ? scoreSentence(latestEval.totalScore, latestEval.maxPossibleScore)
                : 'No scored chat yet.'}
            </p>
          </Card>
        </div>

        <Card>
          <h2 className="flex items-center gap-2 text-xl font-bold text-student-navy">
            <MessagesSquare size={22} className="text-student-blue" /> Practice chats
          </h2>
          <p className="mt-2 text-student-body">
            {starterOnly
              ? 'Your three beginner practice chats open after Starter Lessons 1–5. They are guided practice with feedback — no pass mark, and re-running a chat is encouraged.'
              : <>After a workshop’s lessons, you get a guided practice chat with an AI buyer (hints
                on, not scored toward your certificate), then a scored attempt. {SCORE_STORY}</>}
          </p>
          <Link href="/dss/roleplay" className={`${btnQuiet} mt-4`}>
            See practice chats <ArrowRight size={18} />
          </Link>
          {practiceSessions.length > 0 && (
            <ul className="mt-5 divide-y divide-student-line">
              {practiceSessions.slice(0, 4).map((s: any) => {
                const ev = (s.evaluations || []).find(
                  (e: any) => (e.state || 'COMPLETED') === 'COMPLETED',
                );
                return (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <span className="min-w-0">
                      <span className="block font-semibold text-student-navy">{s.scenario?.title}</span>
                      <span className="block text-sm text-student-muted">
                        {s.mode === 'GUIDED_PRACTICE'
                          ? 'Guided practice — rehearsal only'
                          : ev
                            ? scoreSentence(ev.totalScore, ev.maxPossibleScore)
                            : s.status === 'IN_PROGRESS'
                              ? 'Started, not finished'
                              : 'Score not finished yet'}
                      </span>
                    </span>
                    <Link
                      href={ev ? `/dss/roleplay/review/${s.id}` : `/dss/roleplay/session/${s.id}`}
                      className="inline-flex min-h-[48px] shrink-0 items-center whitespace-nowrap rounded-xl border border-student-line bg-student-surface px-4 py-2 font-bold text-student-blue hover:bg-student-blue-soft"
                    >
                      {ev ? 'See feedback' : 'Continue'}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {!starterOnly && (
        <Card>
          <h2 className="flex items-center gap-2 text-xl font-bold text-student-navy">
            <CheckCircle2 size={22} className="text-student-blue" /> How you get certified
          </h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-student-body">
            <li>
              Finish every lesson ({completedLessons} of {totalLessons} done).
            </li>
            <li>Do guided practice, then scored practice chats, and read your feedback.</li>
            <li>Pass the final exam chat: 12 of 16 points. A teacher reviews it before your certificate is issued.</li>
            <li>
              Stage 5: live practice with real employers —{' '}
              <Link href="/dss/placement" className="font-semibold text-student-blue underline">
                see how work placement works
              </Link>
              .
            </li>
          </ol>
          <Link href="/dss/examinations" className={`${btnQuiet} mt-4`}>
            Final exam details <ArrowRight size={18} />
          </Link>
        </Card>
        )}
      </div>
    </StudentPage>
  );
}
