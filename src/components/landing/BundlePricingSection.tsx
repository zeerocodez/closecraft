'use client';

import React, { useState } from 'react';
import { CheckCircle2, MessageCircle, X } from 'lucide-react';
import { BUNDLE_MARKET_PRICES, BUNDLE_PLANS, USD_PAYMENT_NOTE } from '@/lib/pricing-global';
import {
  MARKET_META,
  PricingControls,
  type BillingInterval,
  type MarketCode,
} from './PricingControls';

/**
 * BundlePricingSection — productized bundles: CloseCraft software
 * workspace + done-for-you service in one fixed price, three tiers
 * (Launch / Growth / Scale). Uniform design with the software-only
 * plans (30 Dec 2026): same market selector (Nigeria NGN / United
 * States USD / United Kingdom GBP / Canada CAD), same Monthly /
 * Annual Billing toggle, same card design — only the plan-type label
 * differs, so users are not confused. Scale is monthly (annual =
 * 10 months, ~2 months free); Launch and Growth are fixed-term
 * one-time prices and say so under either toggle. Ad spend is never
 * included and is paid by the client directly to Meta.
 */
export function BundlePricingSection({
  onSelectBundle,
}: {
  onSelectBundle?: (bundleCode: string) => void;
}) {
  const [market, setMarket] = useState<MarketCode>('US');
  const [interval, setInterval] = useState<BillingInterval>('MONTHLY');
  const fmt = (amount: number, code: MarketCode = market) =>
    `${MARKET_META[code].symbol}${amount.toLocaleString()}`;

  return (
    <div id="bundle-pricing">
      <div className="max-w-2xl space-y-3">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-mk-accent">
          Bundle pricing — software + done-for-you service
        </p>
        <h3 className="font-serif-display text-3xl font-semibold tracking-tight text-mk-ink sm:text-4xl">
          One fixed price. The workspace and the team that runs it.
        </h3>
        <p className="text-sm leading-relaxed text-mk-muted sm:text-base">
          Every bundle includes both: CloseCraft (our done-for-you team) and Revenue Engine (your software workspace — inbox, qualification,
          booking and scoreboard — plus the done-for-you service that fills it. No separate
          software bill while we run your pipeline.
        </p>
      </div>

      <div className="mt-8">
        <PricingControls
          market={market}
          onMarketChange={setMarket}
          interval={interval}
          onIntervalChange={setInterval}
          ariaLabel="Done-for-you bundle pricing market and billing interval"
        />
      </div>

      <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {BUNDLE_PLANS.map((plan) => {
          const prices = BUNDLE_MARKET_PRICES[plan.code];
          const monthly = plan.code === 'SCALE';
          const annual = monthly && interval === 'ANNUAL';
          const amount = prices.price[market] * (annual ? 10 : 1);
          const secondaryCode: MarketCode = market === 'NG' ? 'US' : 'NG';
          const secondary = prices.price[secondaryCode] * (annual ? 10 : 1);
          const ctaClass = `w-full py-3 rounded-xl font-extrabold text-xs inline-flex items-center justify-center gap-2 transition-colors ${
            plan.featured
              ? 'bg-accent-lime hover:bg-accent-lime-soft text-deep-ink'
              : 'bg-mkt-cta hover:bg-mkt-cta-hover text-mk-ink border border-mk-line'
          }`;
          return (
            <article
              key={plan.code}
              className={`p-6 rounded-3xl flex flex-col justify-between gap-6 border transition-all ${
                plan.featured
                  ? 'bg-gradient-to-b from-mkt-band to-mkt-band-deep border-mk-accent shadow-2xl shadow-mk-accent/10'
                  : 'bg-mkt-card border-mkt-card-line'
              }`}
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xl font-heading font-extrabold text-mk-ink">{plan.name} bundle</h3>
                  {plan.featured && (
                    <span className="px-2.5 py-0.5 rounded-full bg-accent-lime text-deep-ink text-[10px] font-extrabold uppercase tracking-wider">
                      Flagship
                    </span>
                  )}
                </div>

                <p className="text-xs text-mk-muted leading-relaxed min-h-[38px]">{plan.tagline}</p>

                <div className="pt-1">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-3xl font-mono font-black text-mk-ink">{fmt(amount)}</span>
                    <span className="text-xs text-mk-muted">
                      {monthly ? `/ ${annual ? 'year' : 'month'}` : 'one-time'}
                    </span>
                  </div>
                  <p className="text-[11px] font-mono font-bold text-mk-muted mt-1">
                    {fmt(secondary, secondaryCode)} {market === 'NG' ? 'international' : 'in Nigeria'}
                    {monthly ? ` / ${annual ? 'year' : 'month'}` : ' one-time'} · {plan.period}
                  </p>
                  {annual && (
                    <p className="text-[11px] font-mono font-bold text-mk-accent-strong mt-1">
                      Save {fmt(prices.price[market] * 2)} / year (2 months free)
                    </p>
                  )}
                  {!monthly && interval === 'ANNUAL' && (
                    <p className="text-[11px] font-mono font-bold text-mk-accent-strong mt-1">
                      Fixed-term bundle — one-time price, no annual version
                    </p>
                  )}
                </div>

                <div className="p-3 rounded-xl bg-mk-raised border border-mk-line space-y-1 text-[11px] font-mono text-mk-muted">
                  <div>{plan.software}</div>
                  <div>
                    Renewal optional {fmt(prices.softwareRenewal[market])}/month (
                    {fmt(prices.softwareRenewal[secondaryCode], secondaryCode)}
                    {market === 'NG' ? ' international' : ' in Nigeria'})
                  </div>
                  <div className="text-mk-accent-strong">
                    Ad spend at least {fmt(prices.adSpendFloor[market])} direct to Meta
                  </div>
                </div>
                <p className="text-[11px] leading-relaxed text-mk-muted">
                  Workspace included for the bundle term. Keeping it afterwards is optional;
                  renewal or cancellation is confirmed in writing before any charge. No silent charge.
                  Ad spend is paid by you directly to Meta — we never hold ad money.
                </p>

                <ul className="space-y-2 text-xs text-mk-muted pt-1">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2">
                      <CheckCircle2 size={14} className="text-mk-accent-strong shrink-0 mt-0.5" aria-hidden />
                      <span>{feature}</span>
                    </li>
                  ))}
                  {plan.excluded.map((item) => (
                    <li key={item} className="flex items-start gap-2 text-mk-faint">
                      <X size={14} className="shrink-0 mt-0.5" aria-hidden />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {onSelectBundle ? (
                <button
                  type="button"
                  onClick={() => onSelectBundle(plan.code)}
                  data-cta-location={`bundle-${plan.code.toLowerCase()}`}
                  className={ctaClass}
                >
                  <MessageCircle size={14} aria-hidden />
                  <span>Start With the Free Teardown</span>
                </button>
              ) : (
                <a
                  href={`https://wa.me/2349026365853?text=${encodeURIComponent(
                    `Hello CloseCraft, I want the free Lead Leak Teardown for the ${plan.name} bundle (ref: bundle-${plan.code.toLowerCase()})`,
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-cta-location={`bundle-${plan.code.toLowerCase()}`}
                  className={ctaClass}
                >
                  <MessageCircle size={14} aria-hidden />
                  <span>Start With the Free Teardown</span>
                </a>
              )}
            </article>
          );
        })}
      </div>

      <p className="mt-6 text-sm leading-relaxed text-mk-muted">
        Same pathway in every market — free Lead Leak Teardown first, then the Audit
        (₦50,000 / $149, credited toward the Growth bundle) checks your ticket, margin and
        close-rate maths before any bundle starts. {USD_PAYMENT_NOTE} You own your Page,
        Instagram, ad account, WhatsApp number and data throughout.
      </p>
      <p className="mt-4 rounded-2xl border border-mk-accent/40 bg-mk-accent-soft px-5 py-4 text-sm leading-relaxed text-mk-muted">
        <strong className="text-mk-ink">Every bundle needs a closer on your side.</strong>{' '}
        The owner — or a named member of your team — takes the booked calls and closes the
        sale. CloseCraft qualifies, books, reminds and briefs your closer; we do not supply
        appointment setters or closers in any bundle. No setter or closer yet? DSS trains your
        in-house team first, and the Growth guarantee does not start until closer capacity is
        in place. Graduate placement is future and conditional on certified DSS graduates.
      </p>
    </div>
  );
}
