import React from 'react';
import Link from 'next/link';
import { ArrowRight, Briefcase, CheckCircle2 } from 'lucide-react';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { redirect } from 'next/navigation';
import { getStudentPlacementView, type PlacementDb } from '@/lib/dss/placement';

/**
 * Student work-placement page (Stage 5, 11 Dec 2026). Written for a
 * complete newbie: where you stand, the one next step, what to
 * expect, and whose move it is — at every stage, no dead ends.
 */
export default async function PlacementPage() {
  const session = await auth();
  if (!session?.user?.id) redirect('/login');

  const view = await getStudentPlacementView(db as unknown as PlacementDb, session.user.id);
  const placement: any = view.placement;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      <p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-[#036DFF]">
        <Briefcase size={16} /> Stage 5 · Work placement
      </p>
      <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
        {view.headline}
      </h1>

      <section className="mt-8 rounded-2xl bg-[#F7FAFF] p-5 text-[#0A2E6E] shadow-sm sm:p-6" aria-label="Your placement status">
        {view.certified && (
          <p className="flex items-center gap-2 font-bold">
            <CheckCircle2 size={20} className="shrink-0 text-[#036DFF]" />
            Certified{view.score != null ? ` — you scored ${view.score} of 16` : ''}
          </p>
        )}

        {placement && (
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="font-bold uppercase tracking-wide text-[#0A2E6E]/60">Business</dt>
              <dd className="mt-0.5 text-base font-semibold">{placement.employer?.name || 'To be confirmed'}</dd>
            </div>
            <div>
              <dt className="font-bold uppercase tracking-wide text-[#0A2E6E]/60">Your role</dt>
              <dd className="mt-0.5 text-base font-semibold">
                {placement.role === 'CLOSER' ? 'Closer — running sales calls' : 'Setter — booking appointments'}
              </dd>
            </div>
            <div>
              <dt className="font-bold uppercase tracking-wide text-[#0A2E6E]/60">Dates</dt>
              <dd className="mt-0.5 text-base font-semibold">
                {placement.startDate
                  ? new Date(placement.startDate).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })
                  : 'Start date to confirm'}
                {placement.endDate
                  ? ` to ${new Date(placement.endDate).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })}`
                  : ''}
              </dd>
            </div>
            <div>
              <dt className="font-bold uppercase tracking-wide text-[#0A2E6E]/60">Pay</dt>
              <dd className="mt-0.5 text-base font-semibold">
                {placement.payAmount != null
                  ? `${placement.payCurrency} ${Number(placement.payAmount).toLocaleString()}, paid to you directly by the business`
                  : 'Agreed with the business, paid to you directly by them'}
              </dd>
            </div>
          </dl>
        )}

        <h2 className="mt-6 text-sm font-extrabold uppercase tracking-wide text-[#0A2E6E]/60">
          What to expect
        </h2>
        <p className="mt-1 leading-relaxed">{view.whatToExpect}</p>

        <p className="mt-4 rounded-xl bg-white p-4 font-semibold">{view.whoseMove}</p>

        <Link
          href={view.nextStepHref}
          className="mt-6 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#0A2E6E] px-6 py-3 text-base font-bold text-white transition-colors hover:bg-[#036DFF] sm:w-auto"
        >
          {view.nextStep} <ArrowRight size={18} />
        </Link>
      </section>

      <section className="mt-6 rounded-2xl bg-[#F7FAFF] p-5 text-[#0A2E6E] shadow-sm sm:p-6" aria-label="How placement works">
        <h2 className="text-lg font-extrabold">How placement works, in plain words</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 leading-relaxed">
          <li>You learn, practise, and pass certification — a scored practice sales call, 12 of 16 to pass.</li>
          <li>You enter the talent pool: the list of certified graduates businesses choose from.</li>
          <li>We match you with a business for 2 to 4 weeks of live practice. The business pays you directly.</li>
          <li>Finishing gives you real work to show the next employer who asks for experience.</li>
        </ol>
        <p className="mt-3 text-sm leading-relaxed text-[#0A2E6E]/80">
          Placement depends on a business being available, so it is not guaranteed — and you
          never pay anything for it.
        </p>
      </section>
    </div>
  );
}
