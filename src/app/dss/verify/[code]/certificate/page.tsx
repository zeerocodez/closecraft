import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { verifyCertificateForEmployer } from '@/lib/practice/credentials';
import { certificateVerifyUrl } from '@/lib/dss/certificate';
import PrintButton from './PrintButton';

export const metadata = {
  title: 'DSS certificate | Digital Sales School',
  description: 'Digital Sales School certificate of assessed competence.',
};
export const dynamic = 'force-dynamic';

const BASE = 'https://www.closecrafthq.com';

/**
 * The certificate document itself (Emmanuel, 11 Dec 2026): premium,
 * printable A4 landscape, issued automatically on capstone pass.
 * Only a valid, publicly listed certificate renders as a document;
 * revoked/unknown states say so plainly.
 */
export default async function CertificateDocumentPage({
  params,
}: {
  params: Promise<{ code: string }> | { code: string };
}) {
  const resolved = await Promise.resolve(params);
  const result = await verifyCertificateForEmployer(decodeURIComponent(resolved.code));
  const verifyUrl = certificateVerifyUrl(BASE, result.code);

  if (result.status !== 'valid') {
    return (
      <main className="dss-public flex min-h-screen flex-col items-center justify-center bg-[#F7FAFC] px-5 font-sans text-[#10233F]">
        <h1 className="text-3xl font-bold text-[#0A2E6E]">
          {result.status === 'revoked' ? 'This certificate has been revoked.' : 'No certificate to show.'}
        </h1>
        <p className="mt-3 max-w-md text-center text-[#42566E]">
          {result.status === 'revoked'
            ? 'It is no longer valid and must not be relied on.'
            : 'We could not find a valid, publicly listed certificate with that ID.'}
        </p>
        <Link href="/dss/verify" className="dss-btn dss-btn--primary mt-6 min-h-[52px] px-6">
          Check a certificate
        </Link>
      </main>
    );
  }

  const issued = result.issuedOn
    ? new Date(`${result.issuedOn}T00:00:00Z`).toLocaleDateString('en-GB', {
        day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
      })
    : '';

  return (
    <main className="dss-public min-h-screen bg-[#F7FAFC] px-4 py-8 font-sans text-[#10233F] print:bg-white print:p-0">
      <div className="mx-auto max-w-5xl">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <Link href={`/dss/verify/${encodeURIComponent(result.code)}`} className="font-semibold text-[#0A2E6E]">
            ← Verification record
          </Link>
          <PrintButton />
        </div>

        <article
          className="relative overflow-hidden rounded-3xl border-4 border-[#0A2E6E] bg-white px-6 py-10 text-center shadow-xl sm:px-14 print:rounded-none print:shadow-none"
          style={{ aspectRatio: '297 / 210' }}
        >
          <div className="absolute inset-x-0 top-0 h-3 bg-gradient-to-r from-[#0A2E6E] via-[#036DFF] to-[#0A2E6E]" />
          <Image
            src="/images/dss-logo.png"
            alt="Digital Sales School"
            width={220}
            height={80}
            className="mx-auto h-16 w-auto object-contain"
            priority
          />
          <p className="mt-4 text-sm font-bold uppercase tracking-[0.3em] text-[#036DFF]">
            Certificate of Assessed Competence
          </p>
          <p className="mt-6 text-[#42566E]">This certifies that</p>
          <h1 className="mt-2 text-4xl font-bold text-[#0A2E6E] sm:text-5xl">{result.graduateName}</h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-[#42566E]">
            completed <strong className="text-[#10233F]">{result.programme}</strong> and met the
            Digital Sales School capstone standard — assessed practice across eight criteria,
            at least 12 of 16, with no compliance breach.
          </p>

          <div className="mt-8 grid grid-cols-1 gap-6 text-left sm:grid-cols-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-[#42566E]">Issued</p>
              <p className="font-bold">{issued}</p>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-[#42566E]">Issuer</p>
              <p className="font-bold">{result.issuer}</p>
              <p className="text-sm text-[#42566E]">Emmanuel Effiong, Founder &amp; Head Coach</p>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-[#42566E]">Certificate ID</p>
              <p className="font-mono font-bold">{result.code}</p>
              <p className="break-all text-sm text-[#036DFF]">{verifyUrl}</p>
            </div>
          </div>

          <p className="mt-8 text-sm text-[#42566E]">
            Verify this certificate any time at the address above. An assessed professional
            certificate — not a university degree, and not a guarantee of employment.
          </p>
        </article>
      </div>
    </main>
  );
}
