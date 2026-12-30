'use client';

import React from 'react';
import Link from 'next/link';
import { Briefcase, Check } from 'lucide-react';

/**
 * Productized service packages (Emmanuel, 30 Dec 2026): every service is a
 * fixed package — fixed scope, fixed timeline, named deliverables, published
 * price in Nigeria (₦) and internationally ($), and written terms. No custom
 * chaos, no hourly billing, no scope invented on a sales call.
 *
 * Setters & closers provision, honestly framed: DSS trains appointment
 * setters and closers (client in-house teams now, via DSS Team Sprint);
 * supervised graduate placement is future and conditional on Cohort 1 proof.
 * CloseCraft does not currently supply setters or closers, and no package
 * below claims otherwise.
 *
 * International clients are invoiced in USD (Grey Business USD account;
 * details on the invoice, never published here). Ad spend is always paid by
 * the client directly to Meta. Invoice currency is locked at checkout.
 */
export type PackageMarket = 'NG' | 'INTL';

export interface ProductPackage {
  id: string;
  name: string;
  ngn: string;
  usd: string;
  timeline: string;
  deliverables: string[];
  terms: string;
  cta: string;
  href: string;
  flagship?: boolean;
}

export const PRODUCT_PACKAGES: ProductPackage[] = [
  {
    id: 'teardown',
    name: 'Free Lead Leak Teardown',
    ngn: 'Free',
    usd: 'Free',
    timeline: '3 leaks + fit verdict, no call needed to start',
    deliverables: [
      'Review of your Page, Instagram or website and WhatsApp intake path',
      'Your 3 biggest enquiry-to-booking leaks, with evidence',
      'Your offer graded A–D on 8 criteria — with a redone offer statement if it needs work before ads',
      'Fix order and an honest fit verdict — including “do not proceed”',
    ],
    terms: 'No obligation. If the Sprint maths fails for your business, we say so.',
    cta: 'Get my free teardown',
    href: '/audit',
  },
  {
    id: 'audit',
    name: 'Lead Leak Audit',
    ngn: '₦50,000',
    usd: '$149',
    timeline: '48-hour clock starts when your records are complete',
    deliverables: [
      'Measured funnel with denominators — unmeasured stages named, never guessed',
      'Eight-zone leak scorecard with evidence and a written fix plan',
      'Sprint eligibility decision against the maths gate',
    ],
    terms: 'Credited in full toward the Sprint when you proceed within 30 days.',
    cta: 'Start with the Audit',
    href: '/audit',
  },
  {
    id: 'sprint',
    name: '30-Day Qualified Pipeline Sprint',
    ngn: '₦150,000',
    usd: '$599',
    timeline: '30 days from ads-live · 50% to start, 50% at ads-live',
    deliverables: [
      'Foundation built or fixed with you: Page, Instagram, ad account, landing/funnel — you own every asset, subject to Meta approval and your documents',
      'Meta ads created and run to your WhatsApp; enquiries acknowledged instantly, named human reply within 15 minutes in agreed coverage',
      'Qualification against criteria you approve; booked into your calendar when a prospect qualifies; reminders inside the 24-hour window, template reminders outside it once Meta approves the template on your number',
      'Weekly scoreboard: enquiries → qualified → booked → showed, with denominators',
    ],
    terms:
      'Guarantee: 20 qualified booked calls in 30 days from ads-live, or we work free up to 30 more days (you keep funding ads), then a pro-rata fee credit. Fit gate: ticket ₦150,000+ / $750+, ad spend at least ₦150,000 / $500 over 30 days paid by you directly to Meta, 1 offer / 1 location / 150-lead cap. Booked calls are guaranteed on those terms — never a revenue guarantee.',
    cta: 'Check my fit',
    href: '/audit',
    flagship: true,
  },
  {
    id: 'continuation',
    name: 'Continuation',
    ngn: '₦200,000/mo',
    usd: '$799/mo',
    timeline: 'Monthly, after Sprint proof · no lock-in',
    deliverables: [
      'Ads, WhatsApp response, qualification and booking kept running',
      'Weekly scoreboard and monthly optimisation review',
      'Your assets, data and number stay yours — leave with everything',
    ],
    terms: 'Offered only after a Sprint proves the numbers. Ad spend stays paid by you directly to Meta.',
    cta: 'Start with the Sprint',
    href: '/audit',
  },
  {
    id: 'ads-only',
    name: 'Ads-Only',
    ngn: '₦75,000 setup + ₦125,000/mo',
    usd: '$199 setup + $499/mo',
    timeline: 'Setup, then monthly management',
    deliverables: [
      'Full campaign setup: objective, audiences, placements, creative, copy, tracking',
      'Weekly kill / iterate / scale decisions against agreed rules',
      'Plain-English reporting — no vanity metrics',
    ],
    terms: 'No booking guarantee — your team handles enquiries. Ad spend paid by you directly to Meta; we never hold ad money.',
    cta: 'Request Ads-Only',
    href: '/services/lead-generation',
  },
  {
    id: 'ads-test',
    name: '14-Day Ads Test',
    ngn: '₦90,000',
    usd: '$349',
    timeline: '14 days · ad spend at least ₦75,000 / $250',
    deliverables: [
      'One offer, one audience test, wired to your WhatsApp or landing page',
      'Enquiries and qualified conversations measured; ad spend reconciled from Ads Manager, cost shown as not yet measured until reconciled',
      'Written verdict: scale, fix, or stop — before you commit to a Sprint',
    ],
    terms: 'A paid test, not a guarantee. Your team answers WhatsApp in the inbox with our setup during the test. Your own WhatsApp Business number is required; connection and any template approval are completed before ads-live. Ad spend paid by you directly to Meta.',
    cta: 'Run the test',
    href: '/services/lead-generation',
  },
  {
    id: 'setter-training',
    name: 'Setter Training & System',
    ngn: 'Priced per team after assessment',
    usd: 'Priced per team after assessment',
    timeline: '4 weeks · DSS Team Sprint, setter track',
    deliverables: [
      'Your in-house appointment setters trained on your own pipeline: speed-to-lead, qualification, booking',
      'Qualification script, routing, response deadlines and calendar/reminder system installed',
      'Per-rep scorecards against the DSS rubric (pass 12 of 16) and a manager playbook',
    ],
    terms:
      'We train your setters — we do not currently supply appointment setters. Graduate placement is future and conditional (see below).',
    cta: 'Request a team assessment',
    href: '/services/appointment-setting',
  },
  {
    id: 'closer-coaching',
    name: 'Closing Coaching',
    ngn: 'Priced per team after assessment',
    usd: 'Priced per team after assessment',
    timeline: '4 weeks · DSS Team Sprint, closer track',
    deliverables: [
      'Your in-house closers coached on discovery, objection handling and closing drills',
      'Call briefs, follow-up cadences and pipeline governance in CloseCraft',
      'Per-rep scorecards against the DSS rubric (pass 12 of 16); no earnings guarantee',
    ],
    terms:
      'We coach your closers — we are not the closers, and we do not currently supply closers. You close; we build the system and the skill.',
    cta: 'Request a team assessment',
    href: '/services/sales-closing',
  },
  {
    id: 'placement',
    name: 'DSS Graduate Placement',
    ngn: 'Future, conditional — interest list only',
    usd: 'Future, conditional — interest list only',
    timeline: 'Opens only when certified graduates exist',
    deliverables: [
      'First interview access to certified DSS setters and closers when Cohort 1 proof exists',
      'Supervised Stage 5 standard before any placement is offered',
      'Written pay terms agreed before any start — no pure-commission placements',
    ],
    terms:
      'No dates, counts or hire guarantee today. Any future employer pays the graduate directly; CloseCraft holds no placement money.',
    cta: 'Join the interest list',
    href: '/services/dss',
  },
];

export function ProductPackages({
  market = 'NG',
  only,
}: {
  market?: PackageMarket;
  only?: string[];
}) {
  const packages = only
    ? PRODUCT_PACKAGES.filter((pkg) => only.includes(pkg.id))
    : PRODUCT_PACKAGES;
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      {packages.map((pkg) => (
        <div
          key={pkg.id}
          className={`p-4 rounded-xl bg-mkt-tier border space-y-2 ${
            pkg.flagship ? 'border-mk-accent/60' : 'border-mk-line'
          }`}
        >
          <div className="text-xs font-bold text-mk-ink flex items-center gap-1.5">
            <Briefcase size={12} className="text-mk-accent-strong" />
            <span>{pkg.name}</span>
            {pkg.flagship && (
              <span className="text-[9px] font-mono uppercase tracking-wider text-mk-accent-strong">
                Flagship
              </span>
            )}
          </div>
          <div className="text-sm font-mono font-extrabold text-mk-accent-strong">
            {market === 'NG' ? pkg.ngn : pkg.usd}
          </div>
          <p className="text-[11px] font-semibold text-mk-ink">{pkg.timeline}</p>
          <ul className="space-y-1">
            {pkg.deliverables.map((item) => (
              <li key={item} className="flex gap-1.5 text-[11px] text-mk-muted leading-relaxed">
                <Check size={11} className="text-mk-accent-strong shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-mk-muted leading-relaxed">{pkg.terms}</p>
          <Link
            href={pkg.href}
            className="inline-block px-3 py-1.5 rounded-lg bg-accent-lime hover:bg-accent-lime-soft text-deep-ink font-extrabold text-[11px]"
          >
            {pkg.cta}
          </Link>
        </div>
      ))}
    </div>
  );
}

export default ProductPackages;
