import React from 'react';
import { BookOpen, Users, BarChart2, CheckSquare, BrainCircuit } from 'lucide-react';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import SprintLoaderPanel from './SprintLoaderPanel';
import FlagshipLoaderPanel from './FlagshipLoaderPanel';

// Phase 5 nit fix: the price chip rendered the raw stored number behind a "$"
// ("$150000"). Prices are stored per course with their own currency (the DSS
// Sprint course is NGN), so format the stored value in its own currency.
function formatCoursePrice(price: number, currency: string | null | undefined) {
  const value = price || 0;
  try {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: currency || 'NGN',
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return `${currency || 'NGN'} ${value.toLocaleString('en-NG')}`;
  }
}

export default async function DSSAdminPage() {
  const session = await auth();
  if (!session?.user) redirect('/login');
  const orgId = (session as any).organizationId;

  // We should fetch the organization, if missing just fallback (in dev/demo)
  const organizationId = orgId || (await db.organization.findFirst())?.id;

  if (!organizationId) {
    return <div className="p-8 text-white">Error: No organization found to manage LMS.</div>;
  }

  const courses = await db.course.findMany({
    where: { organizationId },
    include: {
      modules: {
        include: { lessons: { orderBy: { orderIndex: 'asc' } } },
        orderBy: { orderIndex: 'asc' },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  const studentsCount = await db.studentProfile.count({
    where: { organizationId },
  });

  // Phase 5 honesty fix: "Avg. Completion" and "Certifications Issued" were
  // hard-coded to 0 / 0%. Both are computable from records the platform
  // already keeps, so query them for this organization's students.
  const orgStudents = await db.studentProfile.findMany({
    where: { organizationId },
    select: { id: true },
  });
  const orgStudentIds = orgStudents.map((s) => s.id);
  const [progressTotal, progressCompleted, certificationsIssued] = await Promise.all([
    db.moduleProgress.count({ where: { studentId: { in: orgStudentIds } } }),
    db.moduleProgress.count({ where: { studentId: { in: orgStudentIds }, status: 'COMPLETED' } }),
    db.certificationAttempt.count({ where: { studentId: { in: orgStudentIds }, status: 'PASSED' } }),
  ]);
  const avgCompletion = progressTotal === 0 ? 0 : Math.round((progressCompleted / progressTotal) * 100);

  return (
    <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-accent-deep/20 bg-accent-deep/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-brand-teal">
          <BookOpen size={14} /> Content Management
        </div>
        <h1 className="text-3xl font-bold text-white">Curriculum Builder</h1>
        <p className="mt-1 text-sm text-on-surface-variant">
          Manage courses, modules, lessons, and AI assessment locks.
        </p>
      </div>

      <div className="mb-8 space-y-6">
        <SprintLoaderPanel />
        <FlagshipLoaderPanel />
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        {/* Left Col: Courses List */}
        <div className="space-y-6 lg:col-span-2">
          {courses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-accent-deep/30 bg-dss-card p-12 text-center shadow-xl">
              <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-accent-deep/10">
                <BookOpen className="text-brand-teal" size={32} />
              </div>
              <h3 className="mb-2 text-xl font-bold text-white">No Courses Found</h3>
              <p className="mx-auto max-w-sm text-sm text-on-surface-variant">
                No course exists for this organization yet. Use the Sprint loader above to publish the
                Digital Sales School curriculum.
              </p>
            </div>
          ) : (
            courses.map((course) => (
              <div
                key={course.id}
                className="mb-6 overflow-hidden rounded-2xl border border-accent-deep/20 bg-dss-card shadow-xl"
              >
                <div className="flex flex-col justify-between gap-4 border-b border-white/5 bg-dss-inset p-5 sm:flex-row sm:items-center">
                  <div>
                    <div className="mb-1 flex items-center gap-3">
                      <span className="block text-[10px] font-bold uppercase tracking-widest text-brand-teal">
                        Program
                      </span>
                      {course.isFree ? (
                        <span className="rounded border border-emerald-400/20 bg-emerald-400/10 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                          FREE
                        </span>
                      ) : (
                        <span className="rounded border border-white/20 bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white">
                          {formatCoursePrice(course.price ?? 0, course.currency)}
                        </span>
                      )}
                    </div>
                    <h2 className="text-xl font-bold text-white">{course.title}</h2>
                  </div>
                </div>

                <div className="bg-canvas p-5">
                  <h3 className="mb-4 text-sm font-bold uppercase tracking-widest text-gray-300">Modules</h3>

                  <div className="space-y-4">
                    {course.modules.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-white/5 bg-dss-inset py-8 text-center text-sm text-on-surface-muted">
                        No modules added to this course yet.
                      </div>
                    ) : (
                      course.modules.map((mod, index) => (
                        <div key={mod.id} className="overflow-hidden rounded-xl border border-white/5 bg-dss-inset">
                          <div className="flex items-center justify-between border-b border-white/5 p-4">
                            <h4 className="text-sm font-bold text-white">
                              Module {index + 1}: {mod.title}
                            </h4>
                            <span className="text-xs text-on-surface-muted">
                              {mod.lessons.length} {mod.lessons.length === 1 ? 'Lesson' : 'Lessons'}
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Right Col: Quick Stats */}
        <div className="space-y-6">
          <div className="relative overflow-hidden rounded-2xl border border-accent-deep/30 bg-dss-card p-6 shadow-xl">
            <div className="absolute right-0 top-0 h-24 w-24 rounded-full bg-brand-teal/5 blur-2xl"></div>
            <h3 className="relative z-10 mb-6 flex items-center gap-2 text-lg font-bold text-white">
              <BrainCircuit size={18} className="text-brand-teal" /> LMS Overview
            </h3>
            <div className="relative z-10 space-y-5">
              <div className="flex items-center justify-between rounded-xl border border-white/5 bg-dss-inset p-3">
                <span className="flex items-center gap-3 text-sm text-on-surface-variant">
                  <Users size={16} /> Active Trainees
                </span>
                <span className="text-lg font-bold text-white">{studentsCount}</span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-white/5 bg-dss-inset p-3">
                <span className="flex items-center gap-3 text-sm text-on-surface-variant">
                  <CheckSquare size={16} /> Avg. Completion
                </span>
                <span className="text-lg font-bold text-brand-teal">{avgCompletion}%</span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-white/5 bg-dss-inset p-3">
                <span className="flex items-center gap-3 text-sm text-on-surface-variant">
                  <BarChart2 size={16} /> Certifications Issued
                </span>
                <span className="text-lg font-bold text-white">{certificationsIssued}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
