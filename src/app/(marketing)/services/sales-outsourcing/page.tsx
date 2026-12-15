import type { Metadata } from 'next';
import SalesOutsourcingClient from './SalesOutsourcingClient';
import JsonLd from '@/components/seo/JsonLd';
import { getServiceJsonLd, getBreadcrumbJsonLd, getFaqJsonLd } from '@/lib/seo/schema';

export const metadata: Metadata = {
  title: 'Sales Team System & Training',
  description: 'We do not currently supply closers or appointment setters. DSS Team Sprint trains your in-house sales team; Follow-Up Setup installs the system they run.',
  alternates: {
    canonical: 'https://www.closecrafthq.com/services/sales-outsourcing',
  },
  openGraph: {
    title: 'Sales Team System & Training',
    description: 'We do not currently supply closers or appointment setters. DSS Team Sprint trains your in-house sales team; Follow-Up Setup installs the system they run.',
    url: 'https://www.closecrafthq.com/services/sales-outsourcing',
    siteName: 'Closecraft',
    locale: 'en_US',
    type: 'website',
    images: [
      {
        url: '/images/closecraft-og.png',
        width: 1200,
        height: 630,
        alt: 'CloseCraft Sales Team System and Training',
        type: 'image/png',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Sales Team System & Training',
    description: 'Train your in-house setters and closers with DSS Team Sprint. Graduate placement is future and conditional only.',
    images: ['/images/closecraft-og.png'],
    creator: '@closecrafthq',
    site: '@closecrafthq',
  },
};

export default function SalesOutsourcingPage() {
  const serviceSchema = getServiceJsonLd({
    name: 'Sales Team System & Training',
    description: 'DSS Team Sprint training for your in-house sales team plus Follow-Up Setup. CloseCraft does not currently supply closers or appointment setters.',
    url: '/services/sales-outsourcing',
    serviceType: 'Sales Team Training & Revenue Operations',
    category: 'Sales Training & Pipeline Management',
    offers: {
      price: 'Team Sprint priced per team after assessment',
      priceCurrency: 'NGN',
    },
  });

  const breadcrumbsSchema = getBreadcrumbJsonLd([
    { name: 'Home', url: '/' },
    { name: 'Services', url: '/#services' },
    { name: 'Sales Team System & Training', url: '/services/sales-outsourcing' },
  ]);

  const faqsSchema = getFaqJsonLd([
    {
      question: 'Do you outsource a sales team to us?',
      answer: 'No. We do not currently supply closers, appointment setters or a remote sales team. DSS Team Sprint trains your in-house sales team; graduate placement is a future, conditional interest list only.',
    },
    {
      question: 'How do we start?',
      answer: 'Start with the Lead Leak Audit (NGN 50,000, credited within 30 days) or request a Team Sprint assessment. Team Sprint is priced per team after assessment.',
    },
    {
      question: 'What tools and CRM do you operate on?',
      answer: 'Your team works inside your CloseCraft workspace; you own your ad account, data and WhatsApp number.',
    },
  ]);

  return (
    <>
      <JsonLd data={[serviceSchema, breadcrumbsSchema, faqsSchema]} />
      <SalesOutsourcingClient />
    </>
  );
}

