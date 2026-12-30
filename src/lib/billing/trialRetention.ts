/**
 * Trial retention + pay-now intent (30 Dec 2026).
 *
 * Emmanuel: "how do we retain clients after or during trial? what of
 * clients that dont want trial but wants to start payment?"
 *
 * Retention model, in-product (emails already run via trialLifecycle):
 *  - Day 0-2  ACTIVATE: connect WhatsApp, get first enquiry, reply.
 *  - Day 3-5  VALUE: show real counts (enquiries, replies, bookings),
 *             one next action, pay-now always available.
 *  - Day 6-7  CONVERT: days-left is explicit, plan choice + checkout
 *             one click away, never a silent charge.
 *  - Expired  WINBACK: data preserved, reactivate by choosing a plan.
 *
 * Pay-now model: pricing cards carry both doors — "Get Started"
 * (7-day trial, no card) and "Pay now, skip the trial". The intent
 * travels signup -> verify -> /billing?pay=PLAN so a buyer who wants
 * to pay is never forced through a trial they did not ask for.
 * Payment itself still requires an explicit click on Billing
 * (money actions are never auto-fired).
 */

export const PAY_NOW_PLANS = ['STARTER', 'GROWTH', 'SCALE'] as const;
export type PayNowPlan = (typeof PAY_NOW_PLANS)[number];

export type RetentionStage = 'ACTIVATE' | 'VALUE' | 'CONVERT' | 'WINBACK' | 'PAID';

export interface PayNowIntent {
  plan: PayNowPlan;
  market: 'NG' | 'US' | 'GB' | 'CA';
  interval: 'MONTHLY' | 'ANNUAL';
}

const MARKETS = ['NG', 'US', 'GB', 'CA'] as const;

/** Parse + validate pay-now intent from query params. Null = trial door. */
export function parsePayNowIntent(params: {
  intent?: string | null;
  plan?: string | null;
  market?: string | null;
  interval?: string | null;
}): PayNowIntent | null {
  if ((params.intent || '').toLowerCase() !== 'pay') return null;
  const plan = (params.plan || '').toUpperCase();
  if (!(PAY_NOW_PLANS as readonly string[]).includes(plan)) return null;
  const marketRaw = (params.market || 'NG').toUpperCase();
  const market = (MARKETS as readonly string[]).includes(marketRaw)
    ? (marketRaw as PayNowIntent['market'])
    : 'NG';
  const interval = (params.interval || '').toUpperCase() === 'ANNUAL' ? 'ANNUAL' : 'MONTHLY';
  return { plan: plan as PayNowPlan, market, interval };
}

export function payNowBillingHref(intent: PayNowIntent): string {
  return `/billing?pay=${intent.plan}&market=${intent.market}&interval=${intent.interval}`;
}

export function payNowSignupHref(intent: PayNowIntent): string {
  return `/signup?plan=${intent.plan}&intent=pay&market=${intent.market}&interval=${intent.interval}`;
}

export interface SelectedPlanIntent extends PayNowIntent {
  /** pay = skip trial and check out; trial = 7-day trial on this plan. */
  mode: 'pay' | 'trial';
  /** Enterprise is custom-quoted: trial runs on Starter while sales quotes. */
  enterpriseQuote: boolean;
}

/**
 * Parse the plan a pricing card selected, for BOTH doors. Before this,
 * only pay-now carried plan/market/interval; a Growth/Scale trial (or a
 * US/GB/CA trial) silently became a Nigeria Starter trial at signup.
 * Unknown/absent plan = null (plain Starter trial door).
 */
export function parseSelectedPlanIntent(params: {
  intent?: string | null;
  plan?: string | null;
  market?: string | null;
  interval?: string | null;
}): SelectedPlanIntent | null {
  const rawPlan = (params.plan || '').toUpperCase();
  if (!rawPlan) return null;
  const enterpriseQuote = rawPlan === 'ENTERPRISE';
  if (!enterpriseQuote && !(PAY_NOW_PLANS as readonly string[]).includes(rawPlan)) return null;
  const marketRaw = (params.market || 'NG').toUpperCase();
  const market = (MARKETS as readonly string[]).includes(marketRaw)
    ? (marketRaw as PayNowIntent['market'])
    : 'NG';
  const interval = (params.interval || '').toUpperCase() === 'ANNUAL' ? 'ANNUAL' : 'MONTHLY';
  return {
    plan: enterpriseQuote ? 'STARTER' : (rawPlan as PayNowPlan),
    market,
    interval,
    mode: (params.intent || '').toLowerCase() === 'pay' && !enterpriseQuote ? 'pay' : 'trial',
    enterpriseQuote,
  };
}

/** Internal paths only — never an open redirect. */
export function safeInternalPath(value: string | null | undefined): string | null {
  if (!value) return null;
  const v = value.trim();
  if (!v.startsWith('/') || v.startsWith('//') || v.includes('\\')) return null;
  return v;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days left, ceiling so "1 day left" shows until the final hour. */
export function trialDaysLeft(trialEndsAt: Date | string | null | undefined, now: Date): number {
  if (!trialEndsAt) return 0;
  const end = new Date(trialEndsAt).getTime();
  if (!Number.isFinite(end) || end <= now.getTime()) return 0;
  return Math.ceil((end - now.getTime()) / DAY_MS);
}

export function retentionStage(input: {
  status: string;
  trialEndsAt?: Date | string | null;
  paidThroughDate?: Date | string | null;
  now: Date;
}): RetentionStage {
  const status = (input.status || '').toUpperCase();
  if (input.paidThroughDate && new Date(input.paidThroughDate).getTime() > input.now.getTime()) {
    return 'PAID';
  }
  if (status === 'ACTIVE' || status === 'PILOT_INCLUDED') return 'PAID';
  const daysLeft = trialDaysLeft(input.trialEndsAt, input.now);
  if (status !== 'TRIALING' || daysLeft === 0) return 'WINBACK';
  if (daysLeft <= 2) return 'CONVERT';
  if (daysLeft <= 4) return 'VALUE';
  return 'ACTIVATE';
}

export interface RetentionSignals {
  whatsappConnected: boolean;
  leadCount: number;
  hasReplied: boolean;
  appointments: number;
}

export interface RetentionStep {
  key: string;
  label: string;
  done: boolean;
  href: string;
}

/** Value checklist from real signals only — never estimated. */
export function retentionSteps(signals: RetentionSignals): RetentionStep[] {
  return [
    {
      key: 'whatsapp',
      label: 'Connect your WhatsApp number',
      done: signals.whatsappConnected,
      href: '/settings',
    },
    {
      key: 'enquiry',
      label: 'Get your first enquiry in the inbox',
      done: signals.leadCount > 0,
      href: '/inbox',
    },
    {
      key: 'reply',
      label: 'Send your first human reply',
      done: signals.hasReplied,
      href: '/inbox',
    },
    {
      key: 'booking',
      label: 'Book your first call',
      done: signals.appointments > 0,
      href: '/pipeline',
    },
  ];
}

export function retentionHeadline(stage: RetentionStage, daysLeft: number): string {
  switch (stage) {
    case 'ACTIVATE':
      return `${daysLeft} day${daysLeft === 1 ? '' : 's'} left in your free trial — get your first enquiry answered`;
    case 'VALUE':
      return `${daysLeft} days left — here is what your trial has produced so far`;
    case 'CONVERT':
      return daysLeft === 1
        ? 'Your free trial ends tomorrow — choose a plan to keep everything running'
        : `${daysLeft} days left — choose a plan to keep everything running`;
    case 'WINBACK':
      return 'Your trial has ended — your data is preserved, pick a plan to reactivate';
    default:
      return 'You are on a paid plan';
  }
}
