import React from 'react';
import Link from 'next/link';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { ArrowRight, Inbox, Users } from 'lucide-react';
import CompEnrolmentPanel from './CompEnrolmentPanel';
import StudentsTable, { type StudentRow } from './StudentsTable';
import { countNewDssApplications, type ApplicationsDb } from '@/lib/dss/admin-applications';
import { safeAdminQuery } from '@/lib/dss/admin-safe';
import AdminNotAvailable from '../AdminNotAvailable';

/**
 * Students (reordered 11 Dec 2026, Emmanuel: "I can't find the new
 * student"). New applications strip first, then the student list, and
 * the comp enrolment form below — people before paperwork. Every
 * query is failure-isolated: one bad table degrades its section,
 * never the whole page.
 */
export default async function DSSAdminStudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ compEmail?: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect('/login');
  const orgId = (session as any).organizationId;
  const { compEmail } = await searchParams;

  const org = await safeAdminQuery('organisation lookup', null as { id: string } | null, () =>
    orgId ? Promise.resolve({ id: orgId }) : db.organization.findFirst({ select: { id: true } }),
  );
  const organizationId = org.value?.id;

  if (!organizationId) {
    return (
      <main className="mx-auto w-full max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8">
        <AdminNotAvailable what="Students" />
      </main>
    );
  }

  const [newApplications, studentsResult, modulesResult] = await Promise.all([
    countNewDssApplications(db as unknown as ApplicationsDb, organizationId),
    safeAdminQuery('student list', [] as any[], () =>
      db.studentProfile.findMany({
        where: { organizationId },
        include: {
          user: { select: { name: true, email: true } },
          moduleProgress: true,
          assessmentScores: true,
        },
      }),
    ),
    safeAdminQuery('module count', 0, () => db.module.count({ where: { organizationId } })),
  ]);

  const students = studentsResult.value;
  const totalModules = modulesResult.value;

  const rows: StudentRow[] = students.map((student: any) => {
    const completed = student.moduleProgress.filter((p: any) => p.status === 'COMPLETED').length;
    const progressPercent = totalModules === 0 ? 0 : Math.round((completed / totalModules) * 100);
    const finalScore =
      student.assessmentScores.length > 0
        ? Math.max(...student.assessmentScores.map((s: any) => s.score))
        : null;

    let statusLabel = 'In Progress';
    let statusTone: StudentRow['statusTone'] = 'progress';
    if (finalScore !== null && finalScore >= 85) {
      statusLabel = 'Certified';
      statusTone = 'certified';
    } else if (finalScore !== null && finalScore < 85) {
      statusLabel = 'Failed Exam';
      statusTone = 'failed';
    } else if (progressPercent === 100) {
      statusLabel = 'Ready for Exam';
      statusTone = 'ready';
    }

    return {
      id: student.id,
      name: student.user.name || 'Unknown User',
      email: student.user.email,
      progressPercent,
      finalScore,
      statusLabel,
      statusTone,
    };
  });

  return (
    <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="mb-6">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-accent-deep/20 bg-accent-deep/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-brand-teal">
          <Users size={14} aria-hidden /> Cohort Management
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-student-navy">Students</h1>
        <p className="mt-1 text-sm text-slate-600">
          Student Progress &amp; Grades — who is enrolled, how far they have got, and who is waiting to join.
        </p>
      </div>

      {/* New applications — one tap to the people waiting */}
      <Link
        href="/dss/admin/applications"
        className={`mb-6 flex min-h-[64px] items-center gap-3 rounded-3xl p-5 text-white shadow-lg transition hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-student-blue focus-visible:ring-offset-2 ${
          newApplications && newApplications > 0
            ? 'bg-gradient-to-br from-admin-outcomes to-admin-outcomes-bright shadow-amber-900/20'
            : 'bg-gradient-to-br from-student-navy to-student-blue shadow-blue-900/20'
        }`}
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/20">
          <Inbox size={22} aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-extrabold leading-snug">
            {newApplications === null
              ? 'Applications'
              : `New applications (${newApplications})`}
          </span>
          <span className="block text-sm text-white/90">
            {newApplications && newApplications > 0
              ? 'People are waiting for you — tap to review them.'
              : 'Nobody waiting. New applicants land here the moment they apply.'}
          </span>
        </span>
        <ArrowRight size={22} className="shrink-0" aria-hidden />
      </Link>

      {studentsResult.unavailable ? (
        <AdminNotAvailable what="Student list" />
      ) : (
        <StudentsTable students={rows} />
      )}

      <div id="grant-access" className="mt-10 scroll-mt-32">
        <CompEnrolmentPanel initialEmail={compEmail || ''} />
      </div>
    </main>
  );
}
