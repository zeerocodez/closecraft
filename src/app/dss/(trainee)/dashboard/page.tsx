import React from 'react';
import Link from 'next/link';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { resolveDssOrganizationId } from '@/lib/dss/home-org';
import { 
  Sparkles, 
  BookOpen, 
  ShieldCheck, 
  Clock, 
  ArrowRight, 
  Target, 
  Award, 
  Layers, 
  CheckCircle2, 
  Lock, 
  FileText, 
  BrainCircuit,
  PlayCircle,
  ExternalLink
} from 'lucide-react';
import { SPRINT_WEEKS, DSS_SPRINT_FACTS } from '@/lib/dss/sprint-curriculum';
import { listTuitionPlansForLearner, verifyPaystackTransaction } from '@/lib/dss/tuition-plan';
import TuitionPlanCard from './TuitionPlanCard';

export const metadata = {
  title: 'DSS Student Hub | Digital Sales School',
  description: 'Track your four-week remote sales sprint, curriculum progression, and AI buyer simulation competency.',
};

export default async function DSSDashboardPage() {
  const session = await auth();
  const userId = session?.user?.id;
  const organizationId = await resolveDssOrganizationId(db as any, (session as any)?.organizationId);

  if (!organizationId || !userId) {
    return (
      <div className="p-8 text-center text-gray-400">
        Unable to load student workspace. Please sign in or contact admissions.
      </div>
    );
  }

  // 1. Fetch Student Profile and Cohort
  let studentProfile = await db.studentProfile.findFirst({
    where: { userId },
    include: {
      enrollments: {
        include: { cohort: true },
        orderBy: { enrolledAt: 'desc' }
      },
      assessmentScores: true
    }
  });

  // Auto-provision student profile if enrolled in organization but record missing
  if (!studentProfile) {
    studentProfile = await db.studentProfile.create({
      data: {
        userId,
        organizationId,
        track: 'CLOSER'
      },
      include: {
        enrollments: {
          include: { cohort: true },
          orderBy: { enrolledAt: 'desc' }
        },
        assessmentScores: true
      }
    });
  }

  const activeCohort = studentProfile.enrollments?.[0]?.cohort;

  // 1b. Tuition instalment plans for this learner (reconciled against
  // Paystack server-side). A lookup failure must never break the
  // dashboard, so it degrades to no card.
  let tuitionPlans: any[] = [];
  if (session?.user?.email) {
    try {
      tuitionPlans = await listTuitionPlansForLearner(
        db as any,
        session.user.email,
        verifyPaystackTransaction
      );
    } catch (tuitionErr) {
      console.error('[DSS Dashboard] Tuition plan lookup failed', tuitionErr);
      tuitionPlans = [];
    }
  }
  const visibleTuitionPlans = tuitionPlans.filter((p) => p.status !== 'SUPERSEDED');

  // 2. Fetch Modules & Lessons. When the student holds enrolments tied
  // to courses, scope to those courses so Sprint and Flagship modules
  // never mix into one list; otherwise fall back to the organisation's
  // published modules (pre-enrolment preview behaviour).
  const enrolledCourseIds = Array.from(
    new Set(
      (studentProfile.enrollments || [])
        .filter((e: any) => e.status === 'ACTIVE' && e.courseId)
        .map((e: any) => e.courseId as string),
    ),
  );
  const modules = await db.module.findMany({
    where:
      enrolledCourseIds.length > 0
        ? { organizationId, courseId: { in: enrolledCourseIds } }
        : { organizationId },
    include: {
      lessons: { orderBy: { orderIndex: 'asc' } }
    },
    orderBy: [{ courseId: 'asc' }, { orderIndex: 'asc' }]
  });

  // 3. Fetch Student's Lesson & Module Progress
  const lessonProgress = await db.lessonProgress.findMany({
    where: { studentId: userId }
  });
  const completedLessonIds = new Set(
    lessonProgress.filter(p => p.status === 'COMPLETED').map(p => p.lessonId)
  );

  const totalLessons = modules.reduce((acc, m) => acc + m.lessons.length, 0);
  const completedLessonsCount = completedLessonIds.size;
  const overallProgressPercent = totalLessons === 0 ? 0 : Math.round((completedLessonsCount / totalLessons) * 100);

  // 4. Identify Current Active Module & Next Incomplete Lesson
  let activeModule = null;
  let nextLesson = null;

  for (const mod of modules) {
    const incompleteLesson = mod.lessons.find(l => !completedLessonIds.has(l.id));
    if (incompleteLesson) {
      activeModule = mod;
      nextLesson = incompleteLesson;
      break;
    }
  }

  // If all completed or none found, default to first or last
  if (!activeModule && modules.length > 0) {
    activeModule = modules[modules.length - 1];
    nextLesson = activeModule.lessons[activeModule.lessons.length - 1] || null;
  }

  // 5. Fetch Recent AI Roleplay Drill Sessions
  const practiceSessions = await (db as any).practiceSession.findMany({
    where: { userId },
    include: {
      scenario: {
        select: {
          id: true,
          title: true,
          difficulty: true,
          workshopNumber: true,
          channel: true
        }
      },
      evaluations: {
        orderBy: { createdAt: 'desc' },
        take: 1
      }
    },
    orderBy: { createdAt: 'desc' },
    take: 4
  });

  const latestDrill = practiceSessions[0];
  const latestEvaluation = latestDrill?.evaluations?.[0];
  const totalDrillsCompleted = await (db as any).practiceSession.count({
    where: { userId, status: 'COMPLETED' },
  });

  const todayStr = new Intl.DateTimeFormat('en-GB', { 
    weekday: 'long', 
    day: 'numeric', 
    month: 'short' 
  }).format(new Date());

  return (
    <div className="max-w-6xl mx-auto w-full min-w-0 px-4 pt-6 pb-28 sm:px-6 md:p-10 md:pb-16 space-y-6 md:space-y-8">
      {/* 1. Header & Student Identity Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-5 md:gap-6 border-b border-white/5 pb-6">
        <div className="flex items-start sm:items-center gap-3.5 sm:gap-4 min-w-0">
          <div className="w-14 h-14 shrink-0 rounded-2xl bg-gradient-to-br from-accent-deep/30 to-brand-teal/10 border border-accent-deep/40 flex items-center justify-center text-brand-teal text-xl font-bold shadow-lg">
            {session?.user?.name?.substring(0, 2) || 'ST'}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 mb-1.5">
              <span className="text-xs text-gray-400 font-medium whitespace-nowrap">{todayStr}</span>
              <span className="text-gray-600" aria-hidden="true">•</span>
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-accent-deep/15 text-brand-teal text-[11px] leading-snug font-bold border border-accent-deep/30">
                {activeCohort?.name || 'Not enrolled yet'}
              </span>
            </div>
            <h1 className="text-2xl md:text-3xl font-bold text-white tracking-tight leading-tight">
              Welcome back, {session?.user?.name?.split(' ')[0] || 'Trainee'}
            </h1>
          </div>
        </div>

        {/* Quick Progression Pill */}
        <div className="flex items-center justify-between sm:justify-start gap-4 p-4 rounded-2xl bg-dss-panel border border-white/5 shadow-md shrink-0">
          <div className="text-left sm:text-right">
            <div className="text-xs text-gray-400 font-medium">Curriculum Completed</div>
            <div className="text-base font-bold text-white">
              {completedLessonsCount} <span className="text-xs font-normal text-gray-500">/ {totalLessons} Lessons</span>
            </div>
          </div>
          <div className="w-12 h-12 shrink-0 rounded-full border-2 border-accent-deep/40 flex items-center justify-center bg-accent-deep/10 text-xs font-bold text-brand-teal">
            {overallProgressPercent}%
          </div>
        </div>
      </div>

      {/* 1c. Tuition instalment plan(s): verified paid/balance state */}
      {visibleTuitionPlans.map((plan) => (
        <TuitionPlanCard key={plan.id} plan={plan} />
      ))}

      {/* 2. Attention Pod: "What should I do right now?" */}
      <section className="bg-gradient-to-r from-dss-card to-dss-panel border border-accent-deep/40 rounded-2xl p-5 sm:p-6 md:p-8 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-80 h-80 bg-brand-teal/5 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
          <div className="space-y-2.5 max-w-2xl min-w-0">
            <div className="inline-flex items-center gap-2 text-[10px] uppercase font-bold tracking-widest text-brand-teal bg-accent-deep/20 px-2.5 py-1 rounded-full border border-accent-deep/30">
              <PlayCircle size={13} />
              <span>Recommended Next Action</span>
            </div>

            {activeModule ? (
              <>
                <h2 className="text-2xl md:text-3xl font-bold text-white leading-tight">
                  {nextLesson?.title || activeModule.title}
                </h2>
                <p className="text-gray-400 text-sm md:text-base leading-relaxed">
                  {activeModule.description || 'Master sequential B2B sales frameworks, objection diagnosis, and buyer discovery.'}
                </p>
                <div className="flex flex-col gap-1.5 pt-2 text-xs text-gray-400 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3 sm:gap-y-1.5">
                  <span className="flex items-start gap-1.5 font-medium min-w-0">
                    <BookOpen size={14} className="text-brand-teal shrink-0 mt-0.5" />
                    <span>Module {activeModule.orderIndex + 1}: {activeModule.title}</span>
                  </span>
                  <span className="hidden sm:inline" aria-hidden="true">•</span>
                  <span className="pl-5 sm:pl-0">Lessons unlock one at a time</span>
                </div>
                <p className="text-xs text-gray-500 pt-1">
                  You have completed {completedLessonsCount} of {totalLessons} lessons. Finish this
                  lesson to move to the next one; complete every module to unlock your final AI
                  Certification Examination.
                </p>
              </>
            ) : totalLessons === 0 ? (
              <div>
                <h2 className="text-2xl font-bold text-white">
                  Your lessons are being prepared
                </h2>
                <p className="text-gray-400 text-sm mt-1">
                  No curriculum has been published to your workspace yet, so there is no lesson to
                  start. Your next step: practise with the AI Buyer while admissions finishes
                  setting up your cohort — or contact admissions if you have already paid.
                </p>
              </div>
            ) : (
              <div>
                <h2 className="text-2xl font-bold text-white">
                  All Curriculum Lessons Complete!
                </h2>
                <p className="text-gray-400 text-sm mt-1">
                  You have fulfilled all required curriculum topics. You are eligible to take your final AI Certification Examination.
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch gap-3 shrink-0 w-full lg:w-auto">
            {activeModule && (
              <Link
                href={`/dss/module/${activeModule.id}${nextLesson ? `?lesson=${nextLesson.id}` : ''}`}
                className="min-h-[52px] px-6 py-3.5 bg-brand-teal hover:bg-brand-teal-light text-dss-panel font-bold rounded-xl transition-all shadow-lg shadow-accent-deep/20 flex items-center justify-center gap-2 group text-sm whitespace-nowrap"
              >
                <span>Resume Lesson</span>
                <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
              </Link>
            )}
            <Link
              href="/dss/roleplay"
              className="min-h-[52px] px-5 py-3.5 bg-accent-deep/15 hover:bg-accent-deep/25 text-brand-teal hover:text-brand-teal-light font-bold rounded-xl border border-accent-deep/30 transition-all flex items-center justify-center gap-2 text-sm whitespace-nowrap"
            >
              <Sparkles size={16} />
              <span>AI Buyer Practice</span>
            </Link>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-6 pt-6 border-t border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-gray-400">
          <span>Overall Sprint Progress: {completedLessonsCount} of {totalLessons} topics verified</span>
          <div className="w-full sm:w-64 h-2 bg-dss-inset rounded-full overflow-hidden border border-white/5">
            <div 
              className="h-full bg-gradient-to-r from-accent-deep to-brand-teal transition-all duration-500" 
              style={{ width: `${overallProgressPercent}%` }}
            />
          </div>
        </div>
      </section>

      {/* 3. 4-Week Sprint Milestone Roadmap */}
      <section className="space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-lg font-bold text-white leading-snug">Curriculum Roadmap (4-Week Sprint)</h3>
            <p className="text-xs text-gray-400">12 practical workshops, 24 original topics, and 8-criterion competency evaluations.</p>
          </div>
          <Link href="/dss/courses" className="shrink-0 min-h-[44px] px-2 -mr-2 text-xs font-bold text-brand-teal hover:text-brand-teal-light flex items-center gap-1 whitespace-nowrap">
            <span>Explore All</span>
            <span>&rarr;</span>
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {SPRINT_WEEKS.map((week, idx) => {
            const isCompleted = overallProgressPercent >= ((idx + 1) * 25);
            const isCurrent = !isCompleted && overallProgressPercent >= (idx * 25);
            const isLocked = !isCompleted && !isCurrent;

            return (
              <div 
                key={week.weekNumber}
                className={`p-5 rounded-2xl border transition-all ${
                  isCurrent 
                    ? 'bg-dss-card border-accent-deep/60 shadow-lg shadow-accent-deep/10' 
                    : isCompleted 
                    ? 'bg-dss-panel border-white/10 opacity-90' 
                    : 'bg-dss-inset border-white/5 opacity-60'
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[10px] uppercase font-bold tracking-widest text-brand-teal">
                    Week 0{week.weekNumber}
                  </span>
                  {isCompleted ? (
                    <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                      <CheckCircle2 size={14} /> Passed
                    </span>
                  ) : isCurrent ? (
                    <span className="px-2 py-0.5 rounded-full bg-brand-teal/20 text-brand-teal text-[10px] font-bold border border-brand-teal/30">
                      Active
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-[11px] text-gray-500 font-medium">
                      <Lock size={12} /> Locked
                    </span>
                  )}
                </div>

                <h4 className="font-bold text-white text-sm mb-2 line-clamp-2">
                  {week.title}
                </h4>

                <p className="text-xs text-gray-400 line-clamp-2 mb-4 leading-relaxed">
                  {week.copy}
                </p>

                <div className="pt-3 border-t border-white/5 flex items-center justify-between text-[11px] text-gray-500">
                  <span>Workshops {week.workshops[0]}–{week.workshops[week.workshops.length - 1]}</span>
                  <span className="font-mono text-gray-400">9 hrs</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. AI Practice Studio & Competency Radar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Practice Studio Widget */}
        <div className="lg:col-span-2 bg-dss-panel border border-white/5 rounded-2xl p-5 sm:p-6 shadow-xl space-y-5 min-w-0">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="p-2 rounded-xl bg-accent-deep/20 text-brand-teal shrink-0">
                <Sparkles size={18} />
              </div>
              <div>
                <h3 className="font-bold text-white text-base">
                  Practice Studio & AI Buyer Roleplay
                </h3>
                <p className="text-xs text-gray-400">
                  Realistic buyer personas, 8-criterion rubric grading, and sentence upgrades.
                </p>
              </div>
            </div>
            <Link
              href="/dss/roleplay"
              className="shrink-0 min-h-[44px] px-2 -mr-2 text-xs font-bold text-brand-teal hover:text-brand-teal-light flex items-center gap-1 whitespace-nowrap"
            >
              <span>Launch Studio</span>
              <span>&rarr;</span>
            </Link>
          </div>

          {/* Drill Performance Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-white/5 border border-white/5">
              <div className="text-xs text-gray-400 mb-1">Drills Completed</div>
              <div className="text-2xl font-bold text-white">
                {totalDrillsCompleted}
              </div>
              <div className="text-[10px] text-gray-500 mt-1">Multi-turn AI drills</div>
            </div>

            <div className="p-4 rounded-xl bg-white/5 border border-white/5">
              <div className="text-xs text-gray-400 mb-1">Latest Rubric Score</div>
              <div className="text-2xl font-bold text-white flex items-baseline gap-1">
                {latestEvaluation ? `${latestEvaluation.totalScore}` : '--'}
                <span className="text-xs font-normal text-gray-500">/ 16 pts</span>
              </div>
              <div className="text-[10px] text-gray-500 mt-1">
                {latestEvaluation?.passedThreshold ? '✅ Met standard (12/16)' : 'Passing bar: 12/16'}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-dss-card border border-accent-deep/30">
              <div className="text-xs text-brand-teal font-semibold mb-1">Active Rubric</div>
              <div className="text-sm font-bold text-white">
                DSS 8-Criterion
              </div>
              <div className="text-[10px] text-gray-400 mt-1">Enterprise B2B Standard</div>
            </div>
          </div>

          {/* Recent Drills List */}
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-3">
              Recent Practice Scenarios
            </div>

            {practiceSessions.length === 0 ? (
              <div className="p-6 rounded-xl bg-white/[0.02] border border-white/5 text-center space-y-3">
                <p className="text-xs text-gray-400">
                  No simulations attempted yet. Launch a practice drill to sharpen your objection handling and discovery.
                </p>
                <Link
                  href="/dss/roleplay"
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-accent-deep text-white text-xs font-bold hover:bg-accent-deep-hover transition-colors"
                >
                  <Sparkles size={14} /> Start First Roleplay Drill
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-white/5">
                {practiceSessions.slice(0, 3).map((sessionItem: any) => {
                  const evalItem = sessionItem.evaluations?.[0];
                  return (
                    <div 
                      key={sessionItem.id} 
                      className="py-3 flex items-center justify-between gap-3 text-xs hover:bg-white/[0.02] px-2 rounded-lg transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 shrink-0 rounded-lg bg-white/5 flex items-center justify-center text-brand-teal font-bold">
                          {sessionItem.scenario?.workshopNumber ? `W${sessionItem.scenario.workshopNumber}` : 'RP'}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">
                            {sessionItem.scenario?.title || 'Practice Simulation'}
                          </div>
                          <div className="text-[11px] text-gray-500 truncate">
                            Channel: {sessionItem.scenario?.channel || 'WHATSAPP'} • {sessionItem.scenario?.difficulty || 'INTERMEDIATE'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                        {evalItem ? (
                          <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                            evalItem.passedThreshold 
                              ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
                              : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                          }`}>
                            {evalItem.totalScore}/16 pts
                          </span>
                        ) : (
                          <span className="text-gray-500 text-[11px]">In Progress</span>
                        )}
                        <Link
                          href={`/dss/roleplay/session/${sessionItem.id}`}
                          className="inline-flex min-h-[44px] items-center px-1 text-brand-teal hover:text-brand-teal-light font-bold whitespace-nowrap"
                        >
                          View &rarr;
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Examinations & Credential Card */}
        <div className="space-y-6">
          {/* AI Assessor Card */}
          <div className="bg-dss-panel border border-white/5 rounded-2xl p-5 sm:p-6 shadow-xl space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-white/5 text-brand-teal">
                <Award size={18} />
              </div>
              <h3 className="font-bold text-white text-base">
                Certification Exam
              </h3>
            </div>

            <p className="text-xs text-gray-400 leading-relaxed">
              Complete all 12 workshops to unlock the final 45-minute live AI-graded assessment and earn your verified DSS digital credential.
            </p>

            <div className="p-3.5 rounded-xl bg-white/5 border border-white/5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-gray-400">Eligibility Status</span>
                <span className={`font-bold ${overallProgressPercent === 100 ? 'text-emerald-400' : 'text-amber-400'}`}>
                  {overallProgressPercent === 100
                    ? 'Unlocked'
                    : `${totalLessons - completedLessonsCount} Lesson${totalLessons - completedLessonsCount === 1 ? '' : 's'} Remaining`}
                </span>
              </div>
              <div className="w-full h-1.5 bg-dss-inset rounded-full overflow-hidden">
                <div 
                  className="h-full bg-accent-deep" 
                  style={{ width: `${overallProgressPercent}%` }}
                />
              </div>
            </div>

            <Link
              href="/dss/examinations"
              className={`w-full min-h-[48px] px-4 py-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 text-center transition-all ${
                overallProgressPercent === 100
                  ? 'bg-brand-teal text-dss-panel hover:bg-brand-teal-light'
                  : 'bg-white/5 text-gray-400 hover:text-white border border-white/5'
              }`}
            >
              <span>{overallProgressPercent === 100 ? 'Take Certification Exam' : 'Check Eligibility Requirements'}</span>
              <ArrowRight size={14} />
            </Link>
          </div>

          {/* Quick Playbooks & Resources Card */}
          <div className="bg-dss-card border border-accent-deep/30 rounded-2xl p-5 sm:p-6 shadow-xl space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-accent-deep/20 text-brand-teal">
                <FileText size={18} />
              </div>
              <h3 className="font-bold text-white text-base">
                Playbooks & Vault
              </h3>
            </div>

            <p className="text-xs text-gray-400 leading-relaxed">
              Download proven B2B sales scripts, MEDDPICC qualification rubrics, and objection diagnostic frameworks.
            </p>

            <Link
              href="/dss/resources"
              className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-bold text-brand-teal hover:text-brand-teal-light transition-colors"
            >
              <span>Access Downloadable Guides</span>
              <span>&rarr;</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
