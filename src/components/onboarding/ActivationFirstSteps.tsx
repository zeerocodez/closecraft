import React from 'react';
import Link from 'next/link';
import { CheckCircle2, ArrowRight } from 'lucide-react';
import { onboardingNextAction, onboardingProgress } from '@/lib/onboarding/journey';
import { JourneyRail, NextActionCard, primaryActionClass } from './JourneyRail';

interface ActivationFirstStepsProps {
  whatsappConnected: boolean;
  metaConnected: boolean;
  leadCount: number;
  /** Real human replies sent from the Inbox. */
  replyCount?: number;
  /** Wizard step, kept for callers that still pass it. */
  step?: number;
  totalSteps?: number;
  qualificationComplete?: boolean;
}

/**
 * Top of /onboarding: the shortest path to value, three numbered steps.
 *
 * 30 Dec 2026 dropout fix — the old panel stacked channel cards, a tour,
 * a long qualification wizard and five guide cards, and treated Meta
 * Lead Ads as a blocking step. A new client now sees exactly where they
 * are, the one dominant next action, and what happens after it:
 *   1. Connect your WhatsApp number (number only, no IDs or tokens)
 *   2. See your first enquiry (send yourself a test message)
 *   3. Reply → qualify → book in the Inbox, guided at the top
 * Meta Lead Ads is offered as an optional extra, never a gate.
 * All done-states come from real connection/lead data from the page.
 */
export default function ActivationFirstSteps({
  whatsappConnected,
  metaConnected,
  leadCount,
  replyCount = 0,
  step = 1,
  totalSteps = 3,
  qualificationComplete = false,
}: ActivationFirstStepsProps) {
  const state = {
    whatsappConnected,
    metaConnected,
    leadCount,
    step,
    totalSteps,
    qualificationComplete,
  };
  const nextAction = onboardingNextAction(state);
  const progress = onboardingProgress(state);

  const steps = [
    {
      title: 'Connect your WhatsApp number',
      desc: 'You only need your WhatsApp number — no account IDs, no tokens. We guide you through it.',
      isDone: whatsappConnected,
      href: '/settings#whatsapp',
      actionLabel: whatsappConnected ? 'Manage connection' : 'Connect WhatsApp',
    },
    {
      title: 'See your first enquiry',
      desc: 'Send a test message to your business number from another phone. It lands in your Inbox within moments.',
      isDone: leadCount > 0,
      href: '/inbox',
      actionLabel: 'Open my Inbox',
    },
    {
      title: 'Reply, qualify, book',
      desc: 'Open a conversation and follow Your next step at the top. AI drafts, you edit and send — nothing goes out automatically.',
      isDone: replyCount > 0,
      href: '/inbox',
      actionLabel: 'Work my Inbox',
    },
  ];
  const currentIndex = steps.findIndex((s) => !s.isDone);

  return (
    <div className="mx-auto mb-6 w-full max-w-3xl space-y-4 px-4 sm:px-0">
      <div>
        <h1 className="font-heading text-2xl font-extrabold tracking-tight text-on-surface">
          Welcome — let&apos;s get your first enquiry answered
        </h1>
        <p className="mt-1 text-sm leading-relaxed text-on-surface-variant">
          Three short steps. Do them in order; everything else on this page is optional and can wait.
        </p>
      </div>

      <div className="grid gap-3 rounded-2xl border border-outline-variant/30 bg-surface-container p-4 text-sm leading-relaxed sm:grid-cols-3 sm:p-5" aria-label="What you get and who does what">
        <p><strong className="text-on-surface">CloseCraft — our team.</strong><br /><span className="text-on-surface-variant">Done-for-you service: we run ads, answer and qualify enquiries, and book calls (on a bundle).</span></p>
        <p><strong className="text-on-surface">Revenue Engine — your software.</strong><br /><span className="text-on-surface-variant">Your workspace: inbox, pipeline, bookings and scoreboard, so you see every enquiry and result.</span></p>
        <p><strong className="text-on-surface">Your job.</strong><br /><span className="text-on-surface-variant">Approve creative and offers within 48 hours, fund ads direct to Meta, and take and close the booked calls.</span></p>
      </div>

      <JourneyRail currentStage={whatsappConnected ? 'respond' : 'capture'} />

      <NextActionCard
        nextAction={nextAction}
        action={
          nextAction.href ? (
            <Link href={nextAction.href} className={primaryActionClass}>
              <span>{nextAction.ctaLabel}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          ) : undefined
        }
      />

      <div>
        <div className="flex items-center justify-between gap-3 text-xs text-on-surface-variant">
          <span className="font-semibold">Setup progress</span>
          <span>{progress}% — WhatsApp, first enquiry, optional questions</span>
        </div>
        <div
          role="progressbar"
          aria-label="Setup progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
          className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-container-high"
        >
          <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progress}%` }} />
        </div>
      </div>

      <ol className="space-y-3" aria-label="Setup steps">
        {steps.map((s, i) => {
          const isCurrent = i === currentIndex;
          return (
            <li
              key={s.title}
              aria-current={isCurrent ? 'step' : undefined}
              className={`flex gap-3 rounded-2xl border p-4 sm:p-5 ${
                isCurrent
                  ? 'border-primary/50 bg-primary/[0.06]'
                  : 'border-outline-variant/30 bg-surface-container'
              }`}
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                  s.isDone
                    ? 'bg-primary text-on-primary'
                    : isCurrent
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-container-high text-on-surface-variant'
                }`}
                aria-hidden="true"
              >
                {s.isDone ? <CheckCircle2 className="h-4 w-4" /> : i + 1}
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-on-surface sm:text-base">
                  {s.title}
                  {s.isDone && <span className="ml-2 text-xs font-semibold text-primary">Done</span>}
                  {isCurrent && !s.isDone && (
                    <span className="ml-2 text-xs font-semibold text-primary">You are here</span>
                  )}
                </h2>
                <p className="mt-0.5 text-sm leading-relaxed text-on-surface-variant">{s.desc}</p>
                {isCurrent && (
                  <Link
                    href={s.href}
                    className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-lg text-sm font-bold text-primary transition hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <span>{s.actionLabel}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      <p className="rounded-2xl border border-outline-variant/30 bg-surface-container p-4 text-sm leading-relaxed text-on-surface-variant">
        {metaConnected ? (
          <>Meta Lead Ads is connected — ad leads flow into the same Inbox. Manage it in Settings.</>
        ) : (
          <>
            <strong className="text-on-surface">Optional, later:</strong> connect Meta Lead Ads so Facebook and
            Instagram ad leads land in the same Inbox. It never blocks setup.{' '}
            <Link
              href="/settings#meta-ads"
              className="font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Connect Meta Ads
            </Link>
          </>
        )}
      </p>
    </div>
  );
}
