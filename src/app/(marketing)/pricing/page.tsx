import React from 'react';
import { HomepagePricingSection } from '@/components/landing/HomepagePricingSection';
import MarketingHeader from '@/components/marketing/MarketingHeader';
import MarketingFooter from '@/components/marketing/MarketingFooter';

export const metadata = {
  title: 'Pricing & Commercial Infrastructure',
  alternates: {
    canonical: 'https://www.closecrafthq.com/pricing',
  },
  description:
    'CloseCraft HQ pricing: Starter ₦15,000/mo, Growth ₦35,000/mo, Scale ₦75,000/mo, Enterprise custom. Start a 7-day free trial — no credit card required.',
  openGraph: {
    title: 'CloseCraft HQ Pricing | Workspace Subscriptions, Growth Services & Lead Recovery',
    url: 'https://www.closecrafthq.com/pricing',
    description:
      'Transparent workspace-based SaaS plans across NGN, USD, GBP, and CAD with ~2 months free on annual billing, plus Bachs.io invoicing and verified-payment sales enablement.',
  },
};

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-[#060608] text-white font-sans">
      {/* Top Navbar */}
      <MarketingHeader />

      <main className="pt-20">
        <HomepagePricingSection />
      </main>

      <MarketingFooter />
    </div>
  );
}
