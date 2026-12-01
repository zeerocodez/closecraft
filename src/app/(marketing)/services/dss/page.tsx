import type { Metadata } from 'next';
import DSSProductClient from './DSSProductClient';

export const metadata: Metadata = {
  alternates: {
    canonical: 'https://www.closecrafthq.com/services/dss',
  },
  title: 'Digital Sales School (DSS)',
  description: 'Digital Sales School trains setters and closers with practical playbooks, AI buyer roleplay and competency certification for sales teams.',
  openGraph: {
    title: 'Digital Sales School (DSS)',
    description: 'Transform sales capability with AI buyer roleplay drills, objection playbooks, and verified competency certification.',
    url: 'https://www.closecrafthq.com/services/dss',
    siteName: 'Closecraft',
    locale: 'en_US',
    type: 'website',
    images: [
      {
        url: '/images/closecraft-og.png',
        width: 1200,
        height: 630,
        alt: 'Digital Sales School (DSS) Products & Services',
        type: 'image/png',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Digital Sales School (DSS)',
    description: 'AI Buyer roleplays, corporate enablement playbooks, and verified sales certification.',
    images: ['/images/closecraft-og.png'],
    creator: '@closecrafthq',
  },
};

export default function DSSProductPage() {
  return <DSSProductClient />;
}

