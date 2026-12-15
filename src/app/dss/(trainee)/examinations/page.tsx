import React from 'react';
import Link from 'next/link';
import { ArrowRight, Award, CheckCircle2, Lock } from 'lucide-react';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { resolveDssOrganizationId } from '@/lib/dss/home-org';
import { studentProgressIds, GUIDED_MODE } from '@/lib/dss/teach-first';
import { SPRINT_COURSE_SLUG } from '@/lib/dss/sprint-content';
import { FLAGSHIP_COURSE_SLUG } from '@/lib/dss/flagship-content';
import { enrolledCourseSlugsForUser, isDssAdminForOrg } from '@/lib/dss/course-access';
import { PLAIN_CRITERIA, SCORE_STORY } from '@/lib/dss/student-copy';
import { StudentPage, Card, ProgressBar, btnPrimary, btnQuiet } from '../student-ui';

export const metadata = {
  title: 'Final exam & certificate | Digital Sales School',
  description: 'How the final exam works, what you need first, and how your certificate is issued.',
};

/**
 * Final exam page (11 Dec 2026 rebuild): gates in plain words, exact
 * next step when locked, guided practice before the scored exam.
 */
export default async function ExaminationsPage() {
  const session = await auth();
  const organizationId = await resolveDssOrganizationId(db as any, (session as any)?.organizationId);
  const userId = session?.user?.id;
  if (!organizationId || !userId) {
    return (
      <StudentPage>
        <Card>
          <h1 className="text-2xl font-bold text-student-navy">Please sign in again</h1>
          <p className="mt-2 text-student-body">Your progress is saved.</p>
          <Link href="/login" className={`${btnPrimary} mt-5`}>Sign in</Link>
        </Card>
      </StudentPage>
    );
  }

  // The final exam belongs to Sprint/Flagship enrolment. Starter has
  // no exam and no certificate — say so plainly instead of showing
  // another programme's gates.
  const enrolledSlugs = await enrolledCourseSlugsForUser(db as any, userId);
  const isAdmin = await isDssAdminForOrg(db as any, userId, organizationId);
  if (
    !isAdmin &&
    !enrolledSlugs.includes(SPRINT_COURSE_SLUG) &&
    !enrolledSlugs.includes(FLAGSHIP_COURSE_SLUG)
  ) {
    return (
      <StudentPage>
        <Card>
          <h1 className="text-2xl font-bold text-student-navy">No final exam on your account</h1>
          <p className="mt-2 text-student-body">
            The assessed final exam and certificate belong to the Career Sprint and
            Flagship. DSS Starter has no exam and no certificate — it is the map, first
            practice, and your next-step plan. When you upgrade, your full ₦20,000 Starter
            fee is credited once fully paid.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/dss/dashboard" className={btnPrimary}>Go to my home page</Link>
            <Link href="/dss" className={btnQuiet}>See Sprint &amp; Flagship</Link>
          </div>
        </Card>
      </StudentPage>
    );
  }

  const sprintCourse = await db.course.findUnique({ where: { slug: SPRINT_COURSE_SLUG } });
  const sprintModules = sprintCourse
    ? await db.module.findMany({
        where: { courseId: sprintCourse.id },
        include: { lessons: { orderBy: { orderIndex: 'asc' } } },
        orderBy: { orderIndex: 'asc' },
      })
    : [];
  const allLessons = sprintModules.flatMap((m) => m.lessons.map((l) => ({ ...l, moduleId: m.id })));
  const progressIds = await studentProgressIds(db, userId);
  const progress = allLessons.length
    ? await db.lessonProgress.findMany({
        where: { studentId: { in: progressIds }, lessonId: { in: allLessons.map((l) => l.id) } },
      })
    : [];
  const completedIds = new Set(
    progress.filter((p) => p.status === 'COMPLETED').map((p) => p.lessonId),
  );
  const lessonsDone = allLessons.filter((l) => completedIds.has(l.id)).length;
  const nextLesson = allLessons.find((l) => !completedIds.has(l.id)) || null;
  const lessonsComplete = allLessons.length > 0 && !nextLesson;

  const capstone = await (db as any).practiceScenario.findFirst({
    where: { isCapstone: true, isPublished: true },
    select: { id: true, title: true },
  });
  const capstoneAttempts = capstone
    ? await (db as any).practiceSession.findMany({
        where: { userId, scenarioId: capstone.id },
        include: { evaluations: { orderBy: { evaluationVersion: 'desc' } } },
        orderBy: { createdAt: 'desc' },
      })
    : [];
  const guidedDone = capstoneAttempts.some(
    (a: any) => a.mode === GUIDED_MODE && ['COMPLETED', 'AWAITING_EVALUATION'].includes(a.status),
  );
  const passedEval = capstoneAttempts
    .filter((a: any) => a.mode !== GUIDED_MODE)
    .flatMap((a: any) => a.evaluations || [])
    .find((e: any) => (e.state || 'COMPLETED') === 'COMPLETED' && e.passedThreshold);
  const credential = await (db as any).verifiableCredential
    .findFirst({ where: { userId, status: 'ACTIVE' }, orderBy: { issuedAt: 'desc' } })
    .catch(() => null);

  return (
    <StudentPage>
      <div className="space-y-5">
        <header>
          <h1 className="flex items-center gap-2 text-3xl font-bold text-student-navy">
            <Award size={30} className="text-student-blue" /> Final exam & certificate
          </h1>
          <p className="mt-2 max-w-2xl text-student-body">
            The final exam is one scored chat with an AI buyer that checks all 8 skills.
            Pass mark: <strong className="text-student-navy">12 of 16 points</strong>. A teacher
            reviews your exam before your certificate is issued — the AI proposes the score,
            a human confirms it.
          </p>
          <p className="mt-2 text-sm text-student-muted">{SCORE_STORY}</p>
        </header>

        <Card>
          <h2 className="text-xl font-bold text-student-navy">What you need first</h2>
          <ol className="mt-3 space-y-3">
            <li className="flex items-start gap-3">
              {lessonsComplete ? (
                <CheckCircle2 size={22} className="mt-0.5 shrink-0 text-student-success" />
              ) : (
                <Lock size={22} className="mt-0.5 shrink-0 text-student-warn" />
              )}
              <span className="text-student-body">
                <strong className="text-student-navy">Finish every Sprint lesson</strong> —{' '}
                {lessonsDone} of {allLessons.length} done.
                {!lessonsComplete && nextLesson && (
                  <>
                    {' '}Next: “{nextLesson.title}”.
                  </>
                )}
              </span>
            </li>
            <li className="flex items-start gap-3">
              {guidedDone ? (
                <CheckCircle2 size={22} className="mt-0.5 shrink-0 text-student-success" />
              ) : (
                <Lock size={22} className="mt-0.5 shrink-0 text-student-warn" />
              )}
              <span className="text-student-body">
                <strong className="text-student-navy">One guided practice of the exam chat</strong>{' '}
                — hints on, worked example first, does not count. So the scored exam is never
                your first try.
              </span>
            </li>
            <li className="flex items-start gap-3">
              {passedEval ? (
                <CheckCircle2 size={22} className="mt-0.5 shrink-0 text-student-success" />
              ) : (
                <Lock size={22} className="mt-0.5 shrink-0 text-student-warn" />
              )}
              <span className="text-student-body">
                <strong className="text-student-navy">Pass the scored exam: 12 of 16.</strong>{' '}
                {passedEval
                  ? `You scored ${passedEval.totalScore} of ${passedEval.maxPossibleScore}.`
                  : 'You can retry after feedback.'}
              </span>
            </li>
          </ol>
          <div className="mt-5">
            <ProgressBar done={lessonsDone} total={allLessons.length} label="Sprint lessons finished" />
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            {!lessonsComplete && nextLesson ? (
              <Link href={`/dss/module/${nextLesson.moduleId}?lesson=${nextLesson.id}`} className={btnPrimary}>
                Continue lessons: {nextLesson.title} <ArrowRight size={18} />
              </Link>
            ) : capstone ? (
              <Link href={`/dss/roleplay/briefing/${capstone.id}`} className={btnPrimary}>
                {guidedDone ? 'Open exam briefing & scored attempt' : 'Start guided exam practice'}
                <ArrowRight size={18} />
              </Link>
            ) : (
              <p className="text-student-body">The exam chat is being prepared. Continue your lessons meanwhile.</p>
            )}
            {credential && (
              <Link href="/dss/certificates" className={btnQuiet}>See my certificate</Link>
            )}
          </div>
          {passedEval && !credential && (
            <p className="mt-4 rounded-xl bg-student-success-soft p-4 font-medium text-student-success">
              You passed the exam. A teacher reviews it and issues your certificate — check “My
              certificate” for it. If it takes more than a few days, ask for help.
            </p>
          )}
        </Card>

        <Card>
          <h2 className="text-xl font-bold text-student-navy">The 8 skills the exam checks</h2>
          <ul className="mt-3 space-y-2">
            {Object.values(PLAIN_CRITERIA).map((skill) => (
              <li key={skill.key} className="text-student-body">
                <strong className="text-student-navy">{skill.name}.</strong> {skill.whatGoodLooksLike}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-student-muted">
            Each skill is worth 2 points. Honest boundaries score well: refusing a sale that is
            not a fit can pass. Invented promises do not.
          </p>
        </Card>
      </div>
    </StudentPage>
  );
}
