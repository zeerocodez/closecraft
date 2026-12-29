import React from 'react';
import {
  JOURNEY_STAGES,
  MOVE_OWNER_LABEL,
  type JourneyStageId,
  type NextAction,
} from '@/lib/onboarding/journey';

/**
 * The seven-stage client journey as a progress rail:
 * Attract → Capture → Respond → Qualify → Book → Close-support → Retain.
 * Semantic tokens only, so it stays readable if the shell gains a light
 * theme; at 360px it wraps to two rows instead of overflowing.
 */
export function JourneyRail({ currentStage }: { currentStage: JourneyStageId }) {
  const currentIndex = JOURNEY_STAGES.findIndex((s) => s.id === currentStage);
  return (
    <nav aria-label="Your CloseCraft journey">
      <ol className="flex flex-wrap items-center gap-1.5">
        {JOURNEY_STAGES.map((stage, i) => {
          const isCurrent = stage.id === currentStage;
          const isBefore = i < currentIndex;
          return (
            <li key={stage.id} className="flex items-center gap-1.5">
              <span
                aria-current={isCurrent ? 'step' : undefined}
                title={stage.summary}
                className={`inline-flex min-h-8 items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${
                  isCurrent
                    ? 'border-primary bg-primary text-on-primary'
                    : isBefore
                      ? 'border-primary/40 bg-primary/10 text-primary'
                      : 'border-outline-variant/40 bg-surface-container text-on-surface-variant'
                }`}
              >
                {stage.label}
              </span>
              {i < JOURNEY_STAGES.length - 1 && (
                <span aria-hidden="true" className="text-on-surface-variant">
                  →
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <p className="mt-2 text-xs leading-relaxed text-on-surface-variant">
        {JOURNEY_STAGES[currentIndex]?.summary}
      </p>
    </nav>
  );
}

/**
 * The one dominant next action on a surface, with whose move it is
 * stated in words — never colour alone. `action` renders the single
 * primary control; everything else on the surface stays secondary.
 */
export function NextActionCard({
  nextAction,
  action,
}: {
  nextAction: NextAction;
  action?: React.ReactNode;
}) {
  return (
    <section
      aria-label="Your next action"
      className="rounded-2xl border border-primary/40 bg-surface-container p-4 shadow-sm sm:p-5"
    >
      <p className="text-xs font-bold uppercase tracking-wider text-primary">
        Next action · {MOVE_OWNER_LABEL[nextAction.owner]}
      </p>
      <h2 className="mt-1.5 font-heading text-lg font-bold leading-snug text-on-surface">
        {nextAction.title}
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-on-surface-variant">{nextAction.detail}</p>
      {action && <div className="mt-3 flex flex-wrap items-center gap-3">{action}</div>}
    </section>
  );
}

/** Shared primary-button classes: 44px+ touch target, visible focus. */
export const primaryActionClass =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-on-primary shadow-sm transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface-container disabled:cursor-not-allowed disabled:opacity-50';

export const secondaryActionClass =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-outline-variant/50 bg-surface-container px-4 py-2.5 text-sm font-semibold text-on-surface transition hover:bg-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50';
