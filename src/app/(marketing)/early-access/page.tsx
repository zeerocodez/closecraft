import type { Metadata } from 'next';
import EarlyAccessClient from './EarlyAccessClient';

export const metadata: Metadata = {
  alternates: {
    canonical: 'https://www.closecrafthq.com/early-access',
  },
  title: 'CloseCraft Early Access',
  description: 'One integrated growth system: acquire customers, manage enquiries, follow up fast, book appointments and close more sales with CloseCraft HQ.',
  openGraph: {
    title: 'CloseCraft Early Access',
    description: 'Transform customer acquisition and sales conversion with managed ads, CRM follow-up and DSS Team Sprint training for your in-house team. We do not currently supply closers or setters.',
    url: 'https://www.closecrafthq.com/early-access',
    siteName: 'Closecraft',
    locale: 'en_US',
    type: 'website',
    images: [
      {
        url: '/images/closecraft-og.png',
        width: 1200,
        height: 630,
        alt: 'Closecraft Early Access Programme',
        type: 'image/png',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'CloseCraft Early Access',
    description: 'From lead generation to sales closing. One integrated growth system for ambitious businesses.',
    images: ['/images/closecraft-og.png'],
    creator: '@closecrafthq',
  },
};

export default function EarlyAccessPage() {
  return <EarlyAccessClient />;
}
