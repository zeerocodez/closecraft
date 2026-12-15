import type { Metadata } from 'next';
import SalesClosingClient from './SalesClosingClient';

export const metadata: Metadata = {
  alternates: {
    canonical: 'https://www.closecrafthq.com/services/sales-closing',
  },
  title: 'Closing Coaching for Your In-House Closers',
  description: 'Closing coaching for your in-house closers: DSS Team Sprint training in discovery, objection handling and closing. We do not currently supply closers.',
  openGraph: {
    title: 'Closing Coaching for Your In-House Closers',
    description: 'Train your in-house closers in discovery calls, proposals and contract closing with DSS Team Sprint. Graduate placement is future and conditional only.',
    url: 'https://www.closecrafthq.com/services/sales-closing',
    siteName: 'Closecraft',
    locale: 'en_US',
    type: 'website',
    images: [
      {
        url: '/images/closecraft-og.png',
        width: 1200,
        height: 630,
        alt: 'CloseCraft Closing Coaching',
        type: 'image/png',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Closing Coaching for Your In-House Closers',
    description: 'DSS Team Sprint trains your in-house sales team to close more of the pipeline you already have.',
    images: ['/images/closecraft-og.png'],
    creator: '@closecrafthq',
  },
};

export default function SalesClosingPage() {
  return <SalesClosingClient />;
}
