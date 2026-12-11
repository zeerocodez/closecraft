import React from 'react';
import Link from 'next/link';
import { 
  ArrowLeft, 
  BookOpen, 
  CheckCircle, 
  Lock, 
  PlayCircle, 
  ShieldCheck, 
  Sparkles,
  Download,
  Clock,
  Layers
} from 'lucide-react';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import WatchBlock from './WatchBlock';
import ModuleLayoutClient from './ModuleLayoutClient';
import LessonBody from './LessonBody';

export default async function ModulePage({
  params,
  searchParams
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lesson?: string }>;
}) {
  const { id } = await params;
  const { lesson: requestedLessonId } = await searchParams;
  const session = await auth();
  if (!session?.user) redirect('/login');

  const studentId = session.user.id || '';

  const moduleData = await db.module.findUnique({
    where: { id },
    include: { 
      lessons: { orderBy: { orderIndex: 'asc' } },
      progress: { where: { studentId } }
    }
  });

  if (!moduleData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas text-white">
        Module not found.
      </div>
    );
  }
  
  // Fetch lesson progress
  const lessonProgress = await db.lessonProgress.findMany({
    where: { studentId, lesson: { moduleId: moduleData.id } }
  });
  
  const completedLessonIds = new Set(lessonProgress.filter(p => p.status === 'COMPLETED').map(p => p.lessonId));
  
  const totalLessons = moduleData.lessons.length;
  const completedCount = completedLessonIds.size;
  const progressPercent = totalLessons === 0 ? 0 : Math.round((completedCount / totalLessons) * 100);

  // Map module to DSS workshop scenario (1 to 12)
  const workshopNum = (moduleData.orderIndex % 12) + 1;
  const matchingScenario = (await (db as any).practiceScenario.findFirst({
    where: { workshopNumber: workshopNum },
    select: { id: true, title: true, slug: true, workshopNumber: true, difficulty: true }
  })) || (await (db as any).practiceScenario.findFirst({
    select: { id: true, title: true, slug: true, workshopNumber: true, difficulty: true }
  }));

  // Track student's demonstrated competence on this skill
  const practiceAttempt = matchingScenario ? await (db as any).practiceSession.findFirst({
    where: {
      userId: studentId,
      scenarioId: matchingScenario.id,
    },
    include: {
      evaluations: {
        orderBy: { createdAt: 'desc' },
        take: 1
      }
    },
    orderBy: { createdAt: 'desc' }
  }) : null;
  const latestEvaluation = practiceAttempt?.evaluations?.[0];
  
  // Determine current lesson
  let activeLessonIndex = 0;
  if (requestedLessonId) {
    activeLessonIndex = moduleData.lessons.findIndex(l => l.id === requestedLessonId);
    if (activeLessonIndex === -1) activeLessonIndex = 0;
  } else {
    // Find first incomplete
    activeLessonIndex = moduleData.lessons.findIndex(l => !completedLessonIds.has(l.id));
    if (activeLessonIndex === -1 && totalLessons > 0) activeLessonIndex = totalLessons - 1;
    if (activeLessonIndex === -1) activeLessonIndex = 0;
  }
  
  const activeLesson = moduleData.lessons[activeLessonIndex];
  
  // Server Action to complete lesson
  async function completeLesson(formData: FormData) {
    'use server';
    const session = await auth();
    if (!session?.user?.id) return;
    const lessonId = formData.get('lessonId') as string;
    const moduleId = formData.get('moduleId') as string;
    
    await db.lessonProgress.upsert({
      where: {
        studentId_lessonId: { studentId: session.user.id, lessonId }
      },
      update: { status: 'COMPLETED', completedAt: new Date() },
      create: {
        studentId: session.user.id,
        lessonId,
        status: 'COMPLETED',
        completedAt: new Date()
      }
    });
    
    // Check if module is complete
    const lessonCount = await db.lesson.count({ where: { moduleId } });
    const compCount = await db.lessonProgress.count({ 
      where: { studentId: session.user.id, lesson: { moduleId }, status: 'COMPLETED' }
    });
    
    if (compCount >= lessonCount) {
      await db.moduleProgress.upsert({
        where: { studentId_moduleId: { studentId: session.user.id, moduleId } },
        update: { status: 'COMPLETED', completedAt: new Date() },
        create: {
          studentId: session.user.id,
          moduleId,
          status: 'COMPLETED',
          completedAt: new Date()
        }
      });
    }
    
    revalidatePath(`/dss/module/${moduleId}`);
  }

  return (
    <div className="min-h-screen bg-canvas flex flex-col font-sans">
      {/* Top Nav */}
      <header className="sticky top-0 z-40 bg-canvas/95 backdrop-blur-xl border-b border-white/5 min-h-16 flex items-center px-4 sm:px-6 py-2">
        <div className="w-full max-w-[1440px] mx-auto flex items-center justify-between gap-3 min-w-0">
          <Link 
            href="/dss/dashboard" 
            className="flex shrink-0 min-h-[44px] items-center gap-1.5 sm:gap-2 text-gray-400 hover:text-white transition-colors font-bold text-xs uppercase tracking-wider whitespace-nowrap"
          >
            <ArrowLeft size={16} /> Back to dashboard
          </Link>
          <div className="flex flex-1 min-w-0 items-center justify-center gap-1.5 sm:gap-2 font-bold text-white text-sm sm:text-base md:text-lg">
            <span className="shrink-0 whitespace-nowrap">Module {moduleData.orderIndex + 1}:</span>
            <span className="text-brand-teal truncate">{moduleData.title}</span>
          </div>
          <div className="w-9 h-9 shrink-0 rounded-full bg-accent-deep/20 border border-accent-deep/30 flex items-center justify-center text-brand-teal font-bold text-xs uppercase shadow-lg">
            {session.user.name?.substring(0, 2) || 'ST'}
          </div>
        </div>
      </header>

      <ModuleLayoutClient
        progressSummary={`${completedCount} of ${totalLessons} lessons done · ${progressPercent}%`}
        sidebar={
          <>
          <div className="p-4 sm:p-6 border-b border-white/5">
            <div className="text-[10px] font-bold uppercase tracking-widest text-brand-teal mb-3">
              Curriculum Progress
            </div>
            <div className="w-full h-1.5 bg-dss-panel rounded-full overflow-hidden mb-3 border border-white/5">
              <div 
                className="h-full bg-gradient-to-r from-accent-deep to-brand-teal transition-all duration-500" 
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <div className="text-xs text-gray-400 font-medium flex justify-between">
              <span>{completedCount} of {totalLessons} Lessons</span>
              <span className="font-bold text-brand-teal">{progressPercent}%</span>
            </div>
          </div>
          
          <div className="flex-1 p-4 space-y-1.5">
            {moduleData.lessons.map((lesson, index) => {
              const isCompleted = completedLessonIds.has(lesson.id);
              // Lesson N is unlocked if Lesson N-1 is completed
              const isLocked = index > 0 && !completedLessonIds.has(moduleData.lessons[index-1].id);
              const isActive = index === activeLessonIndex;

              return (
                <Link 
                  key={lesson.id} 
                  href={isLocked ? '#' : `/dss/module/${moduleData.id}?lesson=${lesson.id}`}
                  className={`w-full min-h-[52px] text-left p-3.5 rounded-xl flex gap-3 items-start transition-all ${
                    isActive 
                      ? 'bg-accent-deep/15 border border-accent-deep/40 shadow-lg shadow-accent-deep/10' 
                      : isLocked 
                      ? 'opacity-40 cursor-not-allowed border border-transparent' 
                      : 'hover:bg-white/5 border border-transparent'
                  }`}
                >
                  <div className={`mt-0.5 shrink-0 ${
                    isActive ? 'text-brand-teal' : isCompleted ? 'text-emerald-400' : 'text-gray-500'
                  }`}>
                    {isCompleted && !isActive ? (
                      <CheckCircle size={16} />
                    ) : isLocked ? (
                      <Lock size={16} />
                    ) : (
                      <PlayCircle size={16} className={isActive ? "fill-accent-deep/20" : ""} />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className={`text-xs md:text-sm font-bold truncate ${
                      isActive || isCompleted ? 'text-white' : 'text-gray-400'
                    }`}>
                      {index + 1}. {lesson.title}
                    </div>
                    <div className={`text-[11px] mt-0.5 font-medium ${
                      isActive ? 'text-brand-teal' : isLocked ? 'text-gray-600' : isCompleted ? 'text-emerald-400' : 'text-gray-500'
                    }`}>
                      {isActive ? 'You are on this lesson' : isLocked ? 'Locked — finish the lesson before it first' : isCompleted ? 'Completed' : 'Ready'}
                    </div>
                  </div>
                </Link>
              );
            })}

            {/* Assessment / Roleplay Lock */}
            <div className="mt-6 pt-4 border-t border-white/5">
              <Link 
                href={progressPercent === 100 ? "/dss/roleplay" : "#"} 
                className={`w-full min-h-[52px] text-left p-3.5 rounded-xl flex gap-3 items-start ${
                  progressPercent === 100 
                    ? 'bg-brand-teal/10 border border-brand-teal/30 hover:bg-brand-teal/20' 
                    : 'opacity-40 cursor-not-allowed border border-transparent'
                }`}
              >
                <div className={`mt-0.5 shrink-0 ${progressPercent === 100 ? 'text-brand-teal' : 'text-gray-500'}`}>
                  {progressPercent === 100 ? <ShieldCheck size={18} /> : <Lock size={18} />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className={`text-xs md:text-sm font-bold ${progressPercent === 100 ? 'text-white' : 'text-gray-400'}`}>
                    Module Assessment
                  </div>
                  <div className={`text-[11px] mt-0.5 ${progressPercent === 100 ? 'text-brand-teal' : 'text-gray-500'}`}>
                    {progressPercent === 100 ? 'Unlocked — start your AI practice' : 'Finish all lessons above to unlock this'}
                  </div>
                </div>
              </Link>
            </div>
          </div>
          </>
        }
        content={
          <>
          {activeLesson ? (
            <>
              {/* Video Player Container */}
              <div className="w-full aspect-video max-h-[500px] bg-black flex items-center justify-center relative border-b border-white/5 shadow-2xl">
                <div
                  className="bg-dot-grid-sm pointer-events-none absolute inset-0 opacity-20"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-canvas via-canvas/40 to-transparent flex flex-col justify-end p-4 sm:p-6 md:p-10 z-10">
                  <div className="text-[10px] uppercase font-bold tracking-widest text-brand-teal mb-1 drop-shadow-md">
                    Lesson {activeLessonIndex + 1}
                  </div>
                  <div className="text-white font-bold text-xl leading-tight sm:text-2xl md:text-3xl drop-shadow-lg line-clamp-2 max-w-3xl">
                    {activeLesson.title}
                  </div>
                </div>

                {/* Big Center Play Overlay */}
                <div className="relative -mt-10 sm:-mt-6 md:mt-0 w-14 h-14 shrink-0 sm:w-16 sm:h-16 md:w-20 md:h-20 rounded-full bg-accent-deep/80 backdrop-blur-sm flex items-center justify-center cursor-pointer hover:bg-accent-deep transition-all hover:scale-105 shadow-[0_0_30px_rgba(36,130,119,0.5)] z-20 border border-brand-teal/30">
                  <PlayCircle className="text-white" size={36} fill="rgba(69, 191, 174, 0.2)" />
                </div>
              </div>

              {/* Transcript & Materials */}
              <div className="flex-1 bg-canvas px-4 pt-6 pb-28 sm:p-6 sm:pb-28 md:p-10 md:pb-16">
                <div className="max-w-4xl mx-auto space-y-6 md:space-y-8 min-w-0">
                  {/* Action Bar */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/5 pb-6">
                    <div>
                      <h2 className="font-bold text-xl text-white">Lesson Overview</h2>
                      <p className="text-gray-400 text-xs">Instructor: Zeerocodes DSS Faculty</p>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 w-full sm:w-auto">
                      {matchingScenario && (
                        <Link
                          href={`/dss/roleplay?scenarioId=${matchingScenario.id}&lessonId=${activeLesson.id}&moduleId=${moduleData.id}`}
                          className={`min-h-[48px] w-full sm:w-auto px-4 py-2.5 font-bold rounded-xl shadow-lg flex items-center justify-center gap-2 text-center transition-all text-xs ${
                            latestEvaluation?.passedThreshold
                              ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25'
                              : latestEvaluation
                              ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30 hover:bg-amber-500/25'
                              : 'bg-accent-deep text-white hover:bg-accent-deep-hover shadow-accent-deep/20'
                          }`}
                          title="Practice this skill with realistic AI buyer simulation"
                        >
                          <Sparkles size={15} className="text-brand-teal" />
                          <span>
                            {latestEvaluation?.passedThreshold
                              ? `Demonstrated Competence (${latestEvaluation.totalScore}/16 pts)`
                              : latestEvaluation
                              ? `Retry Practice (${latestEvaluation.totalScore}/16 pts)`
                              : 'Practise this skill'}
                          </span>
                        </Link>
                      )}

                      <form action={completeLesson} className="w-full sm:w-auto">
                        <input type="hidden" name="lessonId" value={activeLesson.id} />
                        <input type="hidden" name="moduleId" value={moduleData.id} />
                        <button 
                          type="submit" 
                          disabled={completedLessonIds.has(activeLesson.id)}
                          className={`min-h-[48px] w-full sm:w-auto px-6 py-2.5 font-bold rounded-xl shadow-lg flex items-center justify-center gap-2 whitespace-nowrap transition-all text-xs ${
                            completedLessonIds.has(activeLesson.id) 
                              ? 'bg-white/5 text-brand-teal cursor-default border border-white/5' 
                              : 'bg-brand-teal text-dss-panel hover:bg-brand-teal-light'
                          }`}
                        >
                          <CheckCircle size={15} /> 
                          {completedLessonIds.has(activeLesson.id) ? 'Completed' : 'Mark as Complete'}
                        </button>
                      </form>
                    </div>
                  </div>

                  {/* Watch Block: curated videos for this workshop */}
                  <WatchBlock workshopNumber={workshopNum} />

                  {/* Transcript Content */}
                  <div className="prose prose-invert prose-sm md:prose-base max-w-none text-gray-300 font-sans leading-relaxed">
                    {activeLesson.transcript ? (
                      <LessonBody body={activeLesson.transcript} />
                    ) : (
                      <p>
                        This lesson text is being prepared. Use the Watch videos above, then do
                        the practice for this lesson.
                      </p>
                    )}
                  </div>

                  {/* Attached Materials Card */}
                  <div className="p-5 sm:p-6 bg-dss-card rounded-2xl border border-accent-deep/20 shadow-xl space-y-4">
                    <h4 className="font-bold text-white flex items-center gap-2 text-sm md:text-base">
                      <BookOpen size={18} className="text-brand-teal" /> Attached Playbooks & Guides
                    </h4>

                    <a
                      href="/dss-sprint-study-guide.md"
                      download
                      className="inline-flex items-center gap-3 p-3.5 bg-white/5 hover:bg-white/10 rounded-xl transition-colors border border-white/5 text-xs font-bold text-brand-teal"
                    >
                      <Download size={16} />
                      <span>Download the Sprint Study Guide (all 24 lessons)</span>
                    </a>

                    {activeLesson.contentUrl ? (
                      <a 
                        href={activeLesson.contentUrl} 
                        target="_blank"
                        rel="noreferrer"
                        className="flex min-h-[48px] items-center gap-3 p-3.5 bg-white/5 hover:bg-white/10 rounded-xl transition-colors border border-white/5 text-xs font-bold text-brand-teal"
                      >
                        <Download size={16} className="shrink-0" />
                        <span>Download Playbook / PDF Reference Guide</span>
                      </a>
                    ) : (
                      <div className="text-xs text-gray-500 font-medium">
                        No supplementary attachments required for this lesson.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-gray-500">
              No lessons available in this module.
            </div>
          )}
          </>
        }
      />
    </div>
  );
}
