import React from 'react';
import Link from 'next/link';
import { db } from '@/lib/db';
import { sponsoredAvailability, COMPLETION_TARGET_PERCENT } from '@/lib/dss/cohort-system';
import DSSPublicHeader from '@/components/dss/DSSPublicHeader';
import DSSPublicFooter from '@/components/dss/DSSPublicFooter';

export const metadata = {
  title: 'DSS outcomes — published with denominators | Digital Sales School',
  description: 'How DSS measures completion, certification and placement — definitions fixed in advance, every number with its denominator.',
};
export const dynamic = 'force-dynamic';

/**
 * Public outcomes page (world-class plan §7): definitions fixed in
 * advance, honest in-progress state, no invented numbers. Cohort 1
 * funnel publishes within 30 days of cohort end, whatever it shows.
 */
export default async function DssOutcomesPage() {
  const d = db as any;
  const cohorts = await d.cohort.findMany({
    where: { status: { in: ['OPEN', 'RUNNING', 'ENDED'] } },
    orderBy: { startDate: 'asc' },
    include: { enrollments: { select: { id: true, status: true, funding: true } } },
  }).catch(() => []);
  const sponsoredTotal = cohorts.reduce((n: number, c: any) => n + (c.sponsoredSeats || 0), 0);
  const sponsoredAllocated = cohorts.flatMap((c: any) => c.enrollments || [])
    .filter((e: any) => (e.funding || 'SELF') !== 'SELF').length;
  const sponsored = sponsoredAvailability(sponsoredTotal, sponsoredAllocated);

  return (
    <div className="flex min-h-screen flex-col bg-[#F7FAFC] font-sans text-[#10233F]">
      <DSSPublicHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-24 pt-12">
        <h1 className="text-3xl font-bold text-[#0A2E6E] sm:text-4xl">Our outcomes, with the denominators</h1>
        <p className="mt-3 text-lg text-[#42566E]">
          Most training schools hide their numbers. We publish ours — every stage, every
          denominator, fixed in advance. If a number is not proven yet, this page says so.
        </p>

        <section className="mt-8 rounded-2xl border border-[#DCE8F5] bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-[#0A2E6E]">Cohort 1 — January 2027</h2>
          <p className="mt-2">
            Cohort 1 is being admitted now (45 seats maximum, pods of 10–15, a named coach
            per pod, feedback within 24 hours). There are no results to publish yet — and we
            will not invent any. The full funnel publishes within 30 days of the cohort
            ending, whatever it shows.
          </p>
          <p className="mt-3 font-semibold">Our completion target: {COMPLETION_TARGET_PERCENT}%.</p>
          <p className="text-[#42566E]">
            Completion means: students who finished all lessons ÷ students who submitted
            Week 1 work. We also publish applied, admitted, enrolled and Week-1 starters,
            so nobody can hide dropouts inside a percentage.
          </p>
        </section>

        <section className="mt-6 rounded-2xl border border-[#DCE8F5] bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-[#0A2E6E]">What we will publish, every cohort</h2>
          <ol className="mt-3 list-decimal space-y-1 pl-5">
            <li>Applied → admitted → enrolled → Week-1 starters</li>
            <li>Reached 25% / 50% / 75% → finished all lessons</li>
            <li>Passed certification (12 of 16 on the published rubric)</li>
            <li>Entered Stage 5 live practice → interviewed → placed in a qualifying setter/closer role</li>
            <li>Refunds and withdrawals, sponsored seats, and pay ranges with sample sizes</li>
          </ol>
          <p className="mt-3 text-[#42566E]">
            Certification is scored, not attendance. Placement is a mechanism, not a
            guarantee — employers pay graduates directly, and we publish the rate with its
            denominator and timeframe.
          </p>
        </section>

        <section className="mt-6 rounded-2xl border border-[#DCE8F5] bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-[#0A2E6E]">Sponsored seats</h2>
          <p className="mt-2">{sponsored.message}</p>
          <p className="mt-2 text-[#42566E]">
            Sponsored seats exist so money is not the only gate — women, rural and
            low-income applicants are genuinely included, measured, and reported in the
            cohort breakdown. Asking is private and never hurts an application.
          </p>
          <Link href="/dss/apply" className="mt-4 inline-flex min-h-[52px] items-center rounded-xl bg-[#0A2E6E] px-5 font-bold text-white">
            Apply for January — readiness check inside
          </Link>
        </section>
      </main>
      <DSSPublicFooter />
    </div>
  );
}
