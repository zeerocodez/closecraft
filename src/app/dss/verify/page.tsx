import React from 'react';
import Link from 'next/link';
import DSSPublicHeader from '@/components/dss/DSSPublicHeader';
import DSSPublicFooter from '@/components/dss/DSSPublicFooter';
import VerifyClient from './VerifyClient';
import { CERTIFICATE_MEANING, CERTIFICATE_RUBRIC_LABELS } from '@/lib/dss/certificate';

export const metadata = {
  title: 'Verify a DSS certificate | Digital Sales School',
  description:
    'Employers: check any Digital Sales School certificate against the live register — graduate, programme, issue date and the 12-of-16 assessed standard. Bulk checks for hiring teams.',
  alternates: { canonical: 'https://www.closecrafthq.com/dss/verify' },
};

/**
 * Employer certificate verification platform (Emmanuel, 11 Dec 2026:
 * "Let employers have a platform to verify the certificate").
 */
export default function CertificateVerificationPage() {
  return (
    <div className="dss-public dss-student flex min-h-screen flex-col bg-student-canvas font-sans text-student-body">
      <DSSPublicHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-24 pt-10">
        <p className="text-sm font-bold uppercase tracking-wide text-student-blue">For employers</p>
        <h1 className="mt-2 text-3xl font-bold leading-tight text-student-navy sm:text-4xl">
          Verify a DSS certificate in seconds.
        </h1>
        <p className="mt-3 text-lg text-student-muted">
          Every Digital Sales School certificate carries a unique ID. Enter it — or scan the
          code on the certificate — and we check it against the live register. You see the
          graduate, the programme, the issue date and whether the certificate is valid or
          revoked. Nothing private, ever.
        </p>

        <div className="mt-8">
          <VerifyClient />
        </div>
        <p className="mt-4 text-center text-sm text-student-muted">
          This verification checks the certificate record held by Zeerocodes Automation Limited,
          operator of Digital Sales School.
        </p>

        <h2 className="mt-12 text-2xl font-bold text-student-navy">What this certificate means</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-student-muted">
          {CERTIFICATE_MEANING.map((line) => <li key={line}>{line}</li>)}
        </ul>

        <h3 className="mt-8 text-xl font-bold text-student-navy">The 8 assessed criteria</h3>
        <ol className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {CERTIFICATE_RUBRIC_LABELS.map((label, i) => (
            <li key={label} className="rounded-xl border border-student-blue-soft bg-white px-4 py-3 font-semibold">
              {i + 1}. {label}
            </li>
          ))}
        </ol>

        <div className="mt-10 rounded-2xl bg-student-navy p-6 text-white">
          <h2 className="text-2xl font-bold">Hiring setters or closers?</h2>
          <p className="mt-2 text-student-blue-soft">
            Certified DSS graduates enter a talent pool for Stage 5 live practice and placement.
            Tell us the role and we will introduce graduates who opted in — assessed, verified,
            ready for real client work.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <a
              href="mailto:dss@closecrafthq.com?subject=Hiring%20DSS%20graduates"
              className="dss-btn dss-btn--accent min-h-[52px] px-6 text-lg"
            >
              Talk to DSS placement
            </a>
            <Link href="/dss/outcomes" className="dss-btn dss-btn--quiet min-h-[52px] px-6 text-lg">
              See published outcomes
            </Link>
          </div>
        </div>
      </main>
      <DSSPublicFooter />
    </div>
  );
}
