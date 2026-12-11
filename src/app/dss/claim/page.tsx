'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import DSSPublicHeader from '@/components/dss/DSSPublicHeader';
import DSSPublicFooter from '@/components/dss/DSSPublicFooter';

function ClaimForm() {
  const params = useSearchParams();
  const token = params.get('token') || '';
  const [valid, setValid] = useState<boolean | null>(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    if (!token) { setValid(false); return; }
    fetch(`/api/dss/claim?token=${encodeURIComponent(token)}`)
      .then((r) => r.json())
      .then((d) => setValid(!!d.valid))
      .catch(() => setValid(false));
  }, [token]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) { setError('Choose a password of at least 8 characters.'); return; }
    if (password !== confirm) { setError('The two passwords do not match. Type them again.'); return; }
    setBusy(true);
    try {
      const res = await fetch('/api/dss/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error || 'Something went wrong. Please try again.'); return; }
      setDone(data.email || '');
    } catch {
      setError('Network problem. Check your connection and try again — your place is safe.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-10 sm:py-14">
      <p className="text-sm font-bold uppercase tracking-wide" style={{ color: '#036DFF' }}>Step 3 of 4</p>
      <h1 className="mt-2 text-3xl font-bold leading-tight" style={{ color: '#0A2E6E' }}>
        Set your password
      </h1>
      <p className="mt-3 text-base leading-relaxed text-slate-600">
        Pay → check your email → <strong>set password</strong> → start Lesson 1.
        Your enrolment is already active; this password is your key in.
      </p>

      {done !== null ? (
        <div className="mt-8 rounded-2xl border border-emerald-200 bg-emerald-50 p-6">
          <h2 className="text-xl font-bold text-emerald-900">You are in. Welcome to DSS.</h2>
          <p className="mt-2 text-slate-700">
            Sign in{done ? <> with <strong>{done}</strong></> : ''} and your dashboard will show
            your cohort, your pod and Lesson 1 as your next step.
          </p>
          <Link href="/login" className="mt-5 inline-flex min-h-[52px] items-center rounded-xl px-6 font-bold text-white" style={{ background: '#0A2E6E' }}>
            Sign in and start Lesson 1
          </Link>
        </div>
      ) : valid === false ? (
        <div className="mt-8 rounded-2xl border border-amber-200 bg-amber-50 p-6">
          <h2 className="text-xl font-bold text-amber-900">This link is not working</h2>
          <p className="mt-2 text-slate-700">
            It may have expired or already been used. Your payment and place are safe.
            Open the newest email from us, or contact us and we will send a fresh link.
          </p>
          <Link href="/dss/help" className="mt-5 inline-flex min-h-[52px] items-center rounded-xl px-6 font-bold text-white" style={{ background: '#0A2E6E' }}>
            Get help
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-8 space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div>
            <label htmlFor="password" className="font-bold text-slate-900">Choose a password</label>
            <p className="text-sm text-slate-500">At least 8 characters. Something only you know.</p>
            <input id="password" type="password" autoComplete="new-password" value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-2 min-h-[52px] w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-base" />
          </div>
          <div>
            <label htmlFor="confirm" className="font-bold text-slate-900">Type it again</label>
            <input id="confirm" type="password" autoComplete="new-password" value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="mt-2 min-h-[52px] w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-base" />
          </div>
          {error && <p role="alert" className="rounded-xl bg-rose-50 p-4 font-semibold text-rose-800">{error}</p>}
          <button type="submit" disabled={busy || valid === null}
            className="min-h-[52px] w-full rounded-xl font-bold text-white disabled:opacity-60" style={{ background: '#0A2E6E' }}>
            {busy ? 'Setting your password…' : 'Set password and continue'}
          </button>
        </form>
      )}
    </main>
  );
}

export default function DssClaimPage() {
  return (
    <div className="min-h-screen" style={{ background: '#F7FAFC' }}>
      <DSSPublicHeader />
      <Suspense fallback={<main className="mx-auto max-w-xl px-4 py-14 text-slate-600">Loading…</main>}>
        <ClaimForm />
      </Suspense>
      <DSSPublicFooter />
    </div>
  );
}
