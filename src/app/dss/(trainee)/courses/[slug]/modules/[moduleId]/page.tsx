import React from 'react';
import Link from 'next/link';
import { BookOpen, CheckCircle, Lock, ShieldCheck, Sparkles, ArrowLeft } from 'lucide-react';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import LaunchDrillButton from '@/components/practice/LaunchDrillButton';
import { Logo } from '@/components/ui/Logo';
import { canAccessCourse } from '@/lib/dss/course-access';

export default async function ModuleAssessmentPage({
  params,
}: {
  params: Promise<{ slug?: string; moduleId: string }>;
}) {
  const { moduleId } = await params;
  const session = await auth();
  if (!session?.user) redirect('/login');

  const studentId = session.user.id;

  const moduleData = await db.module.findUnique({
    where: { id: moduleId },
    include: {
      lessons: { orderBy: { orderIndex: 'asc' } },
      progress: { where: { studentId } },
      course: true,
    },
  });

  // Access follows enrolment (admins keep oversight access).
  const allowed = moduleData?.courseId
    ? await canAccessCourse(db as any, {
        userId: studentId,
        courseId: moduleData.courseId,
        organizationId: moduleData.organizationId,
      })
    : false;
  if (!moduleData || !allowed) {
    return (
      <div className="max-w-3xl mx-auto w-full px-4 pb-28 pt-8 sm:px-6 md:pt-12">
        <div className="rounded-2xl border border-student-line bg-student-surface p-6">
          <h1 className="text-2xl font-bold text-student-navy">These lessons are not on your account</h1>
          <p className="mt-2 text-student-body">
            Lessons and practice chats open with enrolment in that programme. Your own
            lessons are on your student home.
          </p>
          <Link href="/dss/dashboard" className="mt-5 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-student-navy px-5 py-2 font-bold text-white hover:bg-student-blue">
            Go to my home page <ArrowLeft size={16} />
          </Link>
        </div>
      </div>
    );
  }
  if (moduleData.course?.slug === 'dss-starter') {
    return (
      <div className="max-w-3xl mx-auto w-full px-4 pb-28 pt-8 sm:px-6 md:pt-12">
        <div className="rounded-2xl border border-student-line bg-student-surface p-6">
          <h1 className="text-2xl font-bold text-student-navy">Your Starter practice chats</h1>
          <p className="mt-2 text-student-body">
            Starter practice is guided coaching with feedback — no scored exam. Your three
            beginner chats live in Practice chats and open after Lessons 1–5.
          </p>
          <Link href="/dss/roleplay" className="mt-5 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-student-navy px-5 py-2 font-bold text-white hover:bg-student-blue">
            Open practice chats
          </Link>
        </div>
      </div>
    );
  }

  // Workshop number mapped from module
  const workshopNum = moduleData ? (moduleData.orderIndex % 12) + 1 : 4;
  const scenario = await (db as any).practiceScenario.findFirst({
    where: { workshopNumber: workshopNum },
  }) || await (db as any).practiceScenario.findFirst();

  // Find recent attempt on this scenario
  const recentSession = scenario ? await (db as any).practiceSession.findFirst({
    where: {
      userId: studentId,
      scenarioId: scenario.id,
    },
    include: {
      evaluations: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        include: { criterionScores: true },
      },
    },
    orderBy: { createdAt: 'desc' },
  }) : null;

  const latestEval = recentSession?.evaluations?.[0];

  return (
    <div className="max-w-6xl mx-auto w-full px-4 pb-28 pt-8 sm:px-6 md:pt-12 relative space-y-8">
      <div>
        <Link 
          href={moduleData?.course?.slug ? `/dss/courses/${moduleData.course.slug}` : '/dss/courses'} 
          className="text-student-blue hover:text-student-blue text-sm font-bold flex items-center gap-2 mb-6 transition-colors"
        >
          <ArrowLeft size={16} /> Back to Course Curriculum
        </Link>
        <div className="inline-flex items-center gap-2 text-[10px] uppercase font-bold tracking-widest text-student-blue bg-student-blue-soft px-3 py-1.5 rounded-full border border-student-line mb-4">
          <BookOpen size={14} /> Module Assessment • Workshop {workshopNum}
        </div>
        <h1 className="text-4xl md:text-5xl font-bold text-student-navy tracking-tight mb-4">
          {scenario?.title || 'Objection Handling Roleplay Simulation'}
        </h1>
        <p className="text-student-muted text-lg max-w-2xl leading-relaxed">
          {scenario?.studentBrief || 'Demonstrate practical competence in multi-turn sales simulation. Evaluated on the 8-criterion DSS rubric before unlocking advanced modules.'}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Col: Live Simulation Launch Hub */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-student-surface border border-student-line rounded-2xl p-8 shadow-[0_1px_2px_rgba(10,46,110,0.06)] relative overflow-hidden flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-4 border-b border-student-line">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-student-navy/20 flex items-center justify-center text-student-blue">
                    <Sparkles size={24} />
                  </div>
                  <div>
                    <h3 className="text-student-navy font-bold text-lg">
                      Buyer Persona: {scenario?.buyerPersona?.name || 'Prospect'}
                    </h3>
                    <span className="text-xs text-student-muted">
                      {scenario?.buyerPersona?.title || 'Decision Maker'} • {scenario?.buyerPersona?.company || 'Enterprise'}
                    </span>
                  </div>
                </div>
                <div className="px-3 py-1 bg-student-blue-soft text-student-blue border border-student-line text-xs font-bold uppercase tracking-wider rounded-md">
                  Active Simulation Engine
                </div>
              </div>

              <div className="p-4 rounded-xl bg-student-raised border border-student-line space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-student-blue">Before you practise</div>
                <p className="text-sm text-student-body leading-relaxed">
                  {scenario?.studentBrief || 'Handle customer objections effectively without unapproved discounts.'}
                </p>
              </div>

              {latestEval && (
                <div className="p-4 rounded-xl bg-student-raised border border-student-line flex items-center justify-between">
                  <div>
                    <div className="text-xs text-student-muted">Your latest score:</div>
                    <div className={`text-xl font-bold font-mono ${latestEval.passed ? 'text-student-blue' : 'text-student-warn'}`}>
                      {latestEval.totalScore}/16 pts ({latestEval.passed ? 'PASSED' : 'NEEDS PRACTICE'})
                    </div>
                  </div>
                  <Link
                    href={`/dss/roleplay/review/${recentSession.id}`}
                    className="px-4 py-2 rounded-xl bg-student-raised hover:bg-white/15 text-xs text-student-navy font-bold transition-colors"
                  >
                    View Rubric Breakdown &rarr;
                  </Link>
                </div>
              )}
            </div>

            <div className="pt-8 border-t border-student-line mt-6 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-xs text-student-muted">
                <Logo variant="icon" size="xs" />
                <span>Digital Sales School practice</span>
              </div>

              {scenario && (
                <LaunchDrillButton
                  scenarioId={scenario.id}
                  assignmentId={moduleId}
                  lessonId={moduleData?.lessons?.[0]?.id}
                  moduleId={moduleId}
                  variant="dss"
                  label={latestEval ? 'Practise Drill Again' : 'Start Live Roleplay Drill'}
                  className="px-6 py-3 text-sm font-bold w-full sm:w-auto"
                />
              )}
            </div>
          </div>
        </div>

        {/* Right Col: Rubric & Criteria */}
        <div className="space-y-6">
          <div className="bg-student-surface border border-student-line rounded-2xl p-6 shadow-[0_1px_2px_rgba(10,46,110,0.06)] relative overflow-hidden">
            <h3 className="text-student-navy font-bold text-xl mb-4">Skills this practice checks</h3>
            <ul className="space-y-3">
              <li className="flex items-start gap-3 text-sm text-student-body">
                <CheckCircle size={18} className="text-student-blue shrink-0 mt-0.5" />
                <span>Discovery & Needs Diagnosis before prescribing offer.</span>
              </li>
              <li className="flex items-start gap-3 text-sm text-student-body">
                <CheckCircle size={18} className="text-student-blue shrink-0 mt-0.5" />
                <span>Follow approved PAS (Problem-Agitate-Solve) structure.</span>
              </li>
              <li className="flex items-start gap-3 text-sm text-student-body">
                <CheckCircle size={18} className="text-student-blue shrink-0 mt-0.5" />
                <span>Commercial Guardrails: Never invent prices or grant unauthorized terms.</span>
              </li>
              <li className="flex items-start gap-3 text-sm text-student-body">
                <CheckCircle size={18} className="text-student-blue shrink-0 mt-0.5" />
                <span>Next-Step Progression: Concrete commitment with clear scheduled time.</span>
              </li>
            </ul>
          </div>

          <div className="bg-student-surface border border-student-line rounded-2xl p-6 shadow-[0_1px_2px_rgba(10,46,110,0.06)] text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-student-success-soft border border-emerald-500/20 text-student-success flex items-center justify-center mx-auto">
              <ShieldCheck size={24} />
            </div>
            <h4 className="text-student-navy font-bold text-sm">Evidence-Based Certification</h4>
            <p className="text-xs text-student-muted leading-relaxed">
              Every turn is archived server-side. Faculty review assesses verbatim evidence quotes from your practice session.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
