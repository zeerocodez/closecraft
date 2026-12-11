import React from 'react';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { Users } from 'lucide-react';
import CompEnrolmentPanel from './CompEnrolmentPanel';
import StudentsTable, { type StudentRow } from './StudentsTable';

export default async function DSSAdminStudentsPage() {
  const session = await auth();
  if (!session?.user) redirect('/login');
  const orgId = (session as any).organizationId;

  const organizationId = orgId || (await db.organization.findFirst())?.id;

  if (!organizationId) {
    return <div className="p-8 text-student-navy">Error: No organization found to manage LMS.</div>;
  }

  // Fetch all students and their progress
  const students = await db.studentProfile.findMany({
    where: { organizationId },
    include: {
      user: { select: { name: true, email: true } },
      moduleProgress: true,
      assessmentScores: true,
    },
  });

  const totalModules = await db.module.count({ where: { organizationId } });

  const rows: StudentRow[] = students.map((student) => {
    const completed = student.moduleProgress.filter((p) => p.status === 'COMPLETED').length;
    const progressPercent = totalModules === 0 ? 0 : Math.round((completed / totalModules) * 100);
    const finalScore =
      student.assessmentScores.length > 0
        ? Math.max(...student.assessmentScores.map((s) => s.score))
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
    <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-accent-deep/20 bg-accent-deep/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-brand-teal">
          <Users size={14} /> Cohort Management
        </div>
        <h1 className="text-3xl font-bold text-student-navy">Student Progress &amp; Grades</h1>
        <p className="mt-1 text-sm text-on-surface-variant">
          Monitor completions and review AI roleplay grades.
        </p>
      </div>

      <CompEnrolmentPanel />

      <StudentsTable students={rows} />
    </main>
  );
}
