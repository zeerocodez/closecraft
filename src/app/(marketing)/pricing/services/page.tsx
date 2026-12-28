import React from 'react';
import type { Metadata } from 'next';
import MarketingHeader from '@/components/marketing/MarketingHeader';
import MarketingFooter from '@/components/marketing/MarketingFooter';
import { ServicesPricingSection } from '@/components/landing/ServicesPricingSection';

export const metadata: Metadata = {
  title: 'Services Pricing',
  alternates: {
    canonical: 'https://www.closecrafthq.com/pricing/services',
  },
  description:
    'CloseCraft HQ services pricing: Lead Recovery tiers for dormant lead reactivation, introductory growth services, and Sales Enablement commission structures.',
  openGraph: {
    title: 'CloseCraft HQ Services Pricing | Lead Recovery & Sales Enablement',
    url: 'https://www.closecrafthq.com/pricing/services',
    description:
      'Lead Recovery tiers, introductory services and verified-payment Sales Enablement commission structures.',
  },
};

/**
 * /pricing/services — Platform Upgrade Phase 3 split the pricing surface:
 * workspace plans stand alone on /pricing; the Lead Recovery and Sales
 * Enablement streams live here, one click deeper.
 */
export default function ServicesPricingPage() {
  return (
    <div className="min-h-screen bg-mkt-canvas text-mk-ink font-sans">
      <MarketingHeader />

      <main className="pt-20">
        <ServicesPricingSection />
      </main>

      <MarketingFooter />
    </div>
  );
}
