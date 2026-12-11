import React from 'react';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { ClipboardList, Upload, CheckCircle, Clock } from 'lucide-react';
import { submissionStatusView } from '@/lib/dss/assessmentReview';

export default async function AssignmentsPage() {
 const session = await auth();
 if (!session?.user?.id) return null;

 // AG-4: past submissions are the student's real records. A submission the
 // AI has graded shows as UNDER REVIEW — with no score — until a faculty
 // member confirms the grade; only then is a grade final here.
 const profile = await db.studentProfile.findFirst({
 where: { userId: session.user.id },
 select: { id: true }
 });
 const submissions = profile
 ? await db.submission.findMany({
 where: { studentId: profile.id },
 include: {
 assignment: { include: { module: { select: { title: true } } } },
 aiGrade: true
 }
 })
 : [];
 const sortedSubmissions = [...submissions].sort((a, b) => {
 const at = a.aiGrade?.createdAt?.getTime() ?? 0;
 const bt = b.aiGrade?.createdAt?.getTime() ?? 0;
 return bt - at;
 });

 return (
 <div className="max-w-5xl mx-auto w-full px-4 pb-28 pt-8 sm:px-6 md:pt-12 relative">
 <div className="mb-12">
 <h1 className="text-4xl font-bold text-student-navy tracking-tight mb-4">
 Assignments & Portfolio
 </h1>
 <p className="text-student-muted text-lg max-w-2xl leading-relaxed">
 Submit offline exercises, recorded cold calls, and written email sequences for human faculty grading and peer review.
 </p>
 </div>

 <div className="bg-student-raised border border-student-line border-dashed rounded-2xl p-12 text-center flex flex-col items-center justify-center mb-8">
 <div className="w-20 h-20 rounded-full bg-student-raised flex items-center justify-center text-student-muted mb-6">
 <ClipboardList size={32} />
 </div>
 <h2 className="text-xl font-bold text-student-navy mb-2">No Active Assignments</h2>
 <p className="text-student-muted max-w-md mx-auto">
 You currently have no pending assignments required by your curriculum. Progress further in your modules to unlock practical exercises.
 </p>
 </div>
 
 <div>
 <h3 className="font-bold text-student-navy mb-6 flex items-center gap-2">
 <CheckCircle size={18} className="text-student-blue" /> Past Submissions
 </h3>
 {sortedSubmissions.length === 0 ? (
 <div className="p-6 rounded-2xl border border-student-line bg-student-raised/50 text-student-muted text-sm text-center">
 No past submissions found.
 </div>
 ) : (
 <div className="space-y-3">
 {sortedSubmissions.map((submission) => {
 const view = submissionStatusView(submission.status);
 const showGrade = view.isFinal && submission.status === 'GRADED' && submission.aiGrade;
 return (
 <div
 key={submission.id}
 className="p-5 rounded-2xl border border-student-line bg-student-raised/50 flex flex-wrap items-start justify-between gap-3"
 >
 <div>
 <p className="font-semibold text-student-navy text-sm">
 {submission.assignment?.title || 'Assignment'}
 </p>
 <p className="text-xs text-student-muted mt-0.5 flex items-center gap-1.5">
 <Clock size={12} /> {view.label}
 </p>
 {showGrade && (
 <p className="text-sm text-student-body mt-2 whitespace-pre-wrap">
 Score: {submission.aiGrade?.score}/100
 {submission.aiGrade?.feedback ? ` — ${submission.aiGrade.feedback}` : ''}
 </p>
 )}
 </div>
 <span
 className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
 submission.status === 'GRADED'
 ? 'bg-emerald-400/10 text-emerald-300'
 : submission.status === 'REJECTED'
 ? 'bg-red-400/10 text-red-300'
 : 'bg-amber-400/10 text-amber-300'
 }`}
 >
 {submission.status === 'GRADED'
 ? 'Graded'
 : submission.status === 'REJECTED'
 ? 'Not accepted'
 : submission.status === 'UNDER_REVIEW'
 ? 'Under review'
 : 'Submitted'}
 </span>
 </div>
 );
 })}
 </div>
 )}
 </div>
 </div>
 );
}
