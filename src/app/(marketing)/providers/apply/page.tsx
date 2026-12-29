import type { Metadata } from 'next';
import MarketingHeader from '@/components/marketing/MarketingHeader';
import MarketingFooter from '@/components/marketing/MarketingFooter';
import ProviderApplyForm from './ProviderApplyForm';

export const metadata: Metadata = {
  title: 'Apply as a Service Provider | CloseCraft HQ',
  description:
    'Apply to join the CloseCraft vetted provider bench for foundation services: Meta ads, creative, funnels, copy, WhatsApp setting, closing, CRM, DSS coaching, client success and QA. Proof, calibration and a paid trial — application does not guarantee work.',
  alternates: { canonical: 'https://www.closecrafthq.com/providers/apply' },
  openGraph: {
    title: 'Apply as a Service Provider | CloseCraft HQ',
    description:
      'Highest standards: proof, references, calibration, paid trial, probation and QA. Applying does not guarantee work.',
    url: 'https://www.closecrafthq.com/providers/apply',
    siteName: 'CloseCraft HQ',
    locale: 'en_US',
    type: 'website',
    images: [{ url: '/images/closecraft-og.png', width: 1200, height: 630, alt: 'CloseCraft HQ service providers' }],
  },
};

const STEPS = [
  ['1. Apply with proof', 'Portfolio, measurable results and references we can verify.'],
  ['2. Screening', 'We check proof, references, conflicts and data-handling standards.'],
  ['3. Calibration', 'A scored exercise in your craft, judged on one published scorecard.'],
  ['4. Paid trial', 'Real, bounded work — paid — under QA and SLA.'],
  ['5. Probation → bench', 'Limited assignments first. Bench status is earned and can be removed for cause.'],
] as const;

export default function ProviderApplyPage() {
  return (
    <>
      <MarketingHeader />
      <main className="mx-auto max-w-3xl px-4 pt-28 pb-16 sm:px-6">
        <p className="text-xs font-bold uppercase tracking-widest text-brand-teal">
          CloseCraft foundation services
        </p>
        <h1 className="mt-2 font-display text-3xl font-semibold text-brand-ink sm:text-4xl">
          Join the vetted provider bench.
        </h1>
        <p className="mt-3 text-base text-gray-700">
          We deliver done-for-you sales fulfilment for clinics, schools and service
          businesses: ads, landing pages, WhatsApp qualification and booked calls.
          Our providers are held to the highest standards — proof over promises,
          confidentiality, SLAs, QA scorecards and probation.
        </p>
        <p className="mt-3 rounded-lg border border-brand-gray bg-brand-surface px-4 py-3 text-sm font-semibold text-brand-ink">
          Applying does not guarantee work, a trial, or payment. We contact only
          shortlisted providers.
        </p>

        <ol className="mt-8 space-y-3">
          {STEPS.map(([title, body]) => (
            <li key={title} className="rounded-xl border border-brand-gray bg-brand-surface px-4 py-3">
              <span className="font-display font-semibold text-brand-ink">{title}</span>
              <span className="mt-0.5 block text-sm text-gray-700">{body}</span>
            </li>
          ))}
        </ol>

        <div className="mt-10">
          <ProviderApplyForm />
        </div>
      </main>
      <MarketingFooter />
    </>
  );
}
