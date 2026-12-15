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
    'CloseCraft HQ services pricing: Lead Leak Audit ₦50,000 credited, Follow-Up Setup from ₦150,000, 30-Day Ads + Follow-Up Pilot from ₦250,000 plus ad spend, First Campaign Kit from ₦100,000, Lead Recovery, and DSS Team Sprint training for your in-house sales team.',
  openGraph: {
    title: 'CloseCraft HQ Services Pricing | Audit, Setup, Pilot & Team Sprint',
    url: 'https://www.closecrafthq.com/pricing/services',
    description:
      'Upgraded offers with published prices. We do not currently supply closers or setters — DSS Team Sprint trains your in-house team.',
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
