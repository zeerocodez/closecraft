import React from 'react';
import type { Metadata } from 'next';
import DSSLandingClient from './DSSLandingClient';
import { db } from '@/lib/db';
import { listPublishedBuilderProducts } from '@/lib/dss/course-builder';
import { getScholarshipDriveState, scholarshipPriceFor } from '@/lib/dss/scholarship';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Digital Sales School | Remote Sales Training, From Free to Flagship',
  description:
    'Learn remote appointment-setting and closing from zero: free masterclass, ₦20,000 Starter credited on upgrade, 4-week Career Sprint with 30-day money-back guarantee, and Flagship routes. Published prices, instalments available.',
  alternates: {
    canonical: 'https://www.closecrafthq.com/dss',
  },
  openGraph: {
    title: 'Digital Sales School | Remote Sales Training, From Free to Flagship',
    description:
      'Learn remote appointment-setting and closing from zero: free masterclass, ₦20,000 Starter credited on upgrade, 4-week Career Sprint with 30-day money-back guarantee, and Flagship routes. Published prices, instalments available.',
    url: 'https://www.closecrafthq.com/dss',
    siteName: 'Digital Sales School',
    locale: 'en_US',
    type: 'website',
    images: [
      {
        url: '/images/dss-og.png',
        width: 1200,
        height: 630,
        alt: 'Digital Sales School — Remote Sales Training',
        type: 'image/png',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Digital Sales School | Remote Sales Training, From Free to Flagship',
    description:
      'Remote sales training from zero: free masterclass, ₦20,000 Starter, 4-week Sprint with 30-day guarantee, Flagship routes.',
    images: ['/images/dss-og.png'],
    creator: '@closecrafthq',
  },
};

export default async function DSSPage() {
  // Courses added in the admin course builder join the catalogue from
  // data — no code change. Failure-isolated to [] before migration.
  const extraProducts = await listPublishedBuilderProducts(db as any);
  const { seats } = await getScholarshipDriveState(db as any);
  const sprint = scholarshipPriceFor('dss-career-sprint')!;
  return (
    <>
      {seats.open ? (
        <div className="bg-[#0A2E6E] px-5 py-3 text-center text-sm font-semibold text-white">
          First-cohort scholarship open (locked rate) — {sprint.line}. {seats.remaining} of {seats.totalSeats} seats remain.{' '}
          <Link href="/dss/scholarship" className="underline">Apply free</Link>
        </div>
      ) : null}
      <DSSLandingClient extraProducts={extraProducts} />
    </>
  );
}
