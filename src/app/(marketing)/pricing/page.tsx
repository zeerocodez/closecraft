import React from 'react';
import { HomepagePricingSection } from '@/components/landing/HomepagePricingSection';
import MarketingHeader from '@/components/marketing/MarketingHeader';
import MarketingFooter from '@/components/marketing/MarketingFooter';

export const metadata = {
  title: 'Pricing & Commercial Infrastructure | CloseCraft HQ',
  description:
    'Start your 7-day free trial with no credit card required. Starter from ₦15,000 ($19), Growth Recommended at ₦35,000 ($49), Scale at ₦75,000 ($99), plus Enterprise custom plans, Lead Recovery tiers, and Introductory Growth Services.',
  openGraph: {
    title: 'CloseCraft HQ Pricing | Workspace Subscriptions, Growth Services & Lead Recovery',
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
