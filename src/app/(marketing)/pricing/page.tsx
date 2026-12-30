import React from 'react';
import Link from 'next/link';
import { ArrowRight, Check, X } from 'lucide-react';
import { BundlePricingSection } from '@/components/landing/BundlePricingSection';
import { HomepagePricingSection } from '@/components/landing/HomepagePricingSection';
import MarketingHeader from '@/components/marketing/MarketingHeader';
import MarketingFooter from '@/components/marketing/MarketingFooter';

export const metadata = {
  title: 'Pricing — Done-For-You Bundles & Software Plans',
  alternates: {
    canonical: 'https://www.closecrafthq.com/pricing',
  },
  description:
    'Two ways to buy CloseCraft HQ. Done-for-you bundles (our team runs ads, qualifies and books; Revenue Engine workspace included): Launch ₦90,000 / $349, Growth ₦150,000 / $599, Scale ₦200,000 / $799 monthly. Software-only Revenue Engine plans (you run your own ads): Starter ₦25,000/mo, Growth ₦50,000/mo, Scale ₦100,000/mo ($29/$59/$119), Enterprise custom. 7-day free trial on software, no credit card.',
  openGraph: {
    title: 'CloseCraft HQ Pricing | Done-For-You Bundles & Software Plans',
    url: 'https://www.closecrafthq.com/pricing',
    description:
      'Done-for-you bundles with the workspace included, or software-only Revenue Engine plans where you run your own ads. Transparent pricing in naira and USD.',
  },
};

const COMPARISON: { label: string; doneForYou: string; software: string }[] = [
  { label: 'Who runs your ads?', doneForYou: 'Our team builds and runs them', software: 'You run your own ads' },
  { label: 'Who answers enquiries?', doneForYou: 'Named human responder on our team, within 15 minutes in coverage', software: 'You and your team, in the inbox' },
  { label: 'Who qualifies and books calls?', doneForYou: 'Our team, against your signed criteria', software: 'You, using the pipeline and booking tools' },
  { label: 'Revenue Engine workspace', doneForYou: 'Included for the bundle term, no separate software bill', software: 'This is what you are buying' },
  { label: 'Who closes the sale?', doneForYou: 'You — owner or your named closer (every bundle needs a closer on your side)', software: 'You — owner or your named closer' },
  { label: 'Ad spend', doneForYou: 'Paid by you directly to Meta, never held by us', software: 'Paid by you directly to Meta' },
  { label: 'Price shape', doneForYou: 'One fixed bundle price per term', software: 'Monthly subscription, 7-day free trial' },
];

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-mkt-canvas text-mk-ink font-sans">
      {/* Top Navbar */}
      <MarketingHeader />

      <main className="pt-20">
        {/* Two ways to buy — pick your plan type first */}
        <section className="bg-mkt-canvas px-4 pt-10 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <h1 className="font-serif-display text-3xl font-semibold tracking-tight text-mk-ink sm:text-4xl">
              Two ways to buy. Pick the one that fits how you work.
            </h1>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <a
                href="#done-for-you-pricing"
                className="rounded-2xl border-2 border-mk-accent bg-mk-accent-soft p-6 transition-colors hover:border-mk-accent-strong"
              >
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-mk-accent">
                  Plan type 1 · Done-for-you bundles
                </p>
                <p className="mt-2 text-base font-bold text-mk-ink">
                  We run it for you — CloseCraft team + Revenue Engine included
                </p>
                <p className="mt-2 text-sm leading-relaxed text-mk-muted">
                  Our team runs your ads, answers and qualifies enquiries, and books the calls.
                  Your Revenue Engine workspace is included for the bundle term — no separate
                  software bill. Launch ₦90,000 / $349 · Growth ₦150,000 / $599 · Scale
                  ₦200,000 / $799 per month.
                </p>
                <p className="mt-3 text-sm font-bold text-mk-accent">See done-for-you pricing ↓</p>
              </a>
              <a
                href="#software-pricing"
                className="rounded-2xl border border-mk-line bg-mkt-canvas p-6 transition-colors hover:border-mk-accent"
              >
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-mk-accent">
                  Plan type 2 · Software only
                </p>
                <p className="mt-2 text-base font-bold text-mk-ink">
                  You run it — Revenue Engine workspace only
                </p>
                <p className="mt-2 text-sm leading-relaxed text-mk-muted">
                  You get the workspace (inbox, pipeline, booking, scoreboard) and run your own
                  ads. We do not run ads or answer enquiries on a software-only plan. Starter
                  ₦25,000 / $29 · Growth ₦50,000 / $59 · Scale ₦100,000 / $119 per month, 7-day
                  free trial.
                </p>
                <p className="mt-3 text-sm font-bold text-mk-accent">See software pricing ↓</p>
              </a>
            </div>
          </div>
        </section>

        {/* Plan type 1: done-for-you bundles */}
        <section id="done-for-you-pricing" className="scroll-mt-24 bg-mkt-canvas px-4 py-14 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <p className="mb-6 inline-flex items-center gap-2 rounded-full bg-mk-accent px-4 py-1.5 text-xs font-bold uppercase tracking-[0.18em] text-mk-on-accent">
              <Check size={14} aria-hidden /> Plan type 1 · Done-for-you — we run ads, qualify &amp; book
            </p>
            <BundlePricingSection />
          </div>
        </section>

        {/* Side-by-side difference */}
        <section className="border-t border-mkt-section-line bg-mkt-canvas px-4 py-14 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <h2 className="font-serif-display text-2xl font-semibold tracking-tight text-mk-ink sm:text-3xl">
              Done-for-you vs software-only — the difference in one table
            </h2>
            <div className="mt-6 overflow-x-auto rounded-2xl border border-mk-line">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="bg-mk-surface">
                    <th scope="col" className="px-5 py-4 font-bold text-mk-ink"></th>
                    <th scope="col" className="px-5 py-4 font-bold text-mk-ink">
                      Done-for-you bundle
                      <span className="block text-xs font-normal text-mk-muted">CloseCraft team + Revenue Engine included</span>
                    </th>
                    <th scope="col" className="px-5 py-4 font-bold text-mk-ink">
                      Software only
                      <span className="block text-xs font-normal text-mk-muted">Revenue Engine workspace, you run it</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARISON.map((row) => (
                    <tr key={row.label} className="border-t border-mk-line">
                      <th scope="row" className="px-5 py-4 font-semibold text-mk-ink">{row.label}</th>
                      <td className="px-5 py-4 leading-relaxed text-mk-muted">{row.doneForYou}</td>
                      <td className="px-5 py-4 leading-relaxed text-mk-muted">{row.software}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-mk-muted">
              Either way, closing stays with you: we do not supply appointment setters or closers
              in any bundle or software plan. No setter or closer yet? DSS trains your in-house
              team first, and the Growth bundle guarantee does not start until closer capacity is
              in place.
            </p>
          </div>
        </section>

        {/* Plan type 2: software only */}
        <section id="software-pricing" className="scroll-mt-24 bg-mkt-canvas px-4 pt-14 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <p className="inline-flex items-center gap-2 rounded-full border border-mk-line bg-mk-surface px-4 py-1.5 text-xs font-bold uppercase tracking-[0.18em] text-mk-ink">
              <X size={14} aria-hidden /> Plan type 2 · Software only — you run your own ads
            </p>
            <p className="mt-4 max-w-3xl text-sm leading-relaxed text-mk-muted sm:text-base">
              <strong className="text-mk-ink">Software plans below — Revenue Engine only.</strong>{' '}
              You get the workspace (inbox, pipeline, booking, scoreboard) and run your own ads.
              We do not run ads or answer enquiries on a software-only plan. Want the team to run
              it instead? <a href="#done-for-you-pricing" className="font-bold text-mk-accent underline">See done-for-you bundles above</a>.
            </p>
          </div>
        </section>

        <HomepagePricingSection />

        {/* Phase 3: services pricing lives one click deeper, on its own page */}
        <section className="border-t border-mkt-section-line bg-mkt-canvas px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-7xl flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="font-heading text-2xl font-extrabold tracking-tight text-mk-ink">
              Services Pricing
            </h2>
            <Link
              href="/pricing/services"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 self-start rounded-xl bg-accent-lime px-6 text-sm font-black text-deep-ink transition-colors hover:bg-accent-lime-soft sm:self-auto"
            >
              LEAD RECOVERY &amp; SALES ENABLEMENT PRICING <ArrowRight size={16} />
            </Link>
          </div>
        </section>
      </main>

      <MarketingFooter />
    </div>
  );
}
