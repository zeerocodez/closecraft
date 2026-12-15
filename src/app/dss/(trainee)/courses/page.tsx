import React from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen, CheckCircle2, Lock } from 'lucide-react';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { resolveDssOrganizationId } from '@/lib/dss/home-org';
import { studentProgressIds } from '@/lib/dss/teach-first';
import { StudentPage, Card, ProgressBar, btnPrimary } from '../student-ui';

export const metadata = {
  title: 'My lessons | Digital Sales School',
  description: 'Your courses, workshops and lessons in order.',
};

/** My lessons (11 Dec 2026 rebuild): enrolled courses, real progress,
 * lessons unlock one at a time, next step always obvious. */
export default async function CoursesPage() {
  const session = await auth();
  const organizationId = await resolveDssOrganizationId(db as any, (session as any)?.organizationId);
  if (!organizationId || !session?.user?.id) {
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
  const userId = session.user.id;
  const profile = await db.studentProfile.findFirst({
    where: { userId },
    include: { enrollments: true },
  });
  const enrolledCourseIds = Array.from(
    new Set(
      (profile?.enrollments || [])
        .filter((e: any) => e.status === 'ACTIVE' && e.courseId)
        .map((e: any) => e.courseId as string),
    ),
  );

  // Access follows enrolment only: no enrolment = no courses, never
  // every course in the organisation (15 Dec 2026 audit fix).
  const courses = enrolledCourseIds.length === 0 ? [] : await db.course.findMany({
    where: { organizationId, id: { in: enrolledCourseIds } },
    include: {
      modules: {
        include: { lessons: { orderBy: { orderIndex: 'asc' } } },
        orderBy: { orderIndex: 'asc' },
      },
    },
    orderBy: { createdAt: 'asc' },
  });

  const progressIds = await studentProgressIds(db, userId);
  const progress = await db.lessonProgress.findMany({
    where: { studentId: { in: progressIds }, status: 'COMPLETED' },
    select: { lessonId: true },
  });
  const completedIds = new Set(progress.map((p) => p.lessonId));

  return (
    <StudentPage>
      <div className="space-y-6">
        <header>
          <h1 className="flex items-center gap-2 text-3xl font-bold text-student-navy">
            <BookOpen size={30} className="text-student-blue" /> My lessons
          </h1>
          <p className="mt-2 max-w-2xl text-student-body">
            Learn first, then practise. Lessons unlock one at a time, and finishing a
            workshop’s lessons unlocks its practice chat.
          </p>
        </header>

        {courses.length === 0 ? (
          <Card>
            <h2 className="text-xl font-bold text-student-navy">No course on your account yet</h2>
            <p className="mt-2 text-student-body">
              You are not enrolled in a DSS course yet, so there are no lessons to open.
              Choose a programme to start — Starter is the gentle first step — or, if you
              have already paid, contact admissions and we will switch your lessons on.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link href="/dss" className={btnPrimary}>See programmes</Link>
              <Link href="/dss/ask" className={btnPrimary}>Ask admissions</Link>
            </div>
          </Card>
        ) : (
          courses.map((course) => {
            const lessons = course.modules.flatMap((m) => m.lessons);
            const done = lessons.filter((l) => completedIds.has(l.id)).length;
            const isEnrolled = enrolledCourseIds.includes(course.id);
            return (
              <Card key={course.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-bold text-student-navy">{course.title}</h2>
                    <p className="mt-1 text-sm text-student-muted">
                      {course.slug === 'dss-starter'
                        ? `${lessons.length} self-paced lessons`
                        : `${course.modules.length} workshops · ${lessons.length} lessons`}
                      {isEnrolled ? ' · You are enrolled' : ''}
                    </p>
                  </div>
                </div>
                <div className="mt-4">
                  <ProgressBar done={done} total={lessons.length} label="Lessons finished" />
                </div>
                <ol className="mt-5 space-y-2">
                  {course.modules.map((mod, mi) => {
                    const modDone = mod.lessons.filter((l) => completedIds.has(l.id)).length;
                    const modComplete = mod.lessons.length > 0 && modDone >= mod.lessons.length;
                    const firstOpen = mod.lessons.find((l) => !completedIds.has(l.id));
                    const previousComplete =
                      mi === 0 ||
                      course.modules[mi - 1].lessons.every((l) => completedIds.has(l.id));
                    return (
                      <li
                        key={mod.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-student-line p-4"
                      >
                        <span className="min-w-0">
                          <span className="flex items-center gap-2 font-bold text-student-navy">
                            {modComplete ? (
                              <CheckCircle2 size={20} className="shrink-0 text-student-success" />
                            ) : !previousComplete ? (
                              <Lock size={20} className="shrink-0 text-student-muted" />
                            ) : (
                              <BookOpen size={20} className="shrink-0 text-student-blue" />
                            )}
                            {course.slug === 'dss-starter' ? mod.title : `Workshop ${mi + 1}: ${mod.title}`}
                          </span>
                          <span className="mt-0.5 block text-sm text-student-muted">
                            {modDone} of {mod.lessons.length} lessons done
                            {!previousComplete
                              ? ` — finish the previous ${course.slug === 'dss-starter' ? 'lessons' : `Workshop ${mi}`} first`
                              : modComplete
                                ? ' — practice chat unlocked'
                                : firstOpen
                                  ? ` — next: “${firstOpen.title}”`
                                  : ''}
                          </span>
                        </span>
                        {previousComplete && (
                          <Link
                            href={`/dss/module/${mod.id}${firstOpen ? `?lesson=${firstOpen.id}` : ''}`}
                            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-student-navy px-4 py-2 font-bold text-white hover:bg-student-blue"
                          >
                            {modComplete ? 'Read again' : modDone > 0 ? 'Continue' : 'Start'}
                            <ArrowRight size={16} />
                          </Link>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </Card>
            );
          })
        )}
      </div>
    </StudentPage>
  );
}
