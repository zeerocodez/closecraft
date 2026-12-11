'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { BadgeCheck, Ban, HelpCircle, Lock, Search } from 'lucide-react';
import { MAX_BULK_CODES, type PublicCertificateView } from '@/lib/dss/certificate';

type Result = PublicCertificateView & { verificationCount: number | null };

const STATUS_UI: Record<Result['status'], { label: string; classes: string; Icon: any }> = {
  valid: { label: 'Valid certificate', classes: 'border-emerald-300 bg-emerald-50 text-emerald-900', Icon: BadgeCheck },
  revoked: { label: 'Revoked — do not rely on this certificate', classes: 'border-red-300 bg-red-50 text-red-900', Icon: Ban },
  not_public: { label: 'Not publicly listed', classes: 'border-amber-300 bg-amber-50 text-amber-900', Icon: Lock },
  not_found: { label: 'No record found', classes: 'border-red-300 bg-red-50 text-red-900', Icon: HelpCircle },
};

export function ResultCard({ result }: { result: Result }) {
  const ui = STATUS_UI[result.status];
  const Icon = ui.Icon;
  return (
    <article className={`rounded-2xl border-2 p-5 ${ui.classes}`}>
      <p className="flex items-center gap-2 font-bold">
        <Icon size={22} aria-hidden /> {ui.label}
      </p>
      <p className="mt-1 font-mono text-sm">{result.code}</p>
      {result.status === 'valid' || result.status === 'revoked' ? (
        <dl className="mt-4 grid grid-cols-1 gap-3 text-student-body sm:grid-cols-2">
          <div>
            <dt className="text-xs font-bold uppercase tracking-wide text-student-muted">Graduate</dt>
            <dd className="text-lg font-bold">{result.graduateName}</dd>
          </div>
          <div>
            <dt className="text-xs font-bold uppercase tracking-wide text-student-muted">Programme</dt>
            <dd className="font-semibold">{result.programme}</dd>
          </div>
          <div>
            <dt className="text-xs font-bold uppercase tracking-wide text-student-muted">Issued</dt>
            <dd className="font-semibold">
              {result.issuedOn
                ? new Date(`${result.issuedOn}T00:00:00Z`).toLocaleDateString('en-GB', {
                    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
                  })
                : '—'}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-bold uppercase tracking-wide text-student-muted">Standard</dt>
            <dd className="font-semibold">{result.standard}</dd>
          </div>
          <div>
            <dt className="text-xs font-bold uppercase tracking-wide text-student-muted">Issuer</dt>
            <dd className="font-semibold">{result.issuer}</dd>
          </div>
          {result.verificationCount !== null && (
            <div>
              <dt className="text-xs font-bold uppercase tracking-wide text-student-muted">Checks</dt>
              <dd className="font-semibold">Verified {result.verificationCount} time{result.verificationCount === 1 ? '' : 's'}</dd>
            </div>
          )}
        </dl>
      ) : result.status === 'not_public' ? (
        <p className="mt-2 text-student-muted">
          This graduate has chosen not to list their certificate publicly. Ask them to share
          their verification link, or contact DSS placement below.
        </p>
      ) : (
        <p className="mt-2 text-student-muted">
          No Digital Sales School certificate matches this ID. Check the ID exactly as printed —
          a genuine DSS certificate always carries an ID in this format.
        </p>
      )}
      {result.status === 'valid' && (
        <Link
          href={`/dss/verify/${encodeURIComponent(result.code)}/certificate`}
          className="dss-btn dss-btn--quiet mt-4 min-h-[48px] px-5"
        >
          View the certificate
        </Link>
      )}
    </article>
  );
}

export default function VerifyClient() {
  const [mode, setMode] = useState<'single' | 'bulk'>('single');
  const [single, setSingle] = useState('');
  const [bulk, setBulk] = useState('');
  const [results, setResults] = useState<Result[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function check(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/dss/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: mode === 'single' ? single : bulk }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'We could not check that just now. Please try again.');
      setResults(data.results);
    } catch (err: any) {
      setResults(null);
      setError(err?.message || 'We could not check that just now. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="flex gap-2" role="tablist" aria-label="Verification mode">
        {(['single', 'bulk'] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={`min-h-[48px] rounded-full px-5 font-bold ${
              mode === m ? 'bg-student-navy text-white' : 'bg-white text-student-navy border border-student-blue-soft'
            }`}
          >
            {m === 'single' ? 'Check one certificate' : 'Bulk check (hiring teams)'}
          </button>
        ))}
      </div>

      <form onSubmit={check} className="mt-4 rounded-2xl border border-student-blue-soft bg-white p-5 shadow-sm">
        {mode === 'single' ? (
          <>
            <label htmlFor="cert-code" className="font-bold text-student-navy">Certificate ID</label>
            <p className="mt-1 text-sm text-student-muted">Printed on the certificate, e.g. DSS-2027-7K9QX2M4PD-8</p>
            <input
              id="cert-code"
              value={single}
              onChange={(e) => setSingle(e.target.value)}
              placeholder="DSS-2027-…"
              autoComplete="off"
              className="mt-3 min-h-[56px] w-full rounded-xl bg-student-raised px-4 font-mono text-lg text-student-body outline-none focus:ring-2 focus:ring-student-blue"
              required
            />
          </>
        ) : (
          <>
            <label htmlFor="cert-bulk" className="font-bold text-student-navy">Certificate IDs</label>
            <p className="mt-1 text-sm text-student-muted">
              One per line, up to {MAX_BULK_CODES} at a time. We check each against the live register.
            </p>
            <textarea
              id="cert-bulk"
              value={bulk}
              onChange={(e) => setBulk(e.target.value)}
              rows={6}
              placeholder={'DSS-2027-…\nDSS-2027-…'}
              className="mt-3 w-full rounded-xl bg-student-raised px-4 py-3 font-mono text-base text-student-body outline-none focus:ring-2 focus:ring-student-blue"
              required
            />
          </>
        )}
        <button
          type="submit"
          disabled={busy}
          aria-busy={busy}
          className="dss-btn dss-btn--primary mt-4 min-h-[56px] w-full px-6 text-lg disabled:opacity-60"
        >
          <Search size={20} aria-hidden /> {busy ? 'Checking the register…' : 'Verify'}
        </button>
        {error && <p className="mt-3 font-semibold text-red-700" role="alert">{error}</p>}
      </form>

      {results && (
        <div className="mt-6 space-y-4" aria-live="polite">
          {results.map((r) => <ResultCard key={r.code} result={r} />)}
        </div>
      )}
    </div>
  );
}
