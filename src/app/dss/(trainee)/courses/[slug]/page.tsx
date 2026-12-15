import React from 'react';
import Link from 'next/link';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { resolveDssOrganizationId } from '@/lib/dss/home-org';
import { BookOpen, ShieldCheck, Clock, ArrowRight, ChevronLeft, Lock, CheckCircle2, Sparkles } from 'lucide-react';
import { notFound } from 'next/navigation';
import { canAccessCourse } from '@/lib/dss/course-access';
import { studentProgressIds } from '@/lib/dss/teach-first';

export default async function CourseDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const session = await auth();
  const organizationId = await resolveDssOrganizationId(db as any, (session as any)?.organizationId);
  const studentId = session?.user?.id || '';

  if (!organizationId) {
    return <div className="p-8 text-center text-student-muted">We could not load this page. Go back to your home page, or ask for help.</div>;
  }

  const course = await db.course.findUnique({
    where: { slug },
    include: {
      modules: {
        include: {
          lessons: { orderBy: { orderIndex: 'asc' } },
          progress: {
            where: { studentId: { in: await studentProgressIds(db as any, studentId) } }
          }
        },
        orderBy: { orderIndex: 'asc' }
      }
    }
  });

  if (!course || course.organizationId !== organizationId) {
    return notFound();
  }

  // Access follows enrolment (admins keep oversight access). An
  // unenrolled account sees an honest locked state, never the
  // curriculum of a course it has not bought.
  const allowed = studentId
    ? await canAccessCourse(db as any, {
        userId: studentId,
        courseId: course.id,
        organizationId: course.organizationId,
      })
    : false;
  if (!allowed) {
    return (
      <div className="max-w-3xl mx-auto w-full px-4 pb-28 pt-6 sm:px-6 md:pt-10">
        <div className="rounded-2xl border border-student-line bg-student-surface p-6 shadow-[0_1px_2px_rgba(10,46,110,0.06)]">
          <h1 className="text-2xl font-bold text-student-navy">This course is not on your account</h1>
          <p className="mt-2 text-student-body">
            Lessons open with enrolment in that programme. See the programmes to start —
            Starter is the gentle first step — or, if you have already paid for this course,
            contact admissions and we will switch it on.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/dss" className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-student-navy px-5 py-2 font-bold text-white hover:bg-student-blue">
              See programmes <ArrowRight size={16} />
            </Link>
            <Link href="/dss/courses" className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-student-line px-5 py-2 font-bold text-student-blue hover:bg-student-blue-soft">
              My lessons
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Calculate total completed modules
  const completedModulesCount = course.modules.filter(
    (m) => m.progress?.[0]?.status === 'COMPLETED'
  ).length;

  return (
    <div className="max-w-6xl mx-auto w-full px-4 pb-28 pt-6 sm:px-6 md:pt-10 space-y-8">
      {/* Back Navigation */}
      <Link 
        href="/dss/courses" 
        className="inline-flex items-center gap-2 text-student-muted hover:text-student-blue font-bold text-xs uppercase tracking-wider transition-colors"
      >
        <ChevronLeft size={16} /> Back to Courses
      </Link>

      {/* Course Header */}
      <div className="border-b border-student-line pb-8">
        <div className="inline-flex items-center gap-2 text-[10px] uppercase font-bold tracking-widest text-student-blue bg-student-blue-soft px-3 py-1.5 rounded-full border border-student-line mb-3">
          <BookOpen size={14} /> Curriculum Track
        </div>
        <h1 className="text-3xl md:text-4xl font-bold text-student-navy tracking-tight">
          {course.title}
        </h1>
        <p className="text-student-muted text-sm md:text-base max-w-3xl mt-2 leading-relaxed">
          {course.description || "Follow the modules sequentially to unlock the final certification assessment and live role-play evaluations for this program."}
        </p>

        {/* Progress Summary Strip */}
        <div className="mt-6 flex flex-wrap items-center gap-6 text-xs text-student-muted">
          <span className="flex items-center gap-1.5 font-medium">
            <ShieldCheck size={16} className="text-student-blue" />
            Sequential Progression Gated (N &rarr; N+1)
          </span>
          <span>•</span>
          <span>
            {completedModulesCount} of {course.modules.length} Modules Completed
          </span>
        </div>
      </div>

      {/* Modules Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {course.modules.length === 0 ? (
          <div className="col-span-full p-12 bg-student-surface border border-student-line border-dashed rounded-2xl text-center shadow-[0_1px_2px_rgba(10,46,110,0.06)]">
            <p className="text-student-muted text-sm">No modules have been added to this course yet.</p>
          </div>
        ) : (
          course.modules.map((mod, index) => {
            // Sequential lock rule: Module 0 is open; Module N is locked if Module N-1 is not COMPLETED
            const isPreviousCompleted = index === 0 || course.modules[index - 1].progress?.[0]?.status === 'COMPLETED';
            const isCompleted = mod.progress?.[0]?.status === 'COMPLETED';
            const isLocked = !isPreviousCompleted && !isCompleted;

            return (
              <div 
                key={mod.id} 
                className={`group relative bg-student-surface border rounded-2xl p-6 shadow-[0_1px_2px_rgba(10,46,110,0.06)] flex flex-col h-full overflow-hidden transition-all duration-300 ${
                  isLocked 
                    ? 'border-student-line opacity-70' 
                    : isCompleted 
                    ? 'border-emerald-500/30' 
                    : 'border-student-blue/40 hover:border-accent-deep/80 hover:-translate-y-1'
                }`}
              >
                {/* Locked Overlay */}
                {isLocked && (
                  <div className="absolute inset-0 bg-student-surface/75 backdrop-blur-[2px] z-10 flex flex-col items-center justify-center p-6 text-center">
                    <div className="w-12 h-12 rounded-full bg-black/60 border border-student-line flex items-center justify-center text-student-muted mb-3 shadow-lg">
                      <Lock size={20} />
                    </div>
                    <span className="text-xs font-bold uppercase tracking-widest text-student-muted">
                      Module Locked
                    </span>
                    <p className="text-[11px] text-student-muted mt-1 max-w-[200px]">
                      Complete Module {index} to unlock this workshop.
                    </p>
                  </div>
                )}

                <div className="flex items-center justify-between mb-4">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-student-blue">
                    Module {mod.orderIndex + 1}
                  </span>
                  {isCompleted ? (
                    <span className="flex items-center gap-1 text-[11px] font-bold text-student-success bg-student-success-soft px-2 py-0.5 rounded-full border border-emerald-500/20">
                      <CheckCircle2 size={12} /> Completed
                    </span>
                  ) : (
                    <span className="text-xs text-student-muted font-medium flex items-center gap-1">
                      <Clock size={12} /> {mod.lessons.length}{' '}
                      {mod.lessons.length === 1 ? 'Lesson' : 'Lessons'}
                    </span>
                  )}
                </div>

                <h2 className="text-lg md:text-xl font-bold text-student-navy mb-2 line-clamp-2">
                  {mod.title}
                </h2>

                <p className="text-xs md:text-sm text-student-muted mb-6 line-clamp-3 flex-1 leading-relaxed">
                  {mod.description || "Master high-ticket technical sales frameworks, diagnostic questioning, and objection handling."}
                </p>

                <Link 
                  href={isLocked ? '#' : `/dss/module/${mod.id}`} 
                  className={`mt-auto inline-flex items-center justify-between w-full px-4 py-3 rounded-xl font-bold text-xs transition-all ${
                    isLocked
                      ? 'bg-student-raised text-student-muted cursor-not-allowed'
                      : isCompleted
                      ? 'bg-student-raised hover:bg-student-raised text-student-navy border border-student-line'
                      : 'bg-student-navy hover:bg-student-navy-light text-dss-panel shadow-lg'
                  }`}
                >
                  <span>{isCompleted ? 'Review Workshop' : 'Start Workshop'}</span>
                  <ArrowRight size={14} className="transform group-hover:translate-x-1 transition-transform" />
                </Link>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
