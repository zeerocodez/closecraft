import type { Metadata } from 'next';
import AboutClient from './AboutClient';
import JsonLd from '@/components/seo/JsonLd';
import { getOrganizationJsonLd, getBreadcrumbJsonLd } from '@/lib/seo/schema';

export const metadata: Metadata = {
  title: 'About CloseCraft HQ, by Zeerocodes',
  description: 'CloseCraft HQ, by Zeerocodes Automation Limited (RC 8181339), Lagos — the AI revenue operations platform helping businesses stop losing sales to slow follow-up.',
  alternates: {
    canonical: 'https://www.closecrafthq.com/about',
  },
  openGraph: {
    title: 'About CloseCraft HQ, by Zeerocodes',
    description: 'Learn about CloseCraft by Zeerocodes Automation Limited: follow-up software, DSS training for in-house sales teams, and follow-up accountability. We do not currently supply closers or setters.',
    url: 'https://www.closecrafthq.com/about',
    siteName: 'Closecraft',
    locale: 'en_US',
    type: 'website',
    images: [
      {
        url: '/images/closecraft-og.png',
        width: 1200,
        height: 630,
        alt: 'About Closecraft',
        type: 'image/png',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'About CloseCraft HQ, by Zeerocodes',
    description: 'Transforming enquiry handling into predictable revenue conversion.',
    images: ['/images/closecraft-og.png'],
    creator: '@closecrafthq',
    site: '@closecrafthq',
  },
};

export default function AboutPage() {
  const orgSchema = getOrganizationJsonLd();
  const breadcrumbsSchema = getBreadcrumbJsonLd([
    { name: 'Home', url: '/' },
    { name: 'About', url: '/about' },
  ]);

  return (
    <>
      <JsonLd data={[orgSchema, breadcrumbsSchema]} />
      <AboutClient />
    </>
  );
}

