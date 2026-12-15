'use client';

import { useCallback, useEffect, useState } from 'react';

type Claim = {
  id: string;
  provider: string;
  providerName: string;
  email: string;
  name: string | null;
  orderReference: string;
  programmeSlug: string;
  programmeName: string;
  status: string;
  duplicateEnrolment: boolean;
  rejectionReason: string | null;
  reviewedAt: string | null;
  createdAt: string | null;
};

const STATUS_STYLE: Record<string, string> = {
  PENDING: 'bg-amber-100 text-amber-900',
  PROCESSING: 'bg-sky-100 text-sky-900',
  APPROVED: 'bg-emerald-100 text-emerald-900',
  REJECTED: 'bg-rose-100 text-rose-900',
};

/**
 * DSS Admin → Claims (15 Dec 2026). Nestuge/Selar buyers waiting for
 * verification. One dominant action per pending claim: match the
 * order reference + email + programme against the provider sale
 * record, then Approve (enrols once, emails magic sign-in) or
 * Reject with a reason the buyer can act on.
 */
export default function DssAdminClaimsPage() {
  const [claims, setClaims] = useState<Claim[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/dss/admin/external-claims');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not load claims.');
        setClaims([]);
        return;
      }
      setClaims(data.claims || []);
    } catch {
      setError('Network problem loading claims.');
      setClaims([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function act(claim: Claim, action: 'approve' | 'reject') {
    setBusyId(claim.id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/dss/admin/external-claims', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ claimId: claim.id, action, reason: reasons[claim.id] || '' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Something went wrong.');
        return;
      }
      setNotice(
        action === 'approve'
          ? data.alreadyEnrolled
            ? `${claim.email} was already enrolled — no second enrolment created. Check for a duplicate payment to refund.`
            : `${claim.email} enrolled in ${claim.programmeName}. Sign-in link emailed.`
          : `Claim rejected. ${claim.email} was emailed the reason and how to resubmit.`,
      );
      await load();
    } catch {
      setError('Network problem. The claim state is unchanged — try again.');
    } finally {
      setBusyId(null);
    }
  }

  const pending = (claims || []).filter((c) => c.status === 'PENDING');
  const decided = (claims || []).filter((c) => c.status !== 'PENDING');

  function claimCard(claim: Claim) {
    const busy = busyId === claim.id;
    return (
      <article
        key={claim.id}
        className="rounded-3xl border border-student-line bg-white p-5 shadow-sm"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-lg font-extrabold text-student-navy">
              {claim.name || claim.email}
            </h3>
            <p className="break-all text-sm text-slate-600">{claim.email}</p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-extrabold ${STATUS_STYLE[claim.status] || 'bg-slate-100 text-slate-700'}`}
          >
            {claim.status}
          </span>
        </div>
        <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="font-bold text-slate-500">Bought on</dt>
            <dd className="font-semibold text-student-navy">{claim.providerName}</dd>
          </div>
          <div>
            <dt className="font-bold text-slate-500">Order reference</dt>
            <dd className="break-all font-mono font-semibold text-student-navy">
              {claim.orderReference}
            </dd>
          </div>
          <div>
            <dt className="font-bold text-slate-500">Programme</dt>
            <dd className="font-semibold text-student-navy">{claim.programmeName}</dd>
          </div>
          <div>
            <dt className="font-bold text-slate-500">Submitted</dt>
            <dd className="font-semibold text-student-navy">
              {claim.createdAt ? new Date(claim.createdAt).toLocaleString('en-NG') : '—'}
            </dd>
          </div>
        </dl>

        {claim.status === 'APPROVED' && claim.duplicateEnrolment && (
          <p className="mt-4 rounded-2xl bg-amber-50 p-4 text-sm font-semibold text-amber-900">
            Already enrolled before this claim — no second enrolment was created. If this was a
            second payment, refund the duplicate on {claim.providerName}.
          </p>
        )}
        {claim.status === 'REJECTED' && claim.rejectionReason && (
          <p className="mt-4 rounded-2xl bg-rose-50 p-4 text-sm font-semibold text-rose-900">
            Rejection reason sent: {claim.rejectionReason}
          </p>
        )}

        {(claim.status === 'PENDING' || claim.status === 'REJECTED') && (
          <div className="mt-5 space-y-3">
            <p className="text-sm font-semibold text-slate-600">
              First match reference + email + programme against your {claim.providerName} sale
              record. Approve only when all three agree.
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => act(claim, 'approve')}
              className="min-h-[52px] w-full rounded-2xl bg-gradient-to-r from-student-navy to-student-blue px-6 font-extrabold text-white disabled:opacity-60"
            >
              {busy ? 'Working…' : 'Verified — approve and enrol'}
            </button>
            <label className="block">
              <span className="text-sm font-bold text-slate-700">
                If rejecting, tell the buyer why (sent by email)
              </span>
              <input
                type="text"
                value={reasons[claim.id] || ''}
                onChange={(e) => setReasons((r) => ({ ...r, [claim.id]: e.target.value }))}
                placeholder="e.g. Reference not found in Nestuge sales — check your receipt"
                className="mt-2 min-h-[52px] w-full rounded-2xl border border-student-line bg-student-raised px-4 text-base"
              />
            </label>
            <button
              type="button"
              disabled={busy}
              onClick={() => act(claim, 'reject')}
              className="min-h-[52px] w-full rounded-2xl border-2 border-rose-200 bg-white px-6 font-extrabold text-rose-800 disabled:opacity-60"
            >
              Reject claim
            </button>
          </div>
        )}
      </article>
    );
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1 className="text-3xl font-extrabold text-student-navy">Purchase claims</h1>
      <p className="mt-2 leading-relaxed text-slate-600">
        Buyers from Nestuge and Selar register at{' '}
        <span className="font-mono font-semibold">closecrafthq.com/dss/claim</span>. Verify each
        against the provider sale record, then approve — enrolment and the sign-in email happen
        automatically, exactly once.
      </p>

      {notice && (
        <p role="status" className="mt-5 rounded-2xl bg-emerald-50 p-4 font-semibold text-emerald-900">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-5 rounded-2xl bg-rose-50 p-4 font-semibold text-rose-900">
          {error}
        </p>
      )}

      {claims === null ? (
        <p className="mt-8 text-slate-600">Loading claims…</p>
      ) : claims.length === 0 ? (
        <div className="mt-8 rounded-3xl border border-student-line bg-white p-6">
          <h2 className="text-xl font-extrabold text-student-navy">No claims yet</h2>
          <p className="mt-2 text-slate-600">
            When a Nestuge or Selar buyer registers their purchase, they will appear here for
            verification. Put the claim link in your Nestuge/Selar delivery message so buyers
            find it immediately after paying.
          </p>
        </div>
      ) : (
        <>
          <h2 className="mt-8 text-xl font-extrabold text-student-navy">
            Waiting for you ({pending.length})
          </h2>
          <div className="mt-4 space-y-4">
            {pending.length === 0 ? (
              <p className="rounded-3xl border border-student-line bg-white p-5 font-semibold text-slate-600">
                Nothing waiting. Every claim has been decided.
              </p>
            ) : (
              pending.map(claimCard)
            )}
          </div>
          {decided.length > 0 && (
            <>
              <h2 className="mt-10 text-xl font-extrabold text-student-navy">Decided</h2>
              <div className="mt-4 space-y-4">{decided.map(claimCard)}</div>
            </>
          )}
        </>
      )}
    </main>
  );
}
