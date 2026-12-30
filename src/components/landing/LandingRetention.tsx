'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, MessageCircle, X } from 'lucide-react';

/**
 * LandingRetention — retain as many landing visitors as honestly possible.
 *
 * Touchpoints and the drop-off each one catches:
 *  1. Scrolls past the hero without acting  -> contextual sticky CTA
 *     (teardown first; once bundle pricing has been seen, Get Offer).
 *  2. Leaves without acting (desktop exit)  -> one exit-intent offer of
 *     the free teardown, with a lower-friction "not ready yet" checklist
 *     path on WhatsApp. Shown at most once every 7 days, never after a
 *     teardown was submitted, never while the teardown modal is open.
 *  3. Returns on a later visit              -> "pick up where you left
 *     off" banner (resume teardown draft if one was started, else
 *     teardown / pricing).
 *  4. Every step fires a funnel event (GA4 + Meta Pixel, no-op when
 *     unset) so drop-off is measured, not guessed: scroll depth,
 *     pricing viewed, sticky/exit/returning shown + clicked, checklist.
 *
 * State lives only in the visitor's own browser (localStorage). No
 * fabricated proof, counts or urgency anywhere in this component.
 */

export const RETENTION_KEY = 'cc-landing-retention-v1';
export const TEARDOWN_DRAFT_KEY = 'cc-teardown-draft-v1';

type RetentionState = {
  firstSeenAt: number;
  lastSeenAt: number;
  visits: number;
  viewedPricing?: boolean;
  startedTeardown?: boolean;
  submittedTeardown?: boolean;
  exitShownAt?: number;
};

function readState(): RetentionState | null {
  try {
    const raw = window.localStorage.getItem(RETENTION_KEY);
    return raw ? (JSON.parse(raw) as RetentionState) : null;
  } catch {
    return null;
  }
}

function writeState(patch: Partial<RetentionState>) {
  try {
    const prev = readState();
    const now = Date.now();
    const next: RetentionState = {
      firstSeenAt: prev?.firstSeenAt ?? now,
      lastSeenAt: now,
      visits: prev?.visits ?? 1,
      ...prev,
      ...patch,
    };
    window.localStorage.setItem(RETENTION_KEY, JSON.stringify(next));
    return next;
  } catch {
    return null;
  }
}

export function markTeardownStarted() {
  writeState({ startedTeardown: true });
}

export function markTeardownSubmitted() {
  writeState({ submittedTeardown: true, startedTeardown: false });
  try {
    window.localStorage.removeItem(TEARDOWN_DRAFT_KEY);
  } catch { /* storage unavailable */ }
}

function trackFunnel(event: string, label: string) {
  try {
    const w = window as any;
    if (typeof w.gtag === 'function') {
      w.gtag('event', event, { event_category: 'landing_retention', event_label: label });
    }
    if (typeof w.fbq === 'function') {
      w.fbq('trackCustom', 'LandingRetention', { event, label });
    }
  } catch { /* analytics must never block the visitor */ }
}

const checklistHref =
  'https://wa.me/2349026365853?text=' +
  encodeURIComponent('Hello CloseCraft, I am not ready for the teardown yet. Please send me the free Lead Leak checklist (ref: not-ready)');

export default function LandingRetention({
  suppressed,
  onTeardown,
}: {
  /** True while the teardown modal is open — never stack prompts. */
  suppressed: boolean;
  onTeardown: (location: string) => void;
}) {
  const [stickyVisible, setStickyVisible] = useState(false);
  const [seenPricing, setSeenPricing] = useState(false);
  const [returning, setReturning] = useState<null | { draft: boolean }>(null);
  const [exitOpen, setExitOpen] = useState(false);
  const depthFired = useRef<Set<number>>(new Set());
  const exitArmedAt = useRef<number>(Date.now());
  const maxDepth = useRef(0);

  // Visit bookkeeping + returning-visitor recognition (once per session).
  useEffect(() => {
    const prev = readState();
    let counted = false;
    try {
      counted = window.sessionStorage.getItem('cc-landing-session') === '1';
      window.sessionStorage.setItem('cc-landing-session', '1');
    } catch { /* ignore */ }
    const isReturning = !!prev && !counted && prev.visits >= 1;
    writeState({ visits: (prev?.visits ?? 0) + (counted ? 0 : 1) });
    if (prev?.viewedPricing) setSeenPricing(true);
    if (isReturning && !prev?.submittedTeardown) {
      let draft = false;
      try {
        draft = !!window.localStorage.getItem(TEARDOWN_DRAFT_KEY);
      } catch { /* ignore */ }
      setReturning({ draft });
      trackFunnel('returning_visitor', draft ? 'with_draft' : 'no_draft');
    }
    trackFunnel('landing_view', isReturning ? 'returning' : 'new');
  }, []);

  // Scroll: depth funnel events, sticky reveal, pricing-viewed context.
  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const total = doc.scrollHeight - window.innerHeight;
      const depth = total > 0 ? Math.round((window.scrollY / total) * 100) : 0;
      maxDepth.current = Math.max(maxDepth.current, depth);
      for (const mark of [25, 50, 75, 90]) {
        if (depth >= mark && !depthFired.current.has(mark)) {
          depthFired.current.add(mark);
          trackFunnel('scroll_depth', String(mark));
        }
      }
      setStickyVisible(window.scrollY > 700);
      const pricing = document.getElementById('bundle-pricing');
      if (pricing) {
        const rect = pricing.getBoundingClientRect();
        if (rect.top < window.innerHeight * 0.7 && rect.bottom > 0) {
          setSeenPricing((was) => {
            if (!was) {
              writeState({ viewedPricing: true });
              trackFunnel('pricing_viewed', 'bundle');
            }
            return true;
          });
        }
      }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Exit intent (desktop): cursor leaves through the top of the window.
  useEffect(() => {
    const onMouseOut = (e: MouseEvent) => {
      if (suppressed || exitOpen) return;
      if (e.relatedTarget || e.clientY > 0) return;
      if (Date.now() - exitArmedAt.current < 15000) return;
      if (maxDepth.current < 15) return;
      const state = readState();
      if (state?.submittedTeardown) return;
      if (state?.exitShownAt && Date.now() - state.exitShownAt < 7 * 24 * 60 * 60 * 1000) return;
      writeState({ exitShownAt: Date.now() });
      setExitOpen(true);
      trackFunnel('exit_intent_shown', 'teardown_offer');
    };
    document.addEventListener('mouseout', onMouseOut);
    return () => document.removeEventListener('mouseout', onMouseOut);
  }, [suppressed, exitOpen]);

  if (suppressed) return null;

  return (
    <>
      {/* Returning visitor: resume, don't restart */}
      {returning && !exitOpen && (
        <div className="fixed inset-x-0 top-24 z-40 px-4" role="region" aria-label="Welcome back">
          <div className="mx-auto flex max-w-2xl flex-wrap items-center gap-3 rounded-2xl border border-mk-line bg-mk-surface px-4 py-3 shadow-xl">
            <p className="min-w-0 flex-1 basis-48 text-sm text-mk-muted">
              <strong className="text-mk-ink">Welcome back.</strong>{' '}
              {returning.draft
                ? 'You started a free teardown — your answers are saved on this device. Continue where you left off.'
                : 'Pick up where you left off: the free teardown finds your 3 biggest leaks in a 15-minute call.'}
            </p>
            <button
              type="button"
              onClick={() => { trackFunnel('returning_click', returning.draft ? 'resume_draft' : 'teardown'); setReturning(null); onTeardown('returning'); }}
              className="min-h-[48px] max-w-full rounded-xl bg-mk-accent px-4 py-2.5 text-sm font-bold text-mk-on-accent transition-all hover:bg-mk-accent-strong active:scale-95"
            >
              {returning.draft ? 'Continue my teardown' : 'Get My Free Teardown'}
            </button>
            <button
              type="button"
              aria-label="Dismiss welcome back"
              onClick={() => setReturning(null)}
              className="inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-lg text-mk-muted hover:text-mk-ink"
            >
              <X size={18} />
            </button>
          </div>
        </div>
      )}

      {/* Contextual sticky CTA: teardown until pricing is seen, then offer */}
      {stickyVisible && !exitOpen && (
        <div className="fixed inset-x-3 bottom-3 z-40 box-border max-w-[calc(100vw-1.5rem)] rounded-2xl border border-mk-line bg-mk-surface/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-2xl backdrop-blur-xl lg:inset-x-auto lg:right-6 lg:bottom-6 lg:w-[min(560px,calc(100vw-3rem))] lg:max-w-[calc(100vw-3rem)] lg:pb-4">
          <div className="mx-auto flex w-full min-w-0 max-w-xl flex-wrap items-center gap-3 lg:max-w-none">
            <p className="min-w-0 flex-1 basis-40 text-xs leading-tight text-mk-muted">
              {seenPricing ? (
                <>
                  <span className="block text-sm font-bold text-mk-ink">Growth Sprint ₦150,000 / $599</span>
                  <span className="block">20 booked calls or we work free</span>
                </>
              ) : (
                <>
                  <span className="block text-sm font-bold text-mk-ink">Free teardown</span>
                  <span className="block">3 leaks · 15-minute call · no pitch if we cannot help</span>
                </>
              )}
            </p>
            {seenPricing ? (
              <a
                href="/checkout?bundle=GROWTH&market=NG&interval=MONTHLY"
                onClick={() => trackFunnel('sticky_click', 'get_offer')}
                data-cta-location="sticky-get-offer"
                className="inline-flex min-h-[52px] max-w-full flex-1 items-center justify-center gap-2 rounded-xl bg-mk-accent px-3 py-3 text-center text-sm font-bold leading-tight text-mk-on-accent shadow-lg shadow-mk-accent/20 transition-all hover:bg-mk-accent-strong active:scale-95 sm:flex-none sm:px-4 sm:text-base"
              >
                <span>Get Offer</span>
                <ArrowRight size={18} />
              </a>
            ) : (
              <button
                type="button"
                onClick={() => { trackFunnel('sticky_click', 'teardown'); onTeardown('sticky'); }}
                data-cta-location="sticky"
                className="inline-flex min-h-[52px] max-w-full flex-1 items-center justify-center gap-2 rounded-xl bg-mk-accent px-3 py-3 text-center text-sm font-bold leading-tight text-mk-on-accent shadow-lg shadow-mk-accent/20 transition-all hover:bg-mk-accent-strong active:scale-95 sm:flex-none sm:px-4 sm:text-base"
              >
                <span>Get My Free Teardown</span>
                <ArrowRight size={18} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Exit intent: one honest last offer + a not-ready path */}
      {exitOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md" role="dialog" aria-modal="true" aria-label="Before you go">
          <div className="relative w-full max-w-md space-y-4 rounded-3xl border border-mk-line bg-mk-surface p-6 text-mk-ink shadow-2xl sm:p-8">
            <button
              type="button"
              aria-label="Close"
              onClick={() => { trackFunnel('exit_intent_dismissed', 'close'); setExitOpen(false); }}
              className="absolute right-3 top-3 inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-lg text-mk-muted hover:text-mk-ink"
            >
              <X size={18} />
            </button>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-mk-accent">Before you go</p>
            <h3 className="font-serif-display text-3xl font-semibold leading-tight">
              See exactly where your enquiries leak. Free.
            </h3>
            <p className="text-sm leading-relaxed text-mk-muted">
              We review your public Page, site and ads, then a 15-minute call: your 3 biggest
              leaks and the next step. If the Sprint cannot work for your offer, we will say so
              before you spend anything.
            </p>
            <button
              type="button"
              onClick={() => { trackFunnel('exit_intent_click', 'teardown'); setExitOpen(false); onTeardown('exit-intent'); }}
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-mk-accent px-4 py-3 text-base font-bold text-mk-on-accent transition-all hover:bg-mk-accent-strong active:scale-95"
            >
              <MessageCircle size={18} />
              <span>Get My Free Lead Leak Teardown</span>
            </button>
            <a
              href={checklistHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackFunnel('exit_intent_click', 'checklist_not_ready')}
              className="flex min-h-[48px] w-full items-center justify-center text-sm font-semibold text-mk-accent underline decoration-mk-accent/40 underline-offset-8"
            >
              Not ready yet? Get the free Lead Leak checklist on WhatsApp
            </a>
            <button
              type="button"
              onClick={() => { trackFunnel('exit_intent_dismissed', 'no_thanks'); setExitOpen(false); }}
              className="min-h-[48px] w-full text-sm text-mk-muted hover:text-mk-ink"
            >
              No thanks
            </button>
          </div>
        </div>
      )}
    </>
  );
}
