import React from 'react';
import Link from 'next/link';
import { CheckCircle2, Circle, Trophy } from 'lucide-react';
import {
  DSS_LEARNING_PATH,
  GLOSSARY,
  HELP_LINKS,
  setupChecklist,
  successMilestones,
  type GuideState,
} from '@/lib/onboarding/guide';
import { MOVE_OWNER_LABEL } from '@/lib/onboarding/journey';

/**
 * Premium-client guidance cards for /onboarding: setup checklist with
 * honest ticks, success milestones, plain-language definitions
 * (expandable, keyboard-native), the DSS learning path in plain words,
 * and help links. Semantic tokens only; stacks cleanly at 360px.
 */

const cardClass = 'rounded-2xl border border-outline-variant/30 bg-surface-container p-5 shadow-sm';
const headingClass = 'font-heading text-lg font-bold text-on-surface';

export function ChecklistCard({ state }: { state: GuideState }) {
  const items = setupChecklist(state);
  const done = items.filter((i) => i.done).length;
  return (
    <section aria-labelledby="checklist-heading" className={cardClass}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="checklist-heading" className={headingClass}>
          Your setup checklist
        </h2>
        <p className="text-xs font-semibold text-on-surface-variant">
          {done} of {items.length} done
        </p>
      </div>
      <div
        role="progressbar"
        aria-label="Setup checklist progress"
        aria-valuemin={0}
        aria-valuemax={items.length}
        aria-valuenow={done}
        aria-valuetext={`${done} of ${items.length} done`}
        className="mt-2 h-2 overflow-hidden rounded-full bg-surface-container-high"
      >
        <div
          className="h-full rounded-full bg-primary transition-all"
          style={{ width: `${Math.round((done / items.length) * 100)}%` }}
        />
      </div>
      <ul className="mt-4 space-y-3">
        {items.map((item) => (
          <li key={item.id} className="flex items-start gap-3">
            {item.done ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            ) : (
              <Circle className="mt-0.5 h-5 w-5 shrink-0 text-on-surface-variant" aria-hidden="true" />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-on-surface">
                {item.title}{' '}
                <span className="sr-only">{item.done ? '(done)' : '(not done yet)'}</span>
              </p>
              <p className="text-sm leading-relaxed text-on-surface-variant">{item.why}</p>
              <p className="mt-0.5 text-xs font-semibold uppercase tracking-wider text-primary">
                {MOVE_OWNER_LABEL[item.owner]}
              </p>
            </div>
            {!item.done && (
              <Link
                href={item.href}
                aria-label={`${item.ctaLabel}: ${item.title}`}
                className="inline-flex min-h-11 shrink-0 items-center rounded-xl border border-outline-variant/50 px-3 text-sm font-semibold text-on-surface transition hover:bg-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {item.ctaLabel}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function MilestonesCard({ state }: { state: GuideState }) {
  const milestones = successMilestones(state);
  const next = milestones.find((m) => !m.achieved);
  return (
    <section aria-labelledby="milestones-heading" className={cardClass}>
      <h2 id="milestones-heading" className={headingClass}>
        Success milestones
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-on-surface-variant">
        Real proof points from your workspace — ticked only when they actually happen.
      </p>
      <ul className="mt-4 space-y-3">
        {milestones.map((m) => (
          <li key={m.id} className="flex items-start gap-3">
            <Trophy
              className={`mt-0.5 h-5 w-5 shrink-0 ${m.achieved ? 'text-primary' : 'text-on-surface-variant'}`}
              aria-hidden="true"
            />
            <div>
              <p className="text-sm font-semibold text-on-surface">
                {m.title}{' '}
                <span className="sr-only">{m.achieved ? '(achieved)' : '(not yet)'}</span>
                {next?.id === m.id && (
                  <span className="ml-1 rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">
                    Next milestone
                  </span>
                )}
              </p>
              <p className="text-sm leading-relaxed text-on-surface-variant">{m.note}</p>
            </div>
          </li>
        ))}
      </ul>
      {!next && (
        <p className="mt-3 rounded-xl border border-primary/30 bg-primary/10 p-3 text-sm text-on-surface">
          Every milestone achieved — Capture, Respond and Book are all proven in your workspace. Retain is next:
          recover older enquiries monthly.
        </p>
      )}
    </section>
  );
}

export function GlossaryCard() {
  return (
    <section id="definitions" aria-labelledby="definitions-heading" className={cardClass}>
      <h2 id="definitions-heading" className={headingClass}>
        Plain-language definitions
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-on-surface-variant">
        No jargon, no guessing. Tap any term to see what it means in your business.
      </p>
      <div className="mt-3 divide-y divide-outline-variant/20">
        {GLOSSARY.map((g) => (
          <details key={g.term} className="group py-1">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-1 text-sm font-semibold text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary [&::-webkit-details-marker]:hidden">
              <span>{g.term}</span>
              <span aria-hidden="true" className="text-primary transition-transform group-open:rotate-45">
                +
              </span>
            </summary>
            <p className="px-1 pb-3 text-sm leading-relaxed text-on-surface-variant">{g.plain}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export function DssPathCard() {
  return (
    <section aria-labelledby="dss-path-heading" className={cardClass}>
      <h2 id="dss-path-heading" className={headingClass}>
        Digital Sales School — the learning path, plainly
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-on-surface-variant">
        DSS trains your own in-house team to respond, qualify, book and close. CloseCraft does not supply closers
        or setters — we make yours better.
      </p>
      <ol className="mt-4 space-y-3">
        {DSS_LEARNING_PATH.map((step, i) => (
          <li key={step.title} className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-primary/40 bg-primary/10 text-xs font-bold text-primary"
            >
              {i + 1}
            </span>
            <div>
              <p className="text-sm font-semibold text-on-surface">{step.title}</p>
              <p className="text-sm leading-relaxed text-on-surface-variant">{step.plain}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-4 flex flex-wrap gap-3">
        <Link
          href="/dss/dashboard"
          className="inline-flex min-h-11 items-center rounded-xl bg-primary px-4 text-sm font-bold text-on-primary transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          Open Digital Sales School
        </Link>
        <Link
          href="/services"
          className="inline-flex min-h-11 items-center rounded-xl border border-outline-variant/50 px-4 text-sm font-semibold text-on-surface transition hover:bg-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          DSS Team Sprint for your team
        </Link>
      </div>
    </section>
  );
}

export function HelpCard() {
  return (
    <section aria-labelledby="help-heading" className={cardClass}>
      <h2 id="help-heading" className={headingClass}>
        Help centre
      </h2>
      <ul className="mt-3 space-y-1">
        {HELP_LINKS.map((link) => (
          <li key={link.label}>
            {link.external ? (
              <a
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-11 flex-col justify-center rounded-lg px-2 py-1.5 transition hover:bg-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span className="text-sm font-semibold text-primary underline">{link.label}</span>
                <span className="text-sm text-on-surface-variant">{link.detail}</span>
              </a>
            ) : (
              <Link
                href={link.href}
                className="flex min-h-11 flex-col justify-center rounded-lg px-2 py-1.5 transition hover:bg-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span className="text-sm font-semibold text-primary underline">{link.label}</span>
                <span className="text-sm text-on-surface-variant">{link.detail}</span>
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
