import type { Metadata } from 'next';
import SalesTrainingClient from './SalesTrainingClient';

export const metadata: Metadata = {
  alternates: {
    canonical: 'https://www.closecrafthq.com/services/sales-training',
  },
  title: 'Sales Team Training — Digital Sales School',
  description: 'Empower your internal sales representatives with structured sales playbooks, AI roleplay simulations, objection handling drills, and DSS sales certification.',
  openGraph: {
    title: 'Sales Team Training — Digital Sales School',
    description: 'Transform your internal sales team through systematic qualification frameworks, AI buyer roleplay practice, and DSS certification.',
    url: 'https://www.closecrafthq.com/services/sales-training',
    siteName: 'Closecraft',
    locale: 'en_US',
    type: 'website',
    images: [
      {
        url: '/images/closecraft-og.png',
        width: 1200,
        height: 630,
        alt: 'CloseCraft Sales Enablement & Training',
        type: 'image/png',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Sales Team Training — Digital Sales School',
    description: 'Battle-tested sales playbooks, AI drills, and team training.',
    images: ['/images/closecraft-og.png'],
    creator: '@closecrafthq',
  },
};

export default function SalesTrainingPage() {
  return <SalesTrainingClient />;
}
