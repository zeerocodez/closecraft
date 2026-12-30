'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { GLOBAL_PRICING } from '@/lib/pricing-global';
import {
  CheckCircle2,
  ArrowRight,
  Globe,
  Sparkles,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
} from 'lucide-react';

type MarketCode = 'NG' | 'US' | 'GB' | 'CA';
type BillingInterval = 'MONTHLY' | 'ANNUAL';

interface PlanView {
  code: 'STARTER' | 'GROWTH' | 'SCALE' | 'ENTERPRISE';
  name: string;
  tagline: string;
  recommended?: boolean;
  ctaLabel: string;
  ctaHref: string;
  prices: Record<MarketCode, number | null>;
  limits: {
    workspaces: string;
    leads: string;
    seats: string;
    aiOps: string;
  };
  features: string[];
}

const MARKET_META: Record<MarketCode, { label: string; symbol: string; currency: string }> = {
  NG: { label: 'Nigeria (NGN)', symbol: '₦', currency: 'NGN' },
  US: { label: 'United States (USD)', symbol: '$', currency: 'USD' },
  GB: { label: 'United Kingdom (GBP)', symbol: '£', currency: 'GBP' },
  CA: { label: 'Canada (CAD)', symbol: 'CA$', currency: 'CAD' },
};

const SAAS_PLANS: PlanView[] = [
  {
    code: 'STARTER',
    name: 'Starter',
    tagline: 'Solo entrepreneurs and early-stage businesses establishing daily follow-up.',
    ctaLabel: 'START FREE',
    ctaHref: '/signup?plan=STARTER',
    prices: { NG: GLOBAL_PRICING.saasStarterMonthly.NGN, US: GLOBAL_PRICING.saasStarterMonthly.USD, GB: 23, CA: 39 }, // GB/CA mirror src/lib/billing/catalog.ts
    limits: {
      workspaces: '1 Workspace',
      leads: '500 Active Leads',
      seats: '2 Team Members',
      aiOps: '200 AI Ops / mo',
    },
    features: [
      'One business workspace',
      'Maximum 500 active leads & contact records',
      'Up to 2 team members',
      'Basic sales pipeline & enquiry triage',
      'Follow-up reminders & basic reporting',
      'Limited AI qualification assistance',
    ],
  },
  {
    code: 'GROWTH',
    name: 'Growth',
    tagline: 'Growing businesses running active acquisition and multi-stage follow-up.',
    recommended: true,
    ctaLabel: 'START FREE',
    ctaHref: '/signup?plan=GROWTH',
    prices: { NG: GLOBAL_PRICING.saasGrowthMonthly.NGN, US: GLOBAL_PRICING.saasGrowthMonthly.USD, GB: 47, CA: 79 }, // GB/CA mirror src/lib/billing/catalog.ts
    limits: {
      workspaces: '1 Workspace',
      leads: '2,000 Active Leads',
      seats: '5 Team Members',
      aiOps: '1,000 AI Ops / mo',
    },
    features: [
      'One business workspace',
      'Maximum 2,000 active leads & segmentation',
      'Up to 5 team members with activity tracking',
      'Multi-channel WhatsApp & web lead management',
      'AI-powered lead qualification & reactivation tools',
      'Automated follow-up workflows & multiple stages',
    ],
  },
  {
    code: 'SCALE',
    name: 'Scale',
    tagline: 'Established sales teams handling high enquiry volumes across multiple pipelines.',
    ctaLabel: 'START FREE',
    ctaHref: '/signup?plan=SCALE',
    prices: { NG: GLOBAL_PRICING.saasScaleMonthly.NGN, US: GLOBAL_PRICING.saasScaleMonthly.USD, GB: 95, CA: 159 }, // GB/CA mirror src/lib/billing/catalog.ts
    limits: {
      workspaces: '1 Workspace (Multi-Pipeline)',
      leads: '10,000 Active Leads',
      seats: '15 Team Members',
      aiOps: '5,000 AI Ops / mo',
    },
    features: [
      'Up to 10,000 active leads & advanced segmentation',
      'Up to 15 team members & team intelligence',
      'Advanced AI qualification & follow-up automation',
      'Multiple independent sales pipelines',
      'Advanced revenue leakage & attribution analytics',
      'Priority support & higher AI allowance',
    ],
  },
  {
    code: 'ENTERPRISE',
    name: 'Enterprise',
    tagline: 'Multi-location organisations requiring custom capacities, branches, and agreed response targets (SLAs).',
    ctaLabel: 'TALK TO SALES',
    ctaHref: '#contact-sales',
    prices: { NG: null, US: null, GB: null, CA: null },
    limits: {
      workspaces: 'Multiple Workspaces / Branches',
      leads: 'Custom Lead Capacity',
      seats: 'Custom Team Capacity',
      aiOps: 'Custom AI Allowance',
    },
    features: [
      'Superadmin-configured lead & seat limits',
      'Multiple workspaces & branch-level isolation',
      'Advanced roles, permissions & audit governance',
      'Custom integrations & bespoke AI workflows',
      'Dedicated onboarding & Service Level Agreements (SLAs)',
      'Custom commercial quotation & invoicing',
    ],
  },
];



export function HomepagePricingSection({ onOpenEnterpriseModal }: { onOpenEnterpriseModal?: () => void }) {
  const [market, setMarket] = useState<MarketCode>('NG');
  const [interval, setInterval] = useState<BillingInterval>('MONTHLY');
  const [showCompare, setShowCompare] = useState(false);

  const meta = MARKET_META[market];

  const formatPlanPrice = (monthlyPrice: number | null) => {
    if (monthlyPrice === null) return 'Custom';
    const effective = interval === 'ANNUAL' ? monthlyPrice * 10 : monthlyPrice;
    return `${meta.symbol}${effective.toLocaleString()}`;
  };

  return (
    <section id="pricing" className="py-20 px-4 sm:px-6 lg:px-8 border-t border-mkt-section-line bg-mkt-canvas">
      <div className="max-w-7xl mx-auto space-y-12">
        {/* Heading + Trial Notice */}
        <div className="text-center max-w-3xl mx-auto space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-mk-accent-soft border border-mk-accent/30 text-mk-accent-strong text-[11px] font-mono font-bold uppercase tracking-wider">
            <Sparkles size={13} />
            <span>Workspace Pricing &amp; Commercial Infrastructure</span>
          </div>

          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-heading font-extrabold tracking-tight text-mk-ink">
            Transparent Pricing Built for Real Revenue Operations
          </h2>

          <p className="text-sm sm:text-base text-mk-muted">
            These are software and system plans — not ad management and not supplied salespeople. Pricing is based primarily on business workspace and usage capacity, not per-user licence penalties.
          </p>

          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-mkt-notice border border-mk-accent/30 text-xs font-semibold text-mk-accent-strong">
            <ShieldCheck size={15} className="text-mk-accent-strong" />
            <span>Experience CloseCraft HQ free for 7 days. No credit card required.</span>
          </div>
        </div>

        {/* Offer B1: The 7-Day Follow-Up Fix */}
        <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-b from-mkt-band to-mkt-band-deep border border-mk-accent/40 text-center space-y-3 shadow-2xl shadow-mk-accent/5">
          <span className="text-[10px] font-mono px-2.5 py-1 rounded-full bg-mk-accent-soft text-mk-accent-strong font-bold uppercase tracking-wider border border-mk-accent/30">
            The 7-Day Follow-Up Fix
          </span>
          <h3 className="text-2xl sm:text-3xl font-heading font-extrabold text-mk-ink tracking-tight">
            You paid for the ads. The enquiries came. Then&hellip; silence.
          </h3>
          <p className="text-sm sm:text-base text-mk-muted leading-relaxed max-w-3xl mx-auto">
            That&apos;s where the sale dies &mdash; not at the advert, in the follow-up. Connect your Meta Ads and WhatsApp,
            get every enquiry into one inbox with a follow-up deadline on each, and let AI draft your replies while you run
            your business. Pick the plan that fits below: 7 days free, no credit card &mdash; the trial cannot silently
            become a charge &mdash; with 5-Day Grace Protection after it ends. Cancel and owe nothing.
          </p>
        </div>

        {/* Regional Currency & Billing Interval Controls */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-4 p-4 rounded-2xl bg-mkt-bar border border-mkt-bar-line">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-mk-muted font-semibold inline-flex items-center gap-1.5 mr-1">
              <Globe size={14} className="text-mk-accent-strong" />
              Market:
            </span>
            {(Object.keys(MARKET_META) as MarketCode[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setMarket(code)}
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
              onClick={() => setInterval('MONTHLY')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                interval === 'MONTHLY' ? 'bg-mk-ink text-mk-canvas' : 'text-mk-muted hover:text-mk-ink'
              }`}
            >
              Monthly Billing
            </button>
            <button
              type="button"
              onClick={() => setInterval('ANNUAL')}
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

        {/* 4 Subscription Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {SAAS_PLANS.map((plan) => {
            const monthly = plan.prices[market];
            const annualSavings = monthly !== null ? monthly * 2 : null;
            const isRecommended = Boolean(plan.recommended);
            const signupHref =
              plan.code === 'ENTERPRISE'
                ? '/signup?plan=ENTERPRISE'
                : `${plan.ctaHref}&market=${market}&interval=${interval}`;

            return (
              <div
                key={plan.code}
                className={`p-6 rounded-3xl flex flex-col justify-between gap-6 border transition-all ${
                  isRecommended
                    ? 'bg-gradient-to-b from-mkt-band to-mkt-band-deep border-mk-accent shadow-2xl shadow-mk-accent/10'
                    : 'bg-mkt-card border-mkt-card-line'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xl font-heading font-extrabold text-mk-ink">{plan.name}</h3>
                    {isRecommended && (
                      <span className="px-2.5 py-0.5 rounded-full bg-accent-lime text-deep-ink text-[10px] font-extrabold uppercase tracking-wider">
                        RECOMMENDED PLAN
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-mk-muted leading-relaxed min-h-[38px]">{plan.tagline}</p>

                  <div className="pt-1">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-3xl font-mono font-black text-mk-ink">
                        {formatPlanPrice(monthly)}
                      </span>
                      {monthly !== null && (
                        <span className="text-xs text-mk-muted">
                          / {interval === 'ANNUAL' ? 'year' : 'month'}
                        </span>
                      )}
                    </div>
                    {monthly !== null && (
                      <p className="text-[11px] font-mono font-bold text-mk-muted mt-1">
                        {market === 'NG'
                          ? `$${(plan.prices.US ?? 0) * (interval === 'ANNUAL' ? 10 : 1)} international`
                          : `₦${(plan.prices.NG ?? 0).toLocaleString()} in Nigeria`}
                        {' '}/ {interval === 'ANNUAL' ? 'year' : 'month'}
                      </p>
                    )}
                    {monthly !== null && interval === 'ANNUAL' && annualSavings !== null && (
                      <p className="text-[11px] font-mono font-bold text-mk-accent-strong mt-1">
                        Save {meta.symbol}{annualSavings.toLocaleString()} / year (2 months free)
                      </p>
                    )}
                    {monthly === null && (
                      <p className="text-[11px] font-mono text-mk-muted mt-1">
                        Custom quotation configured by Superadmin
                      </p>
                    )}
                  </div>

                  <div className="p-3 rounded-xl bg-mk-raised border border-mk-line space-y-1 text-[11px] font-mono text-mk-muted">
                    <div>{plan.limits.workspaces}</div>
                    <div>{plan.limits.leads}</div>
                    <div>{plan.limits.seats}</div>
                    <div className="text-mk-accent-strong">{plan.limits.aiOps}</div>
                  </div>

                  <ul className="space-y-2 text-xs text-mk-muted pt-1">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <CheckCircle2 size={14} className="text-mk-accent-strong shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {plan.code === 'ENTERPRISE' && onOpenEnterpriseModal ? (
                  <button
                    type="button"
                    onClick={onOpenEnterpriseModal}
                    className="w-full py-3 rounded-xl bg-mk-raised hover:bg-mk-line border border-mk-line text-mk-ink font-extrabold text-xs inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <span>{plan.ctaLabel}</span>
                    <ArrowRight size={14} />
                  </button>
                ) : (
                  <Link
                    href={signupHref}
                    className={`w-full py-3 rounded-xl font-extrabold text-xs inline-flex items-center justify-center gap-2 transition-colors ${
                      isRecommended
                        ? 'bg-accent-lime hover:bg-accent-lime-soft text-deep-ink'
                        : 'bg-mkt-cta hover:bg-mkt-cta-hover text-mk-ink border border-mk-line'
                    }`}
                  >
                    <span>{plan.ctaLabel}</span>
                    <ArrowRight size={14} />
                  </Link>
                )}
              </div>
            );
          })}
        </div>

        {/* Expandable Feature Comparison Table */}
        <div className="rounded-2xl bg-mkt-card border-mkt-card-line overflow-hidden">
          <button
            type="button"
            onClick={() => setShowCompare((prev) => !prev)}
            className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-mk-raised transition-colors cursor-pointer"
          >
            <div>
              <span className="text-sm font-bold text-mk-ink">Compare SaaS Plan Capacities &amp; Governance</span>
              <p className="text-xs text-mk-muted">
                Workspaces, active lead caps, team seats, AI operations, and Service Level Agreement (SLA) protections
              </p>
            </div>
            {showCompare ? <ChevronUp size={18} className="text-mk-muted" /> : <ChevronDown size={18} className="text-mk-muted" />}
          </button>

          {showCompare && (
            <div className="overflow-x-auto border-t border-mkt-card-line">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-mkt-table-head text-mk-muted border-b border-mkt-card-line">
                    <th className="p-4 font-bold">Capability</th>
                    <th className="p-4 font-bold">Starter</th>
                    <th className="p-4 font-bold text-mk-accent-strong">Growth</th>
                    <th className="p-4 font-bold">Scale</th>
                    <th className="p-4 font-bold">Enterprise</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-mkt-table-line text-mk-muted">
                  <tr>
                    <td className="p-4 font-semibold text-mk-ink">Business Workspaces</td>
                    <td className="p-4">1</td>
                    <td className="p-4">1</td>
                    <td className="p-4">1 (Multi-Pipeline)</td>
                    <td className="p-4">Multiple / Branches</td>
                  </tr>
                  <tr>
                    <td className="p-4 font-semibold text-mk-ink">Active Leads Cap</td>
                    <td className="p-4 font-mono">500</td>
                    <td className="p-4 font-mono text-mk-accent-strong font-bold">2,000</td>
                    <td className="p-4 font-mono">10,000</td>
                    <td className="p-4 font-mono">Configurable</td>
                  </tr>
                  <tr>
                    <td className="p-4 font-semibold text-mk-ink">Team Seats</td>
                    <td className="p-4 font-mono">2</td>
                    <td className="p-4 font-mono">5</td>
                    <td className="p-4 font-mono">15</td>
                    <td className="p-4 font-mono">Configurable</td>
                  </tr>
                  <tr>
                    <td className="p-4 font-semibold text-mk-ink">AI Qualification &amp; Metering</td>
                    <td className="p-4">200 AI ops / mo</td>
                    <td className="p-4">1,000 AI ops / mo</td>
                    <td className="p-4">5,000 AI ops / mo</td>
                    <td className="p-4">Custom Workflows &amp; Cap</td>
                  </tr>
                  <tr>
                    <td className="p-4 font-semibold text-mk-ink">Trial &amp; Grace Protection</td>
                    <td className="p-4" colSpan={4}>
                      7-day free trial · 5-day payment grace period · Existing customer data is never deleted on expiry
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Platform Upgrade Phase 3: the Lead Recovery and Sales Enablement
            pricing streams moved to their own page (/pricing/services),
            rendered by ServicesPricingSection. Copy and values moved verbatim. */}
      </div>
    </section>
  );
}
