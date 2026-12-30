'use client';

import React from 'react';
import { Globe } from 'lucide-react';

/** Shared pricing controls (30 Dec 2026): one uniform design for both
 * plan types — done-for-you bundles and software-only plans use the
 * exact same market selector and monthly/annual billing toggle so
 * users never have to relearn the pricing page. */
export type MarketCode = 'NG' | 'US' | 'GB' | 'CA';
export type BillingInterval = 'MONTHLY' | 'ANNUAL';

export const MARKET_META: Record<MarketCode, { label: string; symbol: string; currency: string }> = {
  NG: { label: 'Nigeria (NGN)', symbol: '₦', currency: 'NGN' },
  US: { label: 'United States (USD)', symbol: '$', currency: 'USD' },
  GB: { label: 'United Kingdom (GBP)', symbol: '£', currency: 'GBP' },
  CA: { label: 'Canada (CAD)', symbol: 'CA$', currency: 'CAD' },
};

export function PricingControls({
  market,
  onMarketChange,
  interval,
  onIntervalChange,
  ariaLabel,
}: {
  market: MarketCode;
  onMarketChange: (market: MarketCode) => void;
  interval: BillingInterval;
  onIntervalChange: (interval: BillingInterval) => void;
  ariaLabel: string;
}) {
  return (
    <div
      className="flex flex-col md:flex-row items-center justify-between gap-4 p-4 rounded-2xl bg-mkt-bar border border-mkt-bar-line"
      role="group"
      aria-label={ariaLabel}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-mk-muted font-semibold inline-flex items-center gap-1.5 mr-1">
          <Globe size={14} className="text-mk-accent-strong" />
          Market:
        </span>
        {(Object.keys(MARKET_META) as MarketCode[]).map((code) => (
          <button
            key={code}
            type="button"
            onClick={() => onMarketChange(code)}
            aria-pressed={market === code}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              market === code
                ? 'bg-accent-lime text-deep-ink'
                : 'bg-mkt-chip text-mk-muted hover:bg-mkt-chip-hover'
            }`}
          >
            {MARKET_META[code].label}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2 bg-mkt-chip p-1 rounded-xl border border-mkt-interval-line">
        <button
          type="button"
          onClick={() => onIntervalChange('MONTHLY')}
          aria-pressed={interval === 'MONTHLY'}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            interval === 'MONTHLY' ? 'bg-mk-ink text-mk-canvas' : 'text-mk-muted hover:text-mk-ink'
          }`}
        >
          Monthly Billing
        </button>
        <button
          type="button"
          onClick={() => onIntervalChange('ANNUAL')}
          aria-pressed={interval === 'ANNUAL'}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
            interval === 'ANNUAL' ? 'bg-accent-lime text-deep-ink' : 'text-mk-muted hover:text-mk-ink'
          }`}
        >
          <span>Annual Billing</span>
          <span className="px-1.5 py-0.5 rounded bg-deep-ink/15 text-[10px] font-extrabold">
            ~2 Months Free
          </span>
        </button>
      </div>
    </div>
  );
}
