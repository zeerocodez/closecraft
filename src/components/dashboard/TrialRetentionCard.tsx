import React from 'react';
import Link from 'next/link';
import {
  retentionHeadline,
  retentionSteps,
  type RetentionSignals,
  type RetentionStage,
} from '@/lib/billing/trialRetention';

/**
 * In-product trial retention card (30 Dec 2026): trial days left is
 * always visible on the dashboard (not only in the last 72 hours),
 * value is shown from real signals, one dominant next action, and
 * pay-now is one click away at every stage. Expired = win-back with
 * data preserved. Paid workspaces render nothing.
 */
export default function TrialRetentionCard({
  stage,
  daysLeft,
  signals,
}: {
  stage: RetentionStage;
  daysLeft: number;
  signals: RetentionSignals;
}) {
  if (stage === 'PAID') return null;
  const steps = retentionSteps(signals);
  const doneCount = steps.filter((s) => s.done).length;
  const nextStep = steps.find((s) => !s.done);
  const urgent = stage === 'CONVERT' || stage === 'WINBACK';

  return (
    <section
      aria-label="Trial status and next step"
      className={`rounded-3xl border p-5 sm:p-6 ${
        urgent
          ? 'border-warning/50 bg-warning/10'
          : 'border-outline-variant/40 bg-surface-container'
      }`}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-on-surface-variant">
            {stage === 'WINBACK'
              ? 'Trial ended'
              : `Free trial · ${daysLeft} day${daysLeft === 1 ? '' : 's'} left`}
          </p>
          <h2 className="mt-1 text-lg font-heading font-extrabold text-on-surface">
            {retentionHeadline(stage, daysLeft)}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
            {signals.leadCount} enquir{signals.leadCount === 1 ? 'y' : 'ies'} ·{' '}
            {signals.appointments} booked call{signals.appointments === 1 ? '' : 's'} so far.
            You will never be charged automatically — paying is always your click.
          </p>
        </div>
        <Link
          href="/billing"
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-on-primary shadow-sm transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {stage === 'WINBACK' ? 'Reactivate — choose a plan' : 'Pay now — skip the wait'}
        </Link>
      </div>

      <div
        className="mt-4 h-2 overflow-hidden rounded-full bg-surface-container-high"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={steps.length}
        aria-valuenow={doneCount}
        aria-label={`Trial value steps: ${doneCount} of ${steps.length} done`}
      >
        <div
          className="h-full rounded-full bg-accent-lime transition-all"
          style={{ width: `${(doneCount / steps.length) * 100}%` }}
        />
      </div>

      <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {steps.map((step) => (
          <li key={step.key}>
            <Link
              href={step.href}
              className="flex min-h-11 items-center gap-2 rounded-xl border border-outline-variant/30 bg-surface px-3 py-2 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span
                className={`material-symbols-outlined text-[18px] ${step.done ? 'text-accent-lime' : 'text-on-surface-variant'}`}
                aria-hidden
              >
                {step.done ? 'check_circle' : 'radio_button_unchecked'}
              </span>
              <span className={step.done ? 'line-through opacity-70' : ''}>{step.label}</span>
              {nextStep?.key === step.key && (
                <span className="ml-auto rounded-full bg-accent-lime/15 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-accent-lime">
                  Next
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
