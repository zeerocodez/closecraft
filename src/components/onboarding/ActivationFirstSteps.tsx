import React from 'react';
import Link from 'next/link';
import { CheckCircle2, Circle, MessageCircle, Share2, ArrowRight } from 'lucide-react';
import { onboardingNextAction, onboardingProgress } from '@/lib/onboarding/journey';
import { JourneyRail, NextActionCard, primaryActionClass } from './JourneyRail';

interface ActivationFirstStepsProps {
  whatsappConnected: boolean;
  metaConnected: boolean;
  leadCount: number;
  /** Wizard step, so the dominant next action can defer to the questions. */
  step?: number;
  totalSteps?: number;
  qualificationComplete?: boolean;
}

/**
 * Shown at the top of /onboarding, before the qualification questions.
 * Activation comes first for a business that runs ads: enquiries only flow
 * once a channel is connected. All states come from real connection data
 * fetched by the page — this component never guesses.
 *
 * Slice E (29 Dec 2026): framed as the Capture stage of the client
 * journey (Attract → Capture → Respond → Qualify → Book →
 * Close-support → Retain), with one dominant next action that names
 * whose move it is, and semantic colour tokens only — the previous
 * hardcoded near-black panel with white text was unreadable the moment
 * the shell is rendered light.
 */
export default function ActivationFirstSteps({
  whatsappConnected,
  metaConnected,
  leadCount,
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
  const allDone = whatsappConnected && metaConnected && leadCount > 0;

  const channels = [
    {
      icon: MessageCircle,
      title: 'WhatsApp',
      desc: 'Enquiries to your WhatsApp Business number land in your Inbox automatically.',
      isDone: whatsappConnected,
      href: '/settings#whatsapp',
      actionLabel: whatsappConnected ? 'Manage connection' : 'Connect WhatsApp',
    },
    {
      icon: Share2,
      title: 'Meta Lead Ads',
      desc: 'Leads from your Facebook and Instagram ads flow straight into CloseCraft.',
      isDone: metaConnected,
      href: '/settings#meta-ads',
      actionLabel: metaConnected ? 'Manage connection' : 'Connect Meta Ads',
    },
  ];

  return (
    <div className="mx-auto mb-6 w-full max-w-3xl space-y-4 px-4 sm:px-0">
      <JourneyRail currentStage={allDone ? 'respond' : 'capture'} />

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
          <span>{progress}% — channels, questions, first enquiry</span>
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

      {allDone ? (
        <div className="flex items-start gap-3 rounded-2xl border border-primary/30 bg-primary/10 p-4">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          <p className="text-sm leading-relaxed text-on-surface">
            Your channels are connected and enquiries are flowing. The questions below are optional — they help
            personalise CloseCraft to your business, and you can skip them.
          </p>
        </div>
      ) : (
        <section
          aria-labelledby="connect-channels-heading"
          className="space-y-4 rounded-3xl border border-outline-variant/30 bg-surface-container p-5 shadow-sm sm:p-6"
        >
          <div>
            <span className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-primary">
              First — connect your channels
            </span>
            <h2
              id="connect-channels-heading"
              className="mt-3 font-heading text-lg font-bold tracking-tight text-on-surface md:text-xl"
            >
              Your enquiries can&apos;t arrive until a channel is connected
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-on-surface-variant">
              This takes about two minutes, and it is the whole point of CloseCraft: every enquiry from your ads and
              your WhatsApp lands in one Inbox, gets followed up, and gets closed. Connect now, or after the questions
              below — the setup checklist will be waiting on your Overview page either way.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {channels.map((channel) => (
              <div
                key={channel.title}
                className="space-y-2 rounded-2xl border border-outline-variant/30 bg-surface-container-low p-4"
              >
                <div className="flex items-center gap-2">
                  {channel.isDone ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  ) : (
                    <Circle className="h-4 w-4 shrink-0 text-on-surface-variant" aria-hidden="true" />
                  )}
                  <channel.icon className="h-4 w-4 text-primary" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-on-surface">{channel.title}</h3>
                  <span
                    className={`ml-auto text-xs font-bold uppercase tracking-wider ${
                      channel.isDone ? 'text-primary' : 'text-warning'
                    }`}
                  >
                    {channel.isDone ? 'Connected' : 'Not connected'}
                  </span>
                </div>
                <p className="text-sm leading-relaxed text-on-surface-variant">{channel.desc}</p>
                <Link
                  href={channel.href}
                  aria-label={`${channel.actionLabel} (${channel.title})`}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg text-sm font-semibold text-primary transition hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span>{channel.actionLabel}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
