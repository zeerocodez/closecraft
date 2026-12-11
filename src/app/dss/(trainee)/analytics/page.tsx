import React from 'react';
import Link from 'next/link';
import { ArrowRight, TrendingUp } from 'lucide-react';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { studentProgressIds, GUIDED_MODE } from '@/lib/dss/teach-first';
import { honestDrillCounters, plainCriterion, scoreSentence } from '@/lib/dss/student-copy';
import { StudentPage, Card, ProgressBar, btnPrimary } from '../student-ui';

export const metadata = {
  title: 'My progress | Digital Sales School',
  description: 'Your real lessons, practice scores and skill growth — nothing invented.',
};

/** Real progress only (11 Dec 2026 rebuild): no fake 0% dashboards. */
export default async function AnalyticsPage() {
  const session = await auth();
  if (!session?.user?.id) {
    return (
      <StudentPage>
        <Card>
          <h1 className="text-2xl font-bold text-student-navy">Please sign in again</h1>
          <Link href="/login" className={`${btnPrimary} mt-5`}>Sign in</Link>
        </Card>
      </StudentPage>
    );
  }
  const userId = session.user.id;

  const progressIds = await studentProgressIds(db, userId);
  const [lessonsDone, sessions] = await Promise.all([
    db.lessonProgress.count({
      where: { studentId: { in: progressIds }, status: 'COMPLETED' },
    }),
    (db as any).practiceSession.findMany({
      where: { userId },
      include: {
        scenario: { select: { title: true } },
        evaluations: {
          orderBy: { evaluationVersion: 'desc' },
          include: { criterionScores: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
  ]);
  const counters = honestDrillCounters(sessions);
  const scoredEvals = sessions
    .filter((s: any) => s.mode !== GUIDED_MODE)
    .flatMap((s: any) =>
      (s.evaluations || [])
        .filter((e: any) => (e.state || 'COMPLETED') === 'COMPLETED')
        .map((e: any) => ({ ...e, scenarioTitle: s.scenario?.title })),
    );

  // Average per skill across scored attempts (real data only).
  const skillTotals = new Map<string, { sum: number; count: number }>();
  for (const ev of scoredEvals) {
    for (const cs of ev.criterionScores || []) {
      if (cs.score === null || cs.score === undefined) continue;
      const entry = skillTotals.get(cs.criterionKey) || { sum: 0, count: 0 };
      entry.sum += cs.score;
      entry.count += 1;
      skillTotals.set(cs.criterionKey, entry);
    }
  }
  const skills = Array.from(skillTotals.entries())
    .map(([key, v]) => ({ key, average: v.sum / v.count, count: v.count }))
    .sort((a, b) => a.average - b.average);

  return (
    <StudentPage>
      <div className="space-y-5">
        <header>
          <h1 className="flex items-center gap-2 text-3xl font-bold text-student-navy">
            <TrendingUp size={30} className="text-student-blue" /> My progress
          </h1>
          <p className="mt-2 text-student-body">
            Only real numbers from your lessons and scored chats. Guided practice is rehearsal
            and is counted separately.
          </p>
        </header>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Card>
            <p className="text-sm font-semibold text-student-muted">Lessons finished</p>
            <p className="mt-1 text-3xl font-bold text-student-navy">{lessonsDone}</p>
          </Card>
          <Card>
            <p className="text-sm font-semibold text-student-muted">Scored chats finished</p>
            <p className="mt-1 text-3xl font-bold text-student-navy">{counters.completed}</p>
            <p className="text-sm text-student-muted">{counters.passed} passed the pass mark</p>
          </Card>
          <Card>
            <p className="text-sm font-semibold text-student-muted">Guided practice done</p>
            <p className="mt-1 text-3xl font-bold text-student-navy">{counters.guided}</p>
            <p className="text-sm text-student-muted">Rehearsal with hints</p>
          </Card>
        </div>

        {scoredEvals.length === 0 ? (
          <Card>
            <h2 className="text-xl font-bold text-student-navy">No scored chats yet</h2>
            <p className="mt-2 text-student-body">
              Your skill chart appears after your first scored practice chat. The order is:
              lessons first, then guided practice, then the scored attempt.
            </p>
            <Link href="/dss/dashboard" className={`${btnPrimary} mt-4`}>
              See my next step <ArrowRight size={18} />
            </Link>
          </Card>
        ) : (
          <>
            <Card>
              <h2 className="text-xl font-bold text-student-navy">Your skills, weakest first</h2>
              <p className="mt-1 text-sm text-student-muted">
                Average across {scoredEvals.length} scored {scoredEvals.length === 1 ? 'chat' : 'chats'}.
                Each skill is out of 2.
              </p>
              <div className="mt-4 space-y-4">
                {skills.map((skill) => (
                  <div key={skill.key}>
                    <ProgressBar
                      done={Math.round(skill.average * 10)}
                      total={20}
                      label={`${plainCriterion(skill.key).name} — average ${skill.average.toFixed(1)} of 2`}
                    />
                  </div>
                ))}
              </div>
            </Card>
            <Card>
              <h2 className="text-xl font-bold text-student-navy">Scored chats</h2>
              <ul className="mt-3 divide-y divide-student-line">
                {scoredEvals.slice(0, 10).map((ev: any) => (
                  <li key={ev.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <span className="font-semibold text-student-navy">{ev.scenarioTitle}</span>
                    <span className="text-student-body">
                      {scoreSentence(ev.totalScore, ev.maxPossibleScore)}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          </>
        )}
      </div>
    </StudentPage>
  );
}
