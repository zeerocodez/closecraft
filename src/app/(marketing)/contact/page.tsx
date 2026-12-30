import type { Metadata } from 'next';
import ContactClient from './ContactClient';
import JsonLd from '@/components/seo/JsonLd';
import { getOrganizationJsonLd, getBreadcrumbJsonLd } from '@/lib/seo/schema';

export const metadata: Metadata = {
  title: 'Contact CloseCraft HQ — Sales & Support',
  description: 'Reach the Closecraft sales and solutions engineering team. Inquire about the free Lead Leak Teardown, Follow-Up Setup, campaign pilots, DSS Team Sprint training for your in-house team, or revenue software.',
  alternates: {
    canonical: 'https://www.closecrafthq.com/contact',
  },
  openGraph: {
    title: 'Contact CloseCraft HQ — Sales & Support',
    description: 'Reach the Closecraft sales and solutions engineering team. Inquire about the free Lead Leak Teardown, Follow-Up Setup, campaign pilots, DSS Team Sprint training for your in-house team, or revenue software.',
    url: 'https://www.closecrafthq.com/contact',
    siteName: 'Closecraft',
    locale: 'en_US',
    type: 'website',
    images: [
      {
        url: '/images/closecraft-og.png',
        width: 1200,
        height: 630,
        alt: 'Contact Closecraft',
        type: 'image/png',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Contact CloseCraft HQ — Sales & Support',
    description: 'Direct contact channels for Closecraft revenue systems.',
    images: ['/images/closecraft-og.png'],
    creator: '@closecrafthq',
    site: '@closecrafthq',
  },
};

export default function ContactPage() {
  const orgSchema = getOrganizationJsonLd();
  const breadcrumbsSchema = getBreadcrumbJsonLd([
    { name: 'Home', url: '/' },
    { name: 'Contact', url: '/contact' },
  ]);

  return (
    <>
      <JsonLd data={[orgSchema, breadcrumbsSchema]} />
      <ContactClient />
    </>
  );
}

