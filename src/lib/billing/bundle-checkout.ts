import { BUNDLE_MARKET_PRICES, BUNDLE_PLANS } from '@/lib/pricing-global';

/**
 * Done-for-you bundle checkout pricing (Emmanuel, 30 Dec 2026):
 * "Get Offer" goes to checkout, not WhatsApp. Prices are resolved
 * here, server-side, from the same central config the pricing cards
 * render — the browser only names the bundle, market and interval,
 * never an amount.
 *
 * Payment shape follows the published pathway: Launch and Growth are
 * fixed-term bundles paid 50% to start and 50% at ads-live, so
 * checkout collects the first half and records the balance due.
 * Scale is a continuation retainer: checkout collects the first
 * month, or the annual price (10 months, ~2 months free).
 */

export type BundleCode = 'LAUNCH' | 'GROWTH' | 'SCALE';
export type BundleMarket = 'NG' | 'US' | 'GB' | 'CA';

export const BUNDLE_MARKET_CURRENCY: Record<BundleMarket, string> = {
  NG: 'NGN',
  US: 'USD',
  GB: 'GBP',
  CA: 'CAD',
};

export const BUNDLE_WORKSPACE_PLAN: Record<BundleCode, 'STARTER' | 'GROWTH' | 'SCALE'> = {
  LAUNCH: 'STARTER',
  GROWTH: 'GROWTH',
  SCALE: 'SCALE',
};

/** Workspace-included term granted when the bundle payment clears. */
export const BUNDLE_TERM_DAYS: Record<BundleCode, number> = {
  LAUNCH: 14,
  GROWTH: 30,
  SCALE: 30,
};

export interface BundleCheckoutQuote {
  bundleCode: BundleCode;
  bundleName: string;
  market: BundleMarket;
  currency: string;
  billingInterval: 'MONTHLY' | 'ANNUAL';
  /** Full bundle price for the term selected. */
  totalAmount: number;
  /** Collected at this checkout. */
  dueToday: number;
  /** Recorded on the invoice, collected later (0 for Scale). */
  balanceDue: number;
  balanceDueLabel: string | null;
  workspacePlan: 'STARTER' | 'GROWTH' | 'SCALE';
  termDays: number;
  description: string;
}

export function resolveBundleCheckoutQuote(input: {
  bundleCode?: string | null;
  market?: string | null;
  billingInterval?: string | null;
}): BundleCheckoutQuote | null {
  const bundleCode = String(input.bundleCode || '').toUpperCase() as BundleCode;
  const plan = BUNDLE_PLANS.find((p) => p.code === bundleCode);
  if (!plan) return null;

  const marketRaw = String(input.market || 'US').toUpperCase();
  const market: BundleMarket = (['NG', 'US', 'GB', 'CA'].includes(marketRaw)
    ? marketRaw
    : 'US') as BundleMarket;
  const currency = BUNDLE_MARKET_CURRENCY[market];
  const annual = bundleCode === 'SCALE' && String(input.billingInterval || '').toUpperCase() === 'ANNUAL';
  const billingInterval = annual ? 'ANNUAL' : 'MONTHLY';

  const unit = BUNDLE_MARKET_PRICES[bundleCode].price[market];
  const totalAmount = annual ? unit * 10 : unit;
  const split = bundleCode !== 'SCALE';
  const dueToday = split ? Math.round((totalAmount / 2) * 100) / 100 : totalAmount;
  const balanceDue = split ? totalAmount - dueToday : 0;

  return {
    bundleCode,
    bundleName: plan.name,
    market,
    currency,
    billingInterval,
    totalAmount,
    dueToday,
    balanceDue,
    balanceDueLabel: split ? 'Balance due at ads-live' : null,
    workspacePlan: BUNDLE_WORKSPACE_PLAN[bundleCode],
    termDays: annual ? 365 : BUNDLE_TERM_DAYS[bundleCode],
    description: split
      ? `CloseCraft ${plan.name} bundle — 50% to start (balance at ads-live)`
      : `CloseCraft ${plan.name} bundle — ${annual ? 'annual (10 months, 2 months free)' : 'first month'}`,
  };
}
