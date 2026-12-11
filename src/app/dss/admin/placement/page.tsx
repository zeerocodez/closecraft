import React from 'react';
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import PlacementBoard from './PlacementBoard';

/**
 * DSS Stage 5 placement board (11 Dec 2026). Match certified
 * graduates with employers for 2–4 weeks of paid live practice.
 * The employer pays the student directly; we record the agreement.
 * Eligibility (certification 12/16) is enforced in the service
 * layer — this page and its API never place an uncertified student.
 */
export default async function DSSAdminPlacementPage() {
  const session = await auth();
  if (!session?.user) redirect('/login');

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <p className="text-xs font-extrabold uppercase tracking-widest text-[#036DFF]">
        Stage 5 · Live practice &amp; placement
      </p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[#0A2E6E] sm:text-4xl">
        Place certified graduates with real businesses
      </h1>
      <p className="mt-3 max-w-2xl leading-relaxed text-on-surface-variant">
        What to expect: a graduate who passed certification (12 of 16) spends 2 to 4 weeks
        doing live work for an employer, and the employer pays them directly. Your next step
        is below — match a waiting graduate, or add an employer first.
      </p>
      <div className="mt-8">
        <PlacementBoard />
      </div>
    </div>
  );
}
