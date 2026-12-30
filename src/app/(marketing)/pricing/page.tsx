import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { HomepagePricingSection } from '@/components/landing/HomepagePricingSection';
import MarketingHeader from '@/components/marketing/MarketingHeader';
import MarketingFooter from '@/components/marketing/MarketingFooter';

export const metadata = {
  title: 'Pricing & Commercial Infrastructure',
  alternates: {
    canonical: 'https://www.closecrafthq.com/pricing',
  },
  description:
    'CloseCraft HQ software pricing in naira and USD: Starter ₦25,000 / $29 monthly, Growth ₦50,000 / $59 monthly, Scale ₦100,000 / $119 monthly, Enterprise custom. 7-day free trial, no credit card. Done-for-you bundle pricing is on the homepage.',
  openGraph: {
    title: 'CloseCraft HQ Pricing | Workspace Subscriptions, Growth Services & Lead Recovery',
    url: 'https://www.closecrafthq.com/pricing',
    description:
      'Transparent workspace-based SaaS plans across NGN, USD, GBP, and CAD with ~2 months free on annual billing, plus Bachs.io invoicing and verified-payment sales enablement.',
  },
};

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-mkt-canvas text-mk-ink font-sans">
      {/* Top Navbar */}
      <MarketingHeader />

      <main className="pt-20">
        <section className="bg-mkt-canvas px-4 pt-10 sm:px-6 lg:px-8">
          <div className="mx-auto grid max-w-7xl gap-3 rounded-2xl border border-mk-line bg-mkt-canvas p-6 text-sm leading-relaxed text-mk-muted sm:grid-cols-2">
            <p><strong className="text-mk-ink">Software plans below — Revenue Engine only.</strong> You get the workspace (inbox, pipeline, booking, scoreboard) and run your own ads. We do not run ads or answer enquiries on a software-only plan.</p>
            <p><strong className="text-mk-ink">Done-for-you bundles — CloseCraft + Revenue Engine.</strong> Our team runs ads, qualifies and books, and your Revenue Engine workspace is included for the bundle term. <Link href="/#bundle-pricing" className="font-bold text-mk-accent underline">See bundles</Link>.</p>
          </div>
        </section>

        <HomepagePricingSection />

        <section className="bg-mkt-canvas px-4 pb-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl rounded-2xl border border-mk-accent/40 bg-mk-accent-soft p-6 space-y-2">
            <h2 className="text-base font-bold text-mk-ink">
              Buying a done-for-you bundle? Every bundle needs a closer on your side.
            </h2>
            <p className="text-sm leading-relaxed text-mk-muted">
              We qualify, book, remind and brief — the owner or a named member of your team
              takes the booked calls and closes the sale. We do not supply appointment setters
              or closers in any bundle. No setter or closer yet? DSS trains your in-house team
              first, and the Growth guarantee does not start until closer capacity is in place.
              Graduate placement is future and conditional on certified DSS graduates.{' '}
              <Link href="/#bundle-pricing" className="font-bold text-mk-accent underline">
                See bundle pricing on the homepage
              </Link>
              .
            </p>
          </div>
        </section>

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
