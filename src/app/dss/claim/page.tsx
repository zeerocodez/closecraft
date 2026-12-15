'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import DSSPublicHeader from '@/components/dss/DSSPublicHeader';
import DSSPublicFooter from '@/components/dss/DSSPublicFooter';


const PROGRAMMES = [
  { slug: 'dss-starter', label: 'DSS Starter — \u20a620,000' },
  { slug: 'dss-career-sprint', label: '4-Week Career Sprint — \u20a6150,000' },
  { slug: 'dss-setters-route', label: 'Setters Route (Flagship) — \u20a6150,000' },
  { slug: 'dss-closers-route', label: 'Closers Route (Flagship) — \u20a6150,000' },
  { slug: 'dss-live-roleplay-internship', label: 'Live Role Plays & Internship Track — \u20a6150,000' },
  { slug: 'dss-both-routes', label: 'Both Routes Bundle — \u20a6250,000 (founding cohort \u20a6225,000)' },
];

/**
 * /dss/claim serves two buyers (15 Dec 2026):
 * - ?token=… — set-password / magic sign-in link from our email.
 * - no token — Nestuge/Selar buyers register their purchase here;
 *   an admin verifies it against the provider sale record and the
 *   sign-in link follows by email. No second enrolment, no re-pay.
 */
function ClaimForm() {
  const params = useSearchParams();
  const token = params.get('token') || '';
  if (token) return <PasswordClaim token={token} />;
  return (
    <PurchaseClaim
      initialProvider={(params.get('provider') || '').toLowerCase()}
      initialProgramme={params.get('programme') || ''}
    />
  );
}

function PurchaseClaim({ initialProvider, initialProgramme }: { initialProvider: string; initialProgramme: string }) {
  const [provider, setProvider] = useState(initialProvider === 'selar' ? 'SELAR' : 'NESTUGE');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [orderReference, setOrderReference] = useState('');
  const [programmeSlug, setProgrammeSlug] = useState(
    PROGRAMMES.some((p) => p.slug === initialProgramme) ? initialProgramme : 'dss-career-sprint',
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch('/api/dss/external-claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider, name, email, orderReference, programmeSlug }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error || 'Something went wrong. Please try again.'); return; }
      setDone(data.message || 'Claim received.');
    } catch {
      setError('Network problem. Check your connection and try again — your purchase is safe.');
    } finally {
      setBusy(false);
    }
  }

  const inputClass = 'mt-2 min-h-[52px] w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-base';

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-10 sm:py-14">
      <p className="text-sm font-bold uppercase tracking-wide" style={{ color: '#036DFF' }}>Bought on Nestuge or Selar?</p>
      <h1 className="mt-2 text-3xl font-bold leading-tight" style={{ color: '#0A2E6E' }}>
        Start your DSS programme
      </h1>
      <p className="mt-3 text-base leading-relaxed text-slate-600">
        You already paid — <strong>do not pay or enrol again</strong>. Tell us the email and
        order reference from your receipt. We match it to the sale, enrol you once, and email
        your sign-in link.
      </p>

      {done !== null ? (
        <div className="mt-8 rounded-2xl border border-emerald-200 bg-emerald-50 p-6" role="status">
          <h2 className="text-xl font-bold text-emerald-900">Claim received</h2>
          <p className="mt-2 text-slate-700">{done}</p>
          <p className="mt-2 text-slate-700">
            Watch the inbox for <strong>{email}</strong> — including spam/promotions. Your
            sign-in link arrives there once verified.
          </p>
          <Link href="/dss/help" className="mt-5 inline-flex min-h-[52px] items-center rounded-xl px-6 font-bold text-white" style={{ background: '#0A2E6E' }}>
            Need help?
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-8 space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div>
            <label htmlFor="provider" className="font-bold text-slate-900">Where did you buy?</label>
            <select id="provider" value={provider} onChange={(e) => setProvider(e.target.value)} className={inputClass}>
              <option value="NESTUGE">Nestuge</option>
              <option value="SELAR">Selar</option>
            </select>
          </div>
          <div>
            <label htmlFor="programme" className="font-bold text-slate-900">Programme you bought</label>
            <select id="programme" value={programmeSlug} onChange={(e) => setProgrammeSlug(e.target.value)} className={inputClass}>
              {PROGRAMMES.map((p) => (
                <option key={p.slug} value={p.slug}>{p.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="name" className="font-bold text-slate-900">Your name</label>
            <input id="name" type="text" autoComplete="name" value={name}
              onChange={(e) => setName(e.target.value)} className={inputClass} placeholder="e.g. Adeola Bello" />
          </div>
          <div>
            <label htmlFor="email" className="font-bold text-slate-900">Email you paid with</label>
            <p className="text-sm text-slate-500">Your DSS account and sign-in link will use this exact email.</p>
            <input id="email" type="email" autoComplete="email" required value={email}
              onChange={(e) => setEmail(e.target.value)} className={inputClass} placeholder="you@example.com" />
          </div>
          <div>
            <label htmlFor="orderReference" className="font-bold text-slate-900">Order reference</label>
            <p className="text-sm text-slate-500">Exactly as it appears on your Nestuge/Selar receipt or confirmation email.</p>
            <input id="orderReference" type="text" required value={orderReference}
              onChange={(e) => setOrderReference(e.target.value)} className={inputClass} placeholder="e.g. NST-123456" />
          </div>
          {error && <p role="alert" className="rounded-xl bg-rose-50 p-4 font-semibold text-rose-800">{error}</p>}
          <button type="submit" disabled={busy}
            className="min-h-[52px] w-full rounded-xl font-bold text-white disabled:opacity-60" style={{ background: '#0A2E6E' }}>
            {busy ? 'Registering your purchase…' : 'Register my purchase'}
          </button>
          <p className="text-sm leading-relaxed text-slate-500">
            One purchase enrols one student, once. If you already enrolled through our website,
            sign in instead — and if you ever paid twice by mistake, contact us for a refund of
            the duplicate.
          </p>
        </form>
      )}
    </main>
  );
}

function PasswordClaim({ token }: { token: string }) {
  const [valid, setValid] = useState<boolean | null>(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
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
