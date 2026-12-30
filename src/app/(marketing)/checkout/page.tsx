import React, { Suspense } from 'react';
import MarketingHeader from '@/components/marketing/MarketingHeader';
import MarketingFooter from '@/components/marketing/MarketingFooter';
import CheckoutClient from './CheckoutClient';

export const metadata = {
  title: 'Checkout — Done-For-You Bundle | CloseCraft HQ',
  robots: { index: false, follow: false },
  description:
    'Secure checkout for CloseCraft HQ done-for-you bundles: Launch, Growth Sprint and Scale continuation, with your Revenue Engine workspace included for the bundle term.',
};

export default function CheckoutPage() {
  return (
    <div className="min-h-screen bg-mkt-canvas font-sans text-mk-ink">
      <MarketingHeader />
      <main className="pt-20">
        <Suspense fallback={<div className="mx-auto max-w-2xl px-4 py-16 text-center text-sm text-mk-muted">Loading checkout…</div>}>
          <CheckoutClient />
        </Suspense>
      </main>
      <MarketingFooter />
    </div>
  );
}
