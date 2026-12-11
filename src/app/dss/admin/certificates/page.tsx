'use client';
import React, { useCallback, useEffect, useState } from 'react';
import { Award } from 'lucide-react';

interface Cert {
  id: string; code: string; name?: string; email?: string; programme: string;
  score: number; status: string; issuedAt: string; revocationReason?: string;
}

/** Admin certificates: issued list, revoke, reissue (name correction). */
export default function AdminCertificatesPage() {
  const [certs, setCerts] = useState<Cert[]>([]);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  const load = useCallback(async () => {
    const res = await fetch('/api/dss/admin/certificates');
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { setError(data.error || 'Could not load certificates.'); return; }
    setCerts((data.certificates || []).map((c: any) => ({ id: c.id, code: c.uniqueCode, name: c.user?.name, email: c.user?.email, programme: c.trackTitle, score: c.verifiedScore ?? 0, status: c.status, issuedAt: c.issuedAt, revocationReason: c.revocationReason })));
  }, []);
  useEffect(() => { load(); }, [load]);

  async function act(cert: Cert, action: 'revoke' | 'reissue') {
    const payload: any = { action, credentialId: cert.id };
    if (action === 'revoke') {
      const reason = window.prompt(`Revoke ${cert.code}? Employers will see it as revoked. Reason:`);
      if (!reason) return;
      payload.reason = reason;
    } else {
      if (!window.confirm(`Reissue ${cert.code}? The old ID is revoked and a new certificate ID issued. Name on certificate comes from the student account — correct it there first if needed.`)) return;
    }
    setBusyId(cert.id);
    try {
      const res = await fetch('/api/dss/admin/certificates', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed.');
      await load();
    } catch (err: any) {
      setError(err?.message || 'Failed.');
    } finally { setBusyId(''); }
  }

  return (
    <div className="space-y-5">
      <header>
        <h1 className="flex items-center gap-2 text-3xl font-bold">
          <Award size={30} className="text-student-blue" /> Certificates
        </h1>
        <p className="mt-2 max-w-2xl opacity-80">
          Issued automatically when a student finishes every lesson and passes the
          capstone at 12 of 16. Employers verify at{' '}
          <a href="/dss/verify" className="font-bold underline">/dss/verify</a>.
          Revoke or reissue here — every action is audit-logged.
        </p>
      </header>
      {error && <p className="font-semibold text-red-700">{error}</p>}
      {certs.length === 0 ? (
        <p className="rounded-2xl border border-student-line bg-white p-6">
          No certificates issued yet. The first appears here the moment a student
          completes the course and passes the capstone.
        </p>
      ) : (
        <ul className="space-y-3">
          {certs.map((c) => (
            <li key={c.id} className="rounded-2xl border border-student-line bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-lg font-bold text-student-navy">{c.name || 'Student'}</p>
                  <p className="text-sm opacity-80">
                    {c.programme} · score {c.score}/16 ·{' '}
                    {new Date(c.issuedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
                  </p>
                  <p className="font-mono text-sm">{c.code}</p>
                  <p className={c.status === 'ACTIVE' ? 'font-bold text-emerald-700' : 'font-bold text-red-700'}>
                    {c.status === 'ACTIVE' ? '✓ Active' : `Revoked${c.revocationReason ? ` — ${c.revocationReason}` : ''}`}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a href={`/dss/verify/${c.code}`} target="_blank" rel="noreferrer"
                    className="inline-flex min-h-[48px] items-center rounded-xl border border-student-line px-4 font-bold">
                    Verify page
                  </a>
                  <button disabled={busyId === c.id} onClick={() => act(c, 'reissue')}
                    className="dss-btn min-h-[48px] rounded-xl bg-student-blue px-4 font-bold text-white disabled:opacity-50">
                    Reissue
                  </button>
                  {c.status === 'ACTIVE' && (
                    <button disabled={busyId === c.id} onClick={() => act(c, 'revoke')}
                      className="dss-btn min-h-[48px] rounded-xl bg-red-600 px-4 font-bold text-white disabled:opacity-50">
                      Revoke
                    </button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
