import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { HomepagePricingSection } from '@/components/landing/HomepagePricingSection';
import { BundlePricingSection } from '@/components/landing/BundlePricingSection';
import MarketingHeader from '@/components/marketing/MarketingHeader';
import MarketingFooter from '@/components/marketing/MarketingFooter';

export const metadata = {
  title: 'Pricing & Commercial Infrastructure',
  alternates: {
    canonical: 'https://www.closecrafthq.com/pricing',
  },
  description:
    'CloseCraft HQ bundle pricing — software workspace plus done-for-you service in one fixed price: Launch ₦60,000 / $249, Growth Sprint ₦120,000 / $499, Scale ₦150,000 / $599 monthly. Nigeria naira or international USD by invoice via Grey Business. Software-only: Starter ₦15,000/mo, Growth ₦35,000/mo, Scale ₦75,000/mo; international $29/$59/$119 monthly.',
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
        <section className="bg-mkt-canvas px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <BundlePricingSection />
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
