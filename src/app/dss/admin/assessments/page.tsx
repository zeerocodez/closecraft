import React from 'react';
import { ClipboardCheck, ShieldCheck } from 'lucide-react';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import {
  PROPOSAL_STATUS,
  loadAssessmentProposal,
  type AssessmentProposal,
} from '@/lib/dss/assessmentReview';
import ReviewControls from './ReviewControls';
import { safeAdminQuery } from '@/lib/dss/admin-safe';
import AdminNotAvailable from '../AdminNotAvailable';

/**
 * AG-4 — Assessment review queue. The AI assessor proposes grades; faculty
 * confirm, adjust or reject them here. Nothing on this page is a grade until
 * a decision is applied: confirming applies the grade (and unlocks the next
 * module on a pass), rejecting keeps the module locked. Every decision is
 * written to the audit log with the original AI proposal preserved.
 */
export default async function DSSAdminAssessmentsPage() {
  const session = await auth();
  if (!session?.user) redirect('/login');
  const orgId = (session as any).organizationId;

  const org = await safeAdminQuery('organisation lookup', null as { id: string } | null, () =>
    orgId ? Promise.resolve({ id: orgId }) : db.organization.findFirst({ select: { id: true } }),
  );
  const organizationId = org.value?.id;

  if (!organizationId) {
    return (
      <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <AdminNotAvailable what="Assessment reviews" />
      </main>
    );
  }

  // Failure isolation (11 Dec 2026): a failed queue query degrades
  // this section to "not available yet", never a crashed page.
  const submissionsResult = await safeAdminQuery('assessment review queue', [] as any[], () =>
    db.submission.findMany({
      where: {
        status: PROPOSAL_STATUS,
        assignment: { module: { organizationId } },
      },
      include: {
        aiGrade: true,
        assignment: { include: { module: { select: { title: true, orderIndex: true } } } },
        student: { include: { user: { select: { name: true, email: true } } } },
      },
    }),
  );
  const submissions = submissionsResult.value;

  const queue: Array<{ submission: (typeof submissions)[number]; proposal: AssessmentProposal | null }> =
    [];
  for (const submission of submissions) {
    const proposal = await safeAdminQuery(
      'assessment proposal',
      null as AssessmentProposal | null,
      () => loadAssessmentProposal(db as any, submission.id),
    );
    queue.push({ submission, proposal: proposal.value });
  }
  queue.sort((a, b) => {
    const at = a.submission.aiGrade?.createdAt?.getTime() ?? 0;
    const bt = b.submission.aiGrade?.createdAt?.getTime() ?? 0;
    return bt - at;
  });

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8">
        <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-dss-blue/30 bg-dss-blue/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-dss-sky">
          <ShieldCheck size={13} /> Faculty Review
        </div>
        <h1 className="text-2xl font-extrabold text-[#0A2E6E] sm:text-3xl">Assessment Reviews</h1>
        <p className="mt-1 max-w-2xl text-sm text-on-surface-variant">
          The AI assessor proposes a grade for each new submission. A proposal is not a grade:
          nothing is applied and no module unlocks until you confirm it here. Adjustments replace
          the proposal as the student&apos;s grade — the original AI proposal stays in the audit
          record either way.
        </p>
      </div>

      {submissionsResult.unavailable ? (
        <AdminNotAvailable what="Assessment review queue" />
      ) : queue.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#DCE6F2] bg-dss-inset p-12 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-[#EEF4FB] text-gray-500">
            <ClipboardCheck size={28} />
          </div>
          <h2 className="mb-2 text-lg font-bold text-[#0A2E6E]">No assessments waiting for review</h2>
          <p className="mx-auto max-w-md text-sm text-gray-500">
            When a student submits work, the AI proposal will appear here for your decision.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {queue.map(({ submission, proposal }) => {
            const studentName =
              submission.student?.user?.name || submission.student?.user?.email || 'Student';
            const score = proposal?.score ?? submission.aiGrade?.score ?? null;
            const feedback = proposal?.feedback ?? submission.aiGrade?.feedback ?? '';
            const passed = proposal?.passed ?? null;
            return (
              <article
                key={submission.id}
                className="rounded-2xl border border-[#DCE6F2] bg-dss-inset p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-[#0A2E6E]">
                      {submission.assignment?.title || 'Assignment'}
                    </h2>
                    <p className="mt-0.5 text-xs text-on-surface-variant">
                      {studentName}
                      {submission.assignment?.module?.title
                        ? ` · Module ${submission.assignment.module.orderIndex + 1}: ${submission.assignment.module.title}`
                        : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {score !== null && (
                      <span className="rounded-full bg-[#EEF4FB] px-3 py-1 text-sm font-bold text-[#0A2E6E]">
                        AI proposes {score}/100
                      </span>
                    )}
                    {passed !== null && (
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider ${
                          passed
                            ? 'bg-emerald-400/10 text-emerald-300'
                            : 'bg-red-400/10 text-red-700'
                        }`}
                      >
                        {passed ? 'Proposed pass' : 'Proposed fail'}
                      </span>
                    )}
                  </div>
                </div>

                {feedback && (
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-600">
                    {feedback}
                  </p>
                )}
                {proposal && proposal.identifiedWeaknesses.length > 0 && (
                  <div className="mt-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                      Identified weaknesses
                    </p>
                    <ul className="mt-1 list-inside list-disc text-sm text-slate-600">
                      {proposal.identifiedWeaknesses.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <p className="mt-3 text-xs text-on-surface-variant">
                  Submitted work:{' '}
                  <a
                    href={submission.contentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-dss-sky underline"
                  >
                    {submission.contentUrl}
                  </a>
                </p>

                <ReviewControls
                  submissionId={submission.id}
                  proposalScore={score ?? 0}
                  proposalPassed={passed ?? false}
                  proposalFeedback={feedback}
                />
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
