import React from 'react';
import Link from 'next/link';
import { CheckCircle2, Lock } from 'lucide-react';
import { JOURNEY_STEPS, JourneyStepKey } from '@/lib/dss/student-copy';

/** Shared student-experience pieces: almost-clear canvas, navy primary,
 * electric-blue accent, plain words, one dominant next action. */

export function StudentPage({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-28 pt-5 sm:px-6 md:pt-8">{children}</div>
  );
}

export function Card({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-2xl border border-student-line bg-student-surface p-5 shadow-[0_1px_2px_rgba(10,46,110,0.06)] sm:p-6 ${className}`}
    >
      {children}
    </section>
  );
}

export const btnPrimary =
  'inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-student-navy px-6 py-3 text-base font-bold text-white transition-colors hover:bg-student-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-student-blue disabled:cursor-not-allowed disabled:opacity-50';
export const btnAccent =
  'inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-student-blue px-6 py-3 text-base font-bold text-white transition-colors hover:bg-student-navy focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-student-navy disabled:cursor-not-allowed disabled:opacity-50';
export const btnQuiet =
  'inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-student-line bg-student-surface px-5 py-3 text-base font-semibold text-student-navy transition-colors hover:bg-student-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-student-blue disabled:cursor-not-allowed disabled:opacity-50';

export function ProgressBar({ done, total, label }: { done: number; total: number; label: string }) {
  const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium text-student-body">{label}</span>
        <span className="font-bold text-student-navy">
          {done} of {total}
        </span>
      </div>
      <div
        className="mt-2 h-2.5 overflow-hidden rounded-full bg-student-raised"
        role="progressbar"
        aria-valuenow={done}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-label={label}
      >
        <div className="h-full rounded-full bg-student-blue" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** Learn → Practise → Get scored → Certified → Stage 5, with "you are here". */
export function JourneyMap({ current }: { current: JourneyStepKey }) {
  const currentIndex = JOURNEY_STEPS.findIndex((s) => s.key === current);
  return (
    <ol className="grid grid-cols-1 gap-2 sm:grid-cols-5 sm:gap-3" aria-label="Your journey">
      {JOURNEY_STEPS.map((step, i) => {
        const state = i < currentIndex ? 'done' : i === currentIndex ? 'here' : 'later';
        return (
          <li
            key={step.key}
            aria-current={state === 'here' ? 'step' : undefined}
            className={`flex items-start gap-3 rounded-xl border p-3 sm:flex-col sm:gap-2 ${
              state === 'here'
                ? 'border-student-blue bg-student-blue-soft'
                : 'border-student-line bg-student-surface'
            }`}
          >
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                state === 'done'
                  ? 'bg-student-success text-white'
                  : state === 'here'
                    ? 'bg-student-blue text-white'
                    : 'bg-student-raised text-student-muted'
              }`}
            >
              {state === 'done' ? <CheckCircle2 size={16} /> : i + 1}
            </span>
            <span className="min-w-0">
              <span className="block font-bold text-student-navy">
                {step.label}
                {state === 'here' && (
                  <span className="ml-2 rounded-full bg-student-blue px-2 py-0.5 text-xs font-bold text-white">
                    You are here
                  </span>
                )}
              </span>
              <span className="mt-0.5 block text-sm leading-snug text-student-muted">
                {step.plain}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function LockedNote({
  reason,
  href,
  linkLabel,
}: {
  reason: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="rounded-xl bg-student-warn-soft p-4 text-student-warn">
      <p className="flex items-start gap-2 text-sm leading-relaxed">
        <Lock size={18} className="mt-0.5 shrink-0" />
        <span>{reason}</span>
      </p>
      {href && linkLabel && (
        <Link href={href} className={`${btnPrimary} mt-3 w-full sm:w-auto`}>
          {linkLabel}
        </Link>
      )}
    </div>
  );
}
