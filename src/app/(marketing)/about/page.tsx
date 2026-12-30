import type { Metadata } from 'next';
import AboutClient from './AboutClient';
import JsonLd from '@/components/seo/JsonLd';
import { getOrganizationJsonLd, getBreadcrumbJsonLd } from '@/lib/seo/schema';

export const metadata: Metadata = {
  title: 'About Us | CloseCraft HQ, by Zeerocodes',
  description: 'About CloseCraft HQ, built and run by Zeerocodes Automation Limited (RC 8181339), Uyo, Akwa Ibom, Nigeria — built in Nigeria, serving businesses worldwide. Done-for-you ads, WhatsApp qualification and booked calls, with client-owned assets and proof daily.',
  alternates: {
    canonical: 'https://www.closecrafthq.com/about',
  },
  openGraph: {
    title: 'About Us | CloseCraft HQ, by Zeerocodes',
    description: 'CloseCraft HQ by Zeerocodes Automation Limited (RC 8181339): done-for-you client acquisition, DSS training for in-house sales teams, and follow-up accountability. We do not currently supply closers or setters.',
    url: 'https://www.closecrafthq.com/about',
    siteName: 'CloseCraft HQ',
    locale: 'en_US',
    type: 'website',
    images: [
      {
        url: '/images/closecraft-og.png',
        width: 1200,
        height: 630,
        alt: 'About CloseCraft HQ',
        type: 'image/png',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'About Us | CloseCraft HQ, by Zeerocodes',
    description: 'Built in Nigeria, serving businesses worldwide. We turn paid enquiries into qualified booked calls — visibly, fast, with proof.',
    images: ['/images/closecraft-og.png'],
    creator: '@closecrafthq',
    site: '@closecrafthq',
  },
};

export default function AboutPage() {
  const orgSchema = getOrganizationJsonLd();
  const breadcrumbsSchema = getBreadcrumbJsonLd([
    { name: 'Home', url: '/' },
    { name: 'About Us', url: '/about' },
  ]);
  // The founder profile lives here, not on the homepage: CloseCraft is a
  // corporate brand (Emmanuel, 30 Dec 2026).
  const founderSchema = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: 'Emmanuel Effiong',
    jobTitle: 'Founder and operator, CloseCraft HQ',
    image: 'https://www.closecrafthq.com/images/emmanuel-effiong-founder.webp',
    worksFor: { '@id': 'https://www.closecrafthq.com/#organization' },
  };

  return (
    <>
      <JsonLd data={[orgSchema, breadcrumbsSchema, founderSchema]} />
      <AboutClient />
    </>
  );
}
