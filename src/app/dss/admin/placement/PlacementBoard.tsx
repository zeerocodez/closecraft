'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Briefcase, CheckCircle2, Loader2, Plus, Users } from 'lucide-react';

/**
 * Admin placement board (Stage 5, 11 Dec 2026). Plain language,
 * one dominant next action per section, almost-clear panels with
 * navy/blue from the DSS logo. The certification gate lives in the
 * service layer — this board only ever lists certified students in
 * the talent pool, and the API refuses anyone else.
 */

type Employer = {
  id: string;
  name: string;
  contactName?: string | null;
  contactEmail?: string | null;
  type: string;
  rolesNeeded: string;
  status: string;
};
type PoolEntry = {
  studentId: string;
  name: string;
  email: string | null;
  track: string | null;
  score: number | null;
  portfolioCount: number;
  livePlacement: { id: string; status: string; role: string } | null;
};
type Placement = {
  id: string;
  role: string;
  status: string;
  startDate?: string | null;
  endDate?: string | null;
  payAmount?: number | null;
  payCurrency: string;
  student: { user: { name: string | null; email: string } };
  employer: { id: string; name: string };
};

const panel = 'rounded-2xl bg-[#F7FAFF] p-5 text-[#0A2E6E] shadow-sm sm:p-6';
const label = 'block text-xs font-bold uppercase tracking-wide text-[#0A2E6E]/70';
const input =
  'mt-1 w-full min-h-[48px] rounded-xl border border-[#0A2E6E]/15 bg-white px-3 py-2 text-base text-[#0A2E6E] outline-none focus:border-[#036DFF]';
const primaryBtn =
  'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#0A2E6E] px-5 py-2.5 font-bold text-white transition-colors hover:bg-[#036DFF] disabled:opacity-60';
const ghostBtn =
  'inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#0A2E6E]/20 bg-white px-4 py-2 text-sm font-semibold text-[#0A2E6E] transition-colors hover:border-[#036DFF] disabled:opacity-60';

function statusWord(status: string) {
  return status.toLowerCase().replace('_', ' ');
}
function roleWord(role: string) {
  return role === 'CLOSER' ? 'Closer — runs sales calls' : 'Setter — books appointments';
}
function dateWord(value?: string | null) {
  if (!value) return 'date to confirm';
  return new Date(value).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function PlacementBoard() {
  const [employers, setEmployers] = useState<Employer[]>([]);
  const [pool, setPool] = useState<PoolEntry[]>([]);
  const [placements, setPlacements] = useState<Placement[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [employerForm, setEmployerForm] = useState({
    name: '',
    contactName: '',
    contactEmail: '',
    type: 'EXTERNAL',
    rolesNeeded: 'BOTH',
  });
  const [placeForm, setPlaceForm] = useState({
    studentId: '',
    employerId: '',
    role: 'SETTER',
    startDate: '',
    endDate: '',
    payAmount: '',
    payCurrency: 'NGN',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/dss/admin/placement');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not load the placement board.');
      setEmployers(data.employers || []);
      setPool(data.pool || []);
      setPlacements(data.placements || []);
    } catch (err: any) {
      setError(err.message || 'Could not load the placement board.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function act(body: Record<string, unknown>, success: string) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch('/api/dss/admin/placement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'That did not work. Please try again.');
      setMessage(success);
      await load();
      return true;
    } catch (err: any) {
      setError(err.message || 'That did not work. Please try again.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  const activeEmployers = employers.filter((e) => e.status === 'ACTIVE');
  const running = placements.filter((p) => p.status === 'ACTIVE' || p.status === 'PROPOSED');
  const waiting = pool.filter((p) => !p.livePlacement);

  if (loading) {
    return (
      <div className={`${panel} flex items-center gap-3`}>
        <Loader2 className="animate-spin text-[#036DFF]" size={20} />
        <p className="font-semibold">Loading the placement board…</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex items-start gap-2 rounded-2xl bg-red-50 p-4 font-semibold text-red-800" role="alert">
          <AlertCircle size={20} className="mt-0.5 shrink-0" /> {error}
        </div>
      )}
      {message && (
        <div className="flex items-start gap-2 rounded-2xl bg-emerald-50 p-4 font-semibold text-emerald-800" role="status">
          <CheckCircle2 size={20} className="mt-0.5 shrink-0" /> {message}
        </div>
      )}

      <section className={panel} aria-label="Placement summary">
        <div className="grid grid-cols-1 gap-3 text-center min-[480px]:grid-cols-3">
          <div className="rounded-3xl bg-gradient-to-br from-[#92400E] to-[#B45309] p-5 text-white shadow-lg shadow-amber-900/20">
            <p className="text-4xl font-extrabold">{waiting.length}</p>
            <p className="mt-1 text-xs font-semibold text-white/90">Certified, waiting for a match</p>
          </div>
          <div className="rounded-3xl bg-gradient-to-br from-[#065F46] to-[#059669] p-5 text-white shadow-lg shadow-emerald-900/20">
            <p className="text-4xl font-extrabold">{running.length}</p>
            <p className="mt-1 text-xs font-semibold text-white/90">Placements proposed or running</p>
          </div>
          <div className="rounded-3xl bg-gradient-to-br from-[#0A2E6E] to-[#036DFF] p-5 text-white shadow-lg shadow-blue-900/20">
            <p className="text-4xl font-extrabold">{activeEmployers.length}</p>
            <p className="mt-1 text-xs font-semibold text-white/90">Employers ready to take graduates</p>
          </div>
        </div>
        <p className="mt-4 text-sm leading-relaxed text-[#0A2E6E]/80">
          Next step: {waiting.length > 0 && activeEmployers.length > 0
            ? 'match a waiting graduate with an employer below.'
            : waiting.length > 0
              ? 'add an employer below so waiting graduates can be matched.'
              : 'when a student passes certification (12 of 16), they appear here ready to match.'}
        </p>
      </section>

      <section className={panel} aria-label="Talent pool">
        <h2 className="flex items-center gap-2 text-xl font-extrabold">
          <Users size={20} className="text-[#036DFF]" /> Talent pool — certified graduates
        </h2>
        <p className="mt-1 text-sm text-[#0A2E6E]/80">
          Only students who passed certification (12 of 16) appear here. Nobody else can be placed.
        </p>
        {pool.length === 0 ? (
          <p className="mt-4 rounded-xl bg-white p-4 font-semibold">
            No certified graduates yet. When a student passes, they will appear here automatically.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {pool.map((entry) => (
              <li key={entry.studentId} className="flex flex-col gap-3 rounded-xl bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate font-bold">{entry.name}</p>
                  <p className="text-sm text-[#0A2E6E]/70">
                    {entry.track ? `${entry.track === 'CLOSER' ? 'Closer' : 'Setter'} track` : 'Track not set'}
                    {entry.score != null ? ` · scored ${entry.score} of 16` : ' · certified'}
                    {entry.portfolioCount > 0 ? ` · ${entry.portfolioCount} portfolio item${entry.portfolioCount === 1 ? '' : 's'}` : ''}
                  </p>
                  {entry.livePlacement && (
                    <p className="text-sm font-semibold text-[#036DFF]">
                      Placement {statusWord(entry.livePlacement.status)} — {roleWord(entry.livePlacement.role)}
                    </p>
                  )}
                </div>
                {!entry.livePlacement && (
                  <button
                    type="button"
                    className={primaryBtn}
                    onClick={() => {
                      setPlaceForm((f) => ({ ...f, studentId: entry.studentId }));
                      document.getElementById('place-graduate')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                  >
                    Place {entry.name.split(' ')[0]}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={panel} id="place-graduate" aria-label="Create a placement">
        <h2 className="flex items-center gap-2 text-xl font-extrabold">
          <Briefcase size={20} className="text-[#036DFF]" /> Place a graduate
        </h2>
        <p className="mt-1 text-sm text-[#0A2E6E]/80">
          A placement is 2 to 4 weeks of live practice. The employer pays the student directly —
          we only record the agreement here. The student sees it on their placement page.
        </p>
        <form
          className="mt-4 grid gap-4 sm:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await act(
              {
                action: 'create-placement',
                studentId: placeForm.studentId,
                employerId: placeForm.employerId,
                role: placeForm.role,
                startDate: placeForm.startDate || undefined,
                endDate: placeForm.endDate || undefined,
                payAmount: placeForm.payAmount || undefined,
                payCurrency: placeForm.payCurrency,
              },
              'Placement proposed. The student can see it now; start it when dates are confirmed.',
            );
            if (ok) setPlaceForm((f) => ({ ...f, studentId: '', startDate: '', endDate: '', payAmount: '' }));
          }}
        >
          <div>
            <label className={label} htmlFor="place-student">Graduate (certified only)</label>
            <select id="place-student" required className={input} value={placeForm.studentId}
              onChange={(e) => setPlaceForm({ ...placeForm, studentId: e.target.value })}>
              <option value="">Choose a graduate…</option>
              {waiting.map((entry) => (
                <option key={entry.studentId} value={entry.studentId}>
                  {entry.name}{entry.score != null ? ` — ${entry.score}/16` : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={label} htmlFor="place-employer">Employer</label>
            <select id="place-employer" required className={input} value={placeForm.employerId}
              onChange={(e) => setPlaceForm({ ...placeForm, employerId: e.target.value })}>
              <option value="">Choose an employer…</option>
              {activeEmployers.map((employer) => (
                <option key={employer.id} value={employer.id}>{employer.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={label} htmlFor="place-role">Role</label>
            <select id="place-role" className={input} value={placeForm.role}
              onChange={(e) => setPlaceForm({ ...placeForm, role: e.target.value })}>
              <option value="SETTER">Setter — books appointments</option>
              <option value="CLOSER">Closer — runs sales calls</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={label} htmlFor="place-pay">Pay (employer pays student)</label>
              <input id="place-pay" inputMode="numeric" placeholder="e.g. 150000" className={input}
                value={placeForm.payAmount}
                onChange={(e) => setPlaceForm({ ...placeForm, payAmount: e.target.value })} />
            </div>
            <div>
              <label className={label} htmlFor="place-currency">Currency</label>
              <select id="place-currency" className={input} value={placeForm.payCurrency}
                onChange={(e) => setPlaceForm({ ...placeForm, payCurrency: e.target.value })}>
                <option value="NGN">NGN ₦</option>
                <option value="USD">USD $</option>
              </select>
            </div>
          </div>
          <div>
            <label className={label} htmlFor="place-start">Start date</label>
            <input id="place-start" type="date" className={input} value={placeForm.startDate}
              onChange={(e) => setPlaceForm({ ...placeForm, startDate: e.target.value })} />
          </div>
          <div>
            <label className={label} htmlFor="place-end">End date (2–4 weeks later)</label>
            <input id="place-end" type="date" className={input} value={placeForm.endDate}
              onChange={(e) => setPlaceForm({ ...placeForm, endDate: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <button type="submit" className={`${primaryBtn} w-full sm:w-auto`} disabled={busy || waiting.length === 0 || activeEmployers.length === 0}>
              {busy ? <Loader2 className="animate-spin" size={18} /> : null} Propose placement
            </button>
            {(waiting.length === 0 || activeEmployers.length === 0) && (
              <p className="mt-2 text-sm font-semibold text-[#0A2E6E]/70">
                You need at least one certified graduate waiting and one active employer to propose a placement.
              </p>
            )}
          </div>
        </form>
      </section>

      <section className={panel} aria-label="Placements">
        <h2 className="text-xl font-extrabold">Placements</h2>
        {placements.length === 0 ? (
          <p className="mt-3 rounded-xl bg-white p-4 font-semibold">No placements yet. The first match you make will appear here.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {placements.map((placement) => (
              <li key={placement.id} className="rounded-xl bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold">
                      {placement.student.user.name || placement.student.user.email} → {placement.employer.name}
                    </p>
                    <p className="text-sm text-[#0A2E6E]/70">
                      {roleWord(placement.role)} · {dateWord(placement.startDate)} to {dateWord(placement.endDate)}
                      {placement.payAmount != null
                        ? ` · ${placement.payCurrency} ${Number(placement.payAmount).toLocaleString()} paid by employer`
                        : ''}
                    </p>
                  </div>
                  <span className="rounded-full bg-[#036DFF]/10 px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-[#036DFF]">
                    {statusWord(placement.status)}
                  </span>
                </div>
                {(placement.status === 'PROPOSED' || placement.status === 'ACTIVE') && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {placement.status === 'PROPOSED' && (
                      <button type="button" className={primaryBtn} disabled={busy}
                        onClick={() => act({ action: 'update-placement-status', placementId: placement.id, status: 'ACTIVE' }, 'Placement started. The student has been shown it as active.')}>
                        Start placement
                      </button>
                    )}
                    {placement.status === 'ACTIVE' && (
                      <button type="button" className={primaryBtn} disabled={busy}
                        onClick={() => act({ action: 'update-placement-status', placementId: placement.id, status: 'COMPLETED' }, 'Placement marked completed. Well done to the graduate.')}>
                        Mark completed
                      </button>
                    )}
                    <button type="button" className={ghostBtn} disabled={busy}
                      onClick={() => act({ action: 'update-placement-status', placementId: placement.id, status: 'ENDED_EARLY' }, 'Placement ended early. The graduate stays in the talent pool.')}>
                      End early
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={panel} aria-label="Employers">
        <h2 className="text-xl font-extrabold">Employers</h2>
        <p className="mt-1 text-sm text-[#0A2E6E]/80">
          Businesses that can take a certified graduate for live practice. CloseCraft clients first.
        </p>
        {employers.length > 0 && (
          <ul className="mt-4 space-y-3">
            {employers.map((employer) => (
              <li key={employer.id} className="flex flex-col gap-3 rounded-xl bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate font-bold">{employer.name}</p>
                  <p className="text-sm text-[#0A2E6E]/70">
                    {employer.type === 'CLOSECRAFT_CLIENT' ? 'CloseCraft client' : 'External business'}
                    {' · needs '}
                    {employer.rolesNeeded === 'BOTH' ? 'setters and closers' : employer.rolesNeeded === 'CLOSER' ? 'closers' : 'setters'}
                    {employer.contactName ? ` · ${employer.contactName}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-[#036DFF]/10 px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-[#036DFF]">
                    {statusWord(employer.status)}
                  </span>
                  {employer.status === 'ACTIVE' ? (
                    <button type="button" className={ghostBtn} disabled={busy}
                      onClick={() => act({ action: 'update-employer', employerId: employer.id, status: 'PAUSED' }, `${employer.name} paused — no new placements until reactivated.`)}>
                      Pause
                    </button>
                  ) : (
                    <button type="button" className={ghostBtn} disabled={busy}
                      onClick={() => act({ action: 'update-employer', employerId: employer.id, status: 'ACTIVE' }, `${employer.name} is active for placements.`)}>
                      Activate
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        <form
          className="mt-5 grid gap-4 border-t border-[#0A2E6E]/10 pt-5 sm:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await act(
              { action: 'create-employer', ...employerForm },
              `${employerForm.name} added. You can place a graduate with them now.`,
            );
            if (ok) setEmployerForm({ name: '', contactName: '', contactEmail: '', type: 'EXTERNAL', rolesNeeded: 'BOTH' });
          }}
        >
          <div>
            <label className={label} htmlFor="emp-name">Business name</label>
            <input id="emp-name" required className={input} value={employerForm.name}
              onChange={(e) => setEmployerForm({ ...employerForm, name: e.target.value })} />
          </div>
          <div>
            <label className={label} htmlFor="emp-contact">Contact person</label>
            <input id="emp-contact" className={input} value={employerForm.contactName}
              onChange={(e) => setEmployerForm({ ...employerForm, contactName: e.target.value })} />
          </div>
          <div>
            <label className={label} htmlFor="emp-email">Contact email</label>
            <input id="emp-email" type="email" className={input} value={employerForm.contactEmail}
              onChange={(e) => setEmployerForm({ ...employerForm, contactEmail: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={label} htmlFor="emp-type">Type</label>
              <select id="emp-type" className={input} value={employerForm.type}
                onChange={(e) => setEmployerForm({ ...employerForm, type: e.target.value })}>
                <option value="CLOSECRAFT_CLIENT">CloseCraft client</option>
                <option value="EXTERNAL">External business</option>
              </select>
            </div>
            <div>
              <label className={label} htmlFor="emp-roles">Needs</label>
              <select id="emp-roles" className={input} value={employerForm.rolesNeeded}
                onChange={(e) => setEmployerForm({ ...employerForm, rolesNeeded: e.target.value })}>
                <option value="BOTH">Setters + closers</option>
                <option value="SETTER">Setters</option>
                <option value="CLOSER">Closers</option>
              </select>
            </div>
          </div>
          <div className="sm:col-span-2">
            <button type="submit" className={`${primaryBtn} w-full sm:w-auto`} disabled={busy}>
              <Plus size={18} /> Add employer
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
