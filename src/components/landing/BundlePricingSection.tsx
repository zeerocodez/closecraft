'use client';

import React, { useState } from 'react';
import { Check, Globe, MessageCircle, X } from 'lucide-react';
import { BUNDLE_PLANS, USD_PAYMENT_NOTE, type PricingCurrency } from '@/lib/pricing-global';

const formatPrice = (amount: number, currency: PricingCurrency) =>
  currency === 'NGN' ? `₦${amount.toLocaleString('en-NG')}` : `$${amount.toLocaleString('en-US')}`;

/**
 * BundlePricingSection — productized bundles: CloseCraft software
 * workspace + done-for-you service in one fixed price, three tiers
 * (Launch / Growth / Scale), Nigeria naira or international USD.
 * Bundle price is the approved service price with the matching
 * workspace included for the term; ad spend is never included and is
 * paid by the client directly to Meta.
 */
export function BundlePricingSection({
  onSelectBundle,
}: {
  onSelectBundle?: (bundleCode: string) => void;
}) {
  const [currency, setCurrency] = useState<PricingCurrency>('USD');

  return (
    <div id="bundle-pricing">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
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
        <div
          className="inline-flex shrink-0 items-center gap-1 self-start rounded-full border border-mk-line bg-mk-canvas p-1"
          role="group"
          aria-label="Pricing currency"
        >
          <Globe size={15} className="ml-2 text-mk-muted" aria-hidden />
          {(
            [
              ['NGN', 'Nigeria ₦'],
              ['USD', 'International $'],
            ] as [PricingCurrency, string][]
          ).map(([code, label]) => (
            <button
              key={code}
              type="button"
              onClick={() => setCurrency(code)}
              aria-pressed={currency === code}
              className={`min-h-[44px] rounded-full px-4 text-sm font-bold transition-colors ${
                currency === code
                  ? 'bg-mk-accent text-mk-on-accent'
                  : 'text-mk-muted hover:text-mk-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 items-stretch gap-5 lg:grid-cols-3">
        {BUNDLE_PLANS.map((plan) => (
          <article
            key={plan.code}
            className={`relative flex flex-col overflow-hidden rounded-3xl border bg-mk-canvas shadow-sm ${
              plan.featured
                ? 'border-mk-accent ring-2 ring-mk-accent/40 lg:-translate-y-2'
                : 'border-mk-line'
            }`}
          >
            <div
              className={`px-7 pb-6 pt-7 ${plan.featured ? 'bg-mk-accent text-mk-on-accent' : 'bg-mk-surface'}`}
            >
              <div className="flex items-center justify-between gap-3">
                <p
                  className={`text-xs font-bold uppercase tracking-[0.2em] ${plan.featured ? '' : 'text-mk-faint'}`}
                >
                  {plan.name} bundle
                </p>
                {plan.featured && (
                  <span className="rounded-full bg-mk-canvas px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-mk-accent">
                    Flagship
                  </span>
                )}
              </div>
              <p className="mt-3 font-serif-display text-5xl font-semibold tracking-tight">
                {formatPrice(plan.price[currency], currency)}
              </p>
              <p className={`mt-1 text-sm ${plan.featured ? 'opacity-90' : 'text-mk-muted'}`}>
                {plan.period} · {currency === 'NGN' ? 'Nigeria' : 'international'} ·{' '}
                {formatPrice(plan.price[currency === 'NGN' ? 'USD' : 'NGN'], currency === 'NGN' ? 'USD' : 'NGN')}{' '}
                {currency === 'NGN' ? 'international' : 'in Nigeria'}
              </p>
              <p className={`mt-3 text-sm leading-relaxed ${plan.featured ? 'opacity-90' : 'text-mk-muted'}`}>
                {plan.tagline}
              </p>
            </div>

            <div className="flex flex-1 flex-col px-7 py-6">
              <p className="rounded-xl bg-mk-accent-soft px-4 py-3 text-sm font-semibold text-mk-ink">
                {plan.software}
                <span className="mt-0.5 block text-xs font-normal text-mk-muted">
                  Workspace included for the bundle term. Keeping it afterwards is optional at {formatPrice(plan.softwareRenewal[currency], currency)}/month ({formatPrice(plan.softwareRenewal[currency === 'NGN' ? 'USD' : 'NGN'], currency === 'NGN' ? 'USD' : 'NGN')}{currency === 'NGN' ? ' international' : ' in Nigeria'}); renewal or cancellation is confirmed in writing before any charge. No silent charge.
                </span>
              </p>
              <ul className="mt-5 flex-1 space-y-2.5 text-sm leading-relaxed text-mk-muted">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex gap-2.5">
                    <Check size={18} className="mt-0.5 shrink-0 text-mk-accent" aria-hidden />
                    <span>{feature}</span>
                  </li>
                ))}
                {plan.excluded.map((item) => (
                  <li key={item} className="flex gap-2.5 text-mk-faint">
                    <X size={18} className="mt-0.5 shrink-0" aria-hidden />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-5 text-xs leading-relaxed text-mk-muted">
                Plus ad spend of at least {formatPrice(plan.adSpendFloor[currency], currency)} (
                {formatPrice(plan.adSpendFloor[currency === 'NGN' ? 'USD' : 'NGN'], currency === 'NGN' ? 'USD' : 'NGN')}
                {currency === 'NGN' ? ' international' : ' in Nigeria'}),
                paid by you directly to Meta — we never hold ad money.
              </p>
              {onSelectBundle ? (
                <button
                  type="button"
                  onClick={() => onSelectBundle(plan.code)}
                  data-cta-location={`bundle-${plan.code.toLowerCase()}`}
                  className={`mt-4 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-base font-bold transition-all active:scale-95 ${
                    plan.featured
                      ? 'bg-mk-accent text-mk-on-accent shadow-xl shadow-mk-accent/25 hover:bg-mk-accent-strong'
                      : 'border border-mk-line bg-mk-surface text-mk-ink hover:border-mk-accent hover:text-mk-accent'
                  }`}
                >
                  <MessageCircle size={18} aria-hidden />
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
                  className={`mt-4 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-base font-bold transition-all active:scale-95 ${
                    plan.featured
                      ? 'bg-mk-accent text-mk-on-accent shadow-xl shadow-mk-accent/25 hover:bg-mk-accent-strong'
                      : 'border border-mk-line bg-mk-surface text-mk-ink hover:border-mk-accent hover:text-mk-accent'
                  }`}
                >
                  <MessageCircle size={18} aria-hidden />
                  <span>Start With the Free Teardown</span>
                </a>
              )}
            </div>
          </article>
        ))}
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
