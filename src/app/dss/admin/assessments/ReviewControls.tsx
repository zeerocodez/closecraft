'use client';

import React, { useState } from 'react';
import { CheckCircle2, PencilLine, XCircle } from 'lucide-react';
import { decideAssessmentAction } from './actions';

interface ReviewControlsProps {
  submissionId: string;
  proposalScore: number;
  proposalPassed: boolean;
  proposalFeedback: string;
}

const inputClass =
  'w-full rounded-lg border border-[#DCE6F2] bg-[#EEF4FB] px-3 py-2 text-sm text-[#0A2E6E] placeholder:text-gray-500 focus:border-brand-teal focus:outline-none';

export default function ReviewControls({
  submissionId,
  proposalScore,
  proposalPassed,
  proposalFeedback,
}: ReviewControlsProps) {
  const [adjusting, setAdjusting] = useState(false);
  const [rejecting, setRejecting] = useState(false);

  return (
    <div className="mt-4 space-y-3">
      <div className="flex flex-wrap gap-2">
        <form action={decideAssessmentAction}>
          <input type="hidden" name="submissionId" value={submissionId} />
          <input type="hidden" name="decision" value="confirm" />
          <button
            type="submit"
            className="inline-flex min-h-[48px] items-center gap-2 rounded-lg bg-brand-teal px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-teal/90"
          >
            <CheckCircle2 size={16} /> Confirm proposal
          </button>
        </form>
        <button
          type="button"
          onClick={() => {
            setAdjusting((v) => !v);
            setRejecting(false);
          }}
          className="inline-flex min-h-[48px] items-center gap-2 rounded-lg border border-[#DCE6F2] px-4 text-sm font-semibold text-[#0A2E6E] transition-colors hover:bg-[#EEF4FB]"
        >
          <PencilLine size={16} /> Adjust &amp; confirm
        </button>
        <button
          type="button"
          onClick={() => {
            setRejecting((v) => !v);
            setAdjusting(false);
          }}
          className="inline-flex min-h-[48px] items-center gap-2 rounded-lg border border-red-400/30 px-4 text-sm font-semibold text-red-700 transition-colors hover:bg-red-400/10"
        >
          <XCircle size={16} /> Reject
        </button>
      </div>

      {adjusting && (
        <form action={decideAssessmentAction} className="space-y-3 rounded-xl border border-[#DCE6F2] bg-white p-4">
          <input type="hidden" name="submissionId" value={submissionId} />
          <input type="hidden" name="decision" value="confirm" />
          <input type="hidden" name="adjusted" value="1" />
          <p className="text-xs text-on-surface-variant">
            Your adjusted grade replaces the AI proposal as the student&apos;s grade. The original
            AI proposal stays in the audit record.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                Score (0–100)
              </span>
              <input name="score" type="number" min={0} max={100} defaultValue={proposalScore} className={inputClass} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                Outcome
              </span>
              <select name="passed" defaultValue={proposalPassed ? 'true' : 'false'} className={inputClass}>
                <option value="true">Pass — unlocks the next module</option>
                <option value="false">Fail — module stays locked</option>
              </select>
            </label>
          </div>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
              Feedback to the student
            </span>
            <textarea name="feedback" rows={3} defaultValue={proposalFeedback} className={inputClass} />
          </label>
          <button
            type="submit"
            className="inline-flex min-h-[48px] items-center gap-2 rounded-lg bg-brand-teal px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-teal/90"
          >
            <CheckCircle2 size={16} /> Apply adjusted grade
          </button>
        </form>
      )}

      {rejecting && (
        <form action={decideAssessmentAction} className="space-y-3 rounded-xl border border-red-400/20 bg-red-400/[0.04] p-4">
          <input type="hidden" name="submissionId" value={submissionId} />
          <input type="hidden" name="decision" value="reject" />
          <p className="text-xs text-on-surface-variant">
            Rejecting marks the submission as not accepted and keeps the module locked. The AI
            proposal stays on record as an unapplied proposal.
          </p>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
              Reason (internal, kept with the decision)
            </span>
            <input name="reason" type="text" placeholder="e.g. Submission does not address the rubric" className={inputClass} />
          </label>
          <button
            type="submit"
            className="inline-flex min-h-[48px] items-center gap-2 rounded-lg bg-red-500/90 px-4 text-sm font-semibold text-white transition-colors hover:bg-red-500"
          >
            <XCircle size={16} /> Reject this submission
          </button>
        </form>
      )}
    </div>
  );
}
