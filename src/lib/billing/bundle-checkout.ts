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


/**
 * Fit gate before money (whole-system pass, 30 Dec 2026). Emmanuel's
 * pathway is teardown -> fit check -> checkout -> onboarding, but the
 * checkout collected 50% before any fit evidence. The buyer now
 * attests the published fit conditions on the checkout itself; anyone
 * who cannot tick every box is routed to the free teardown instead of
 * paying. The server re-checks the same answers — a browser that skips
 * the form cannot buy the guarantee. Scale additionally requires a
 * completed Growth Sprint on the account (continuation after proof),
 * enforced server-side against the delivery record.
 */
export interface BundleFitQuestion {
  key: string;
  label: string;
}

const FIT_QUESTIONS: Record<BundleCode, BundleFitQuestion[]> = {
  LAUNCH: [
    { key: 'existingAssets', label: 'We already have a Facebook Page and ad account CloseCraft can use.' },
    { key: 'ownWhatsapp', label: 'We have our own WhatsApp Business number for enquiries.' },
    { key: 'responder', label: 'A named person on our team will answer WhatsApp enquiries during the test.' },
    { key: 'adBudget', label: 'We will fund at least ₦75,000 / $250 of ad spend, paid directly to Meta.' },
    { key: 'provenOffer', label: 'Our offer already sells — this is a test of ads, not of whether the offer works.' },
  ],
  GROWTH: [
    { key: 'ticketFloor', label: 'Our offer sells for at least ₦150,000 / $750 (or that in first-year value).' },
    { key: 'adBudget', label: 'We will fund at least ₦150,000 / $500 of ad spend, paid directly to Meta.' },
    { key: 'closer', label: 'The owner or a named closer will take and close the booked calls.' },
    { key: 'calendarCapacity', label: 'Our calendar can take 20 qualified booked calls in 30 days.' },
    { key: 'approvals', label: 'We can approve creative, copy and access within 48 hours when asked.' },
    { key: 'provenOffer', label: 'Our offer already sells and the margin maths can carry fee + ad spend.' },
  ],
  SCALE: [
    { key: 'sprintProof', label: 'We completed a Growth Sprint and reviewed the proof with CloseCraft.' },
    { key: 'closer', label: 'The owner or a named closer will keep taking and closing booked calls.' },
    { key: 'adBudget', label: 'We will keep funding ad spend directly to Meta at the agreed level.' },
    { key: 'approvals', label: 'We can approve creative, copy and access within 48 hours when asked.' },
  ],
};

export function bundleFitQuestions(bundleCode: BundleCode): BundleFitQuestion[] {
  return FIT_QUESTIONS[bundleCode] || [];
}

export function evaluateBundleFit(
  bundleCode: BundleCode,
  answers: Record<string, unknown> | null | undefined,
): { ok: boolean; missing: string[] } {
  const missing = bundleFitQuestions(bundleCode)
    .filter((q) => answers?.[q.key] !== true)
    .map((q) => q.key);
  return { ok: missing.length === 0, missing };
}
