import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { db } from '@/lib/db';
import DSSPublicHeader from '@/components/dss/DSSPublicHeader';
import DSSPublicFooter from '@/components/dss/DSSPublicFooter';
import { allScholarshipPrices, getScholarshipDriveState } from '@/lib/dss/scholarship';

export const metadata: Metadata = {
  title: 'First-cohort scholarship (locked rate) | Digital Sales School',
  description:
    'Lead the first DSS cohort on a locked-rate scholarship: Career Sprint full tuition ₦150,000, you pay ₦50,000, you save ₦100,000 — mentors, projects, career support and interview prep included. Apply free.',
  alternates: { canonical: 'https://www.closecrafthq.com/dss/scholarship' },
  openGraph: {
    title: 'First-cohort scholarship — locked rate | Digital Sales School',
    description:
      'Career Sprint full tuition ₦150,000, you pay ₦50,000, you save ₦100,000. Apply free — scholarship awarded on application, readiness and acceptance.',
    url: 'https://www.closecrafthq.com/dss/scholarship',
    siteName: 'Digital Sales School',
    locale: 'en_US',
    type: 'website',
    images: [{ url: '/images/dss-scholarship-og.png', width: 1200, height: 630, alt: 'Digital Sales School first-cohort scholarship — full ₦150,000, you pay ₦50,000, you save ₦100,000', type: 'image/png' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'First-cohort scholarship — locked rate | Digital Sales School',
    description: 'Full tuition ₦150,000, you pay ₦50,000, you save ₦100,000. Apply free.',
    images: ['/images/dss-scholarship-og.png'],
    creator: '@closecrafthq',
  },
};
export const dynamic = 'force-dynamic';

const ngn = (n: number) => `₦${n.toLocaleString('en-NG')}`;

/**
 * First-cohort 50% scholarship drive page (Emmanuel, 11 Dec 2026).
 * Full tuition AND scholarship price AND amount saved side by side
 * everywhere — never the discounted price alone. Honest seat count
 * from admin config; closed/full states say so plainly.
 */
export default async function DssScholarshipPage() {
  const { seats } = await getScholarshipDriveState(db as any);
  const prices = allScholarshipPrices();
  const sprint = prices.find((p) => p.productSlug === 'dss-career-sprint')!;

  return (
    <div className="dss-public flex min-h-screen flex-col bg-[#F7FAFC] font-sans text-[#10233F]">
      <DSSPublicHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-24 pt-10">
        {/* Value in 10 seconds */}
        <p className="text-sm font-bold uppercase tracking-wide text-[#036DFF]">First cohort · January 2027</p>
        <h1 className="mt-2 text-3xl font-bold leading-tight text-[#0A2E6E] sm:text-4xl">
          First-cohort scholarship. Locked rate. Full skill.
        </h1>
        <p className="mt-3 text-lg text-[#42566E]">
          Digital Sales School trains complete beginners into remote appointment setters and
          closers who can compete for roles anywhere in the world. Tuition rose when mentors,
          projects, career support and interview prep were built in — but first-cohort
          scholarship students keep the locked rate they applied under. You bring the effort;
          we bring the mentor, the pod, the projects and the proof.
        </p>
        <div className="mt-5 rounded-2xl border border-[#BFE0FF] bg-white p-5 shadow-sm">
          <p className="text-lg font-bold text-[#0A2E6E]">{sprint.line}</p>
          <p className="mt-1 text-[#42566E]">
            Instalments on what you pay: 2 × {ngn(sprint.instalments2NGN[0])}. The 30-day
            money-back guarantee still covers the Sprint in full.
          </p>
          <p className="mt-3 font-semibold">{seats.message}</p>
          {seats.open ? (
            <Link href="/dss/apply"
              className="dss-btn dss-btn--primary mt-4 min-h-[52px] w-full px-6 text-lg sm:w-auto">
              Apply for the scholarship — free
            </Link>
          ) : (
            <Link href="/dss/masterclass"
              className="dss-btn dss-btn--primary mt-4 min-h-[52px] w-full px-6 text-lg sm:w-auto">
              Start with the free masterclass
            </Link>
          )}
        </div>

        <h2 className="mt-10 text-2xl font-bold text-[#0A2E6E]">Every programme, in the open</h2>
        <p className="mt-2 text-[#42566E]">
          Full tuition, what you pay with the scholarship, and what you save — side by side,
          always. No hidden prices, no discount games.
        </p>
        <div className="mt-4 space-y-3">
          {prices.map((p) => (
            <div key={p.productSlug} className="rounded-2xl border border-[#DCE8F5] bg-white p-5 shadow-sm">
              <h3 className="font-bold text-[#0A2E6E]">{p.title}</h3>
              <p className="mt-1">
                Full tuition <strong>{ngn(p.fullTuitionNGN)}</strong> · With first-cohort scholarship (locked rate) you
                pay <strong>{ngn(p.scholarshipPayableNGN)}</strong> · You save{' '}
                <strong>{ngn(p.savedNGN)}</strong>
              </p>
              <p className="mt-1 text-sm text-[#42566E]">
                Instalments on what you pay: 2 × {ngn(p.instalments2NGN[0])}
                {p.instalments3NGN ? ` or 3 × ${ngn(p.instalments3NGN[0])}` : ''}.
              </p>
            </div>
          ))}
        </div>

        <h2 className="mt-10 text-2xl font-bold text-[#0A2E6E]">Who this is for</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-[#26384F]">
          <li>Complete beginners — no sales experience needed, every word explained.</li>
          <li>NYSC members, recent graduates and job seekers who want a skill employers pay for in dollars.</li>
          <li>Working people who want a second income stream they can run remotely.</li>
          <li>Nigerians anywhere in the world who want training that meets international standards.</li>
        </ul>
        <p className="mt-3 text-[#42566E]">
          Africa is not disadvantaged. This is not charity and the bar does not drop: scholarship
          students pass the same published standard (12 of 16) as everyone else. The scholarship
          removes the price wall, not the work.
        </p>

        <h2 className="mt-10 text-2xl font-bold text-[#0A2E6E]">How to get the scholarship</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-[#26384F]">
          <li><strong>Apply free</strong> — tell us your goal and experience (beginner is fine).</li>
          <li><strong>Readiness check</strong> — a short, honest check of device, time and basics. It guides support; it never rejects you by itself.</li>
          <li><strong>Acceptance</strong> — accepted applicants are awarded the locked-rate scholarship while seats remain.</li>
          <li><strong>Pay your locked rate</strong> — in full or instalments. Checkout applies your scholarship automatically.</li>
          <li><strong>Start Lesson 1</strong> — pod mentor, weekly clinic, portfolio projects, AI-buyer practice, scored drills, mock interviews.</li>
        </ol>

        <h2 className="mt-10 text-2xl font-bold text-[#0A2E6E]">What you are training for — honestly</h2>
        <p className="mt-3 text-[#42566E]">
          Remote setters who ramp up typically earn around $800–$1,800 a month in advertised
          international roles (December 2026 ranges); closers commonly earn 10–15% of cash
          collected. Those are market ranges, not a promise — no school can guarantee you a job
          or income, and any school that does is lying to you. What DSS guarantees is training,
          scored practice against a published standard, a verifiable certificate, and published
          completion and placement outcomes with denominators.
        </p>

        <h2 className="mt-10 text-2xl font-bold text-[#0A2E6E]">Questions</h2>
        <div className="mt-3 space-y-4 text-[#26384F]">
          <p><strong>Is the scholarship real, or is the price inflated first?</strong><br />
            The full tuition is our published price for everyone — {sprint.line} First-cohort seats keep the locked rate
            advertised when applications opened, even though full tuition rose when mentors,
            projects, career support and interview prep were built in.</p>
          <p><strong>Can I pay in instalments?</strong><br />
            Yes. Instalments split what you actually pay: Sprint {ngn(sprint.scholarshipPayableNGN)}{' '}
            becomes 2 × {ngn(sprint.instalments2NGN[0])}.</p>
          <p><strong>What if I already paid the ₦20,000 Starter?</strong><br />
            Your starter credit stays safe. It does not stack on top of a scholarship (the
            scholarship is the bigger benefit), and remains available for a later upgrade.</p>
          <p><strong>What if scholarship seats finish?</strong><br />
            This page will say so, with the real count. You can still join the cohort at full
            published tuition, or start with the free masterclass and the next cohort.</p>
          <p><strong>Do you guarantee a job?</strong><br />
            No — and beware anyone who does. Certified graduates enter our placement pipeline in
            front of real client work, and we publish the outcomes.</p>
        </div>

        <div className="mt-10 rounded-2xl bg-[#0A2E6E] p-6 text-white">
          <p className="text-lg font-bold">{sprint.line}</p>
          <p className="mt-1 text-[#CFE2F5]">{seats.message}</p>
          <Link href={seats.open ? '/dss/apply' : '/dss/masterclass'}
            className="mt-4 inline-flex min-h-[52px] w-full items-center justify-center rounded-xl bg-white px-6 text-lg font-bold text-[#0A2E6E] sm:w-auto">
            {seats.open ? 'Apply for the scholarship — free' : 'Start with the free masterclass'}
          </Link>
        </div>
      </main>
      <DSSPublicFooter />
    </div>
  );
}
