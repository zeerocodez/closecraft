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
    'CloseCraft HQ productized packages: Free Teardown, Lead Leak Audit ₦50,000 / $149 credited, 30-Day Qualified Pipeline Sprint ₦150,000 / $599, Continuation, Ads-Only, 14-Day Ads Test, setter and closer training, Lead Recovery. Fixed scope, published prices, Nigeria and international.',
  openGraph: {
    title: 'CloseCraft HQ Services Pricing | Fixed Packages, Nigeria & International',
    url: 'https://www.closecrafthq.com/pricing/services',
    description:
      'Fixed packages with published ₦ and $ prices. DSS trains your in-house setters and closers; graduate placement is future and conditional.',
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
