import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import DSSPublicHeader from '@/components/dss/DSSPublicHeader';
import DSSPublicFooter from '@/components/dss/DSSPublicFooter';
import { headers } from 'next/headers';
import { rateLimit } from '@/lib/rateLimit';
import { ResultCard } from '../VerifyClient';
import { CERTIFICATE_MEANING, publicCertificateView } from '@/lib/dss/certificate';
import { verifyCertificateForEmployer } from '@/lib/practice/credentials';

export const metadata = {
  title: 'Certificate check | Digital Sales School',
  description: 'Live register check for a Digital Sales School certificate.',
};
export const dynamic = 'force-dynamic';

/**
 * QR / shared-link landing for one certificate. Minimal disclosure:
 * graduate, programme, issue date, standard, valid or revoked.
 */
export default async function CertificateResultPage({
  params,
}: {
  params: Promise<{ code: string }> | { code: string };
}) {
  const resolved = await Promise.resolve(params);
  // Enumeration defence (security hardening): certificate codes are
  // bearer identifiers, so page lookups are rate limited per IP too,
  // matching the bulk verify API.
  const headerStore = await headers();
  const ip = (headerStore.get('x-real-ip') || headerStore.get('x-forwarded-for')?.split(',')[0] || 'unknown').trim();
  const limiter = await rateLimit(`cert-verify:${ip}`, 30, 10 * 60 * 1000).catch(() => ({ allowed: true }));
  const result = limiter.allowed
    ? await verifyCertificateForEmployer(decodeURIComponent(resolved.code).slice(0, 64))
    : { ...publicCertificateView('', null), verificationCount: null };

  return (
    <div className="dss-public dss-student flex min-h-screen flex-col bg-student-canvas font-sans text-student-body">
      <DSSPublicHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-24 pt-10">
        <Link
          href="/dss/verify"
          className="inline-flex min-h-[48px] items-center gap-2 font-semibold text-student-navy"
        >
          <ArrowLeft size={18} aria-hidden /> Check another certificate
        </Link>

        <h1 className="mt-2 text-3xl font-bold leading-tight text-student-navy">
          Certificate check
        </h1>
        <p className="mt-2 text-lg text-student-muted">
          Checked against the live Digital Sales School register just now.
        </p>

        <div className="mt-6">
          <ResultCard result={result} />
        </div>

        <h2 className="mt-10 text-2xl font-bold text-student-navy">What this certificate means</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-student-muted">
          {CERTIFICATE_MEANING.map((line) => <li key={line}>{line}</li>)}
        </ul>

        <div className="mt-10 rounded-2xl bg-student-navy p-6 text-white">
          <h2 className="text-2xl font-bold">Hiring setters or closers?</h2>
          <p className="mt-2 text-student-blue-soft">
            Certified graduates enter the DSS talent pool for Stage 5 live practice and
            placement. Tell us the role — we introduce graduates who opted in.
          </p>
          <a
            href="mailto:dss@closecrafthq.com?subject=Hiring%20DSS%20graduates"
            className="dss-btn dss-btn--accent mt-4 min-h-[52px] px-6 text-lg"
          >
            Talk to DSS placement
          </a>
        </div>
      </main>
      <DSSPublicFooter />
    </div>
  );
}
