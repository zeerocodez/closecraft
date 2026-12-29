'use client';

import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { TOUR_STEPS } from '@/lib/onboarding/guide';
import { primaryActionClass, secondaryActionClass } from './JourneyRail';

const STORAGE_KEY = 'closecraft_tour_completed_v1';

/**
 * Step-by-step walkthrough for a premium client who should never have
 * to guess: one idea per step, plain language, a "maximise" tip, and a
 * link to the real surface. Offered, never forced — completion is
 * remembered on this device only (a client preference, not data).
 */
export default function WalkthroughTour() {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [justCompleted, setJustCompleted] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Completion remembered on this device only. useSyncExternalStore
  // reads it without a setState-in-effect or hydration mismatch.
  const storedCompleted = useSyncExternalStore(
    () => () => {},
    () => {
      try {
        return window.localStorage.getItem(STORAGE_KEY) === 'true';
      } catch {
        return false;
      }
    },
    () => false
  );
  const completedBefore = storedCompleted || justCompleted;

  useEffect(() => {
    if (open) headingRef.current?.focus();
  }, [open, index]);

  const step = TOUR_STEPS[index];
  const isLast = index === TOUR_STEPS.length - 1;

  const finish = () => {
    setOpen(false);
    setIndex(0);
    setJustCompleted(true);
    try {
      window.localStorage.setItem(STORAGE_KEY, 'true');
    } catch {
      // Non-blocking.
    }
  };

  if (!open) {
    return (
      <section
        id="tour"
        aria-labelledby="tour-heading"
        className="rounded-2xl border border-outline-variant/30 bg-surface-container p-5 shadow-sm"
      >
        <h2 id="tour-heading" className="font-heading text-lg font-bold text-on-surface">
          New here? Take the step-by-step tour
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-on-surface-variant">
          {TOUR_STEPS.length} short steps, plain language, about two minutes. We assume nothing — every stage of
          Attract → Capture → Respond → Qualify → Book → Close-support → Retain, and how to get the most from each.
          {completedBefore ? ' You have taken it before; replay it any time.' : ''}
        </p>
        <button type="button" onClick={() => setOpen(true)} className={`${primaryActionClass} mt-3`}>
          {completedBefore ? 'Replay the tour' : 'Start the tour'}
        </button>
      </section>
    );
  }

  return (
    <section
      id="tour"
      aria-labelledby="tour-step-heading"
      className="rounded-2xl border border-primary/40 bg-surface-container p-5 shadow-sm"
      onKeyDown={(e) => {
        if (e.key === 'Escape') finish();
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-bold uppercase tracking-wider text-primary">
          Tour · Step {index + 1} of {TOUR_STEPS.length}
        </p>
        <button
          type="button"
          onClick={finish}
          className="min-h-11 rounded-lg px-3 text-sm text-on-surface-variant underline hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          Skip tour
        </button>
      </div>

      <div
        role="progressbar"
        aria-label="Tour progress"
        aria-valuemin={0}
        aria-valuemax={TOUR_STEPS.length}
        aria-valuenow={index + 1}
        aria-valuetext={`Step ${index + 1} of ${TOUR_STEPS.length}`}
        className="mt-2 h-2 overflow-hidden rounded-full bg-surface-container-high"
      >
        <div
          className="h-full rounded-full bg-primary transition-all"
          style={{ width: `${Math.round(((index + 1) / TOUR_STEPS.length) * 100)}%` }}
        />
      </div>

      <h2
        id="tour-step-heading"
        ref={headingRef}
        tabIndex={-1}
        className="mt-4 font-heading text-xl font-bold leading-snug text-on-surface focus:outline-none"
      >
        {step.title}
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">{step.body}</p>
      <p className="mt-3 rounded-xl border border-primary/30 bg-primary/10 p-3 text-sm leading-relaxed text-on-surface">
        <strong>Maximise it:</strong> {step.maximise}
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        {index > 0 && (
          <button type="button" onClick={() => setIndex(index - 1)} className={secondaryActionClass}>
            Back
          </button>
        )}
        {!isLast ? (
          <button type="button" onClick={() => setIndex(index + 1)} className={primaryActionClass}>
            Next step
          </button>
        ) : (
          <button type="button" onClick={finish} className={primaryActionClass}>
            Finish tour
          </button>
        )}
        <Link
          href={step.href}
          className="inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-semibold text-primary underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {step.linkLabel}
        </Link>
      </div>
    </section>
  );
}
