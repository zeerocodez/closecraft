'use client';
import React, { useCallback, useEffect, useState } from 'react';
import DssButton from '@/components/dss/DssButton';

const card = 'rounded-2xl border border-[#DCE8F5] bg-white p-5 shadow-sm';
const input = 'min-h-[48px] w-full rounded-xl border border-[#DCE8F5] bg-[#F7FAFC] px-3 text-[#10233F]';

/**
 * First-cohort 50% scholarship drive controls (11 Dec 2026):
 * seats/open config + accept-with-scholarship by email. Full
 * tuition AND scholarship price AND saved shown side by side.
 */
export default function ScholarshipPanel() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [seats, setSeats] = useState(0);
  const [open, setOpen] = useState(false);
  const [award, setAward] = useState({ learnerEmail: '', learnerName: '', productSlug: 'dss-career-sprint' });
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [doneAction, setDoneAction] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch('/api/dss/admin/scholarship');
    const json = await res.json().catch(() => ({}));
    if (!res.ok) { setError(json.error || 'Could not load scholarship drive.'); return; }
    setData(json); setError('');
    setSeats(json.cohort?.scholarshipSeats ?? 0);
    setOpen(Boolean(json.cohort?.scholarshipOpen));
  }, []);
  useEffect(() => { load(); }, [load]);

  async function act(body: any) {
    if (busyAction) return;
    setBusyAction(body.action); setDoneAction(null); setNotice(''); setError('');
    try {
      const res = await fetch('/api/dss/admin/scholarship', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) { setError(json.error || 'That did not save. Please try again.'); return; }
      setNotice(json.message || 'Saved.'); setDoneAction(body.action);
      window.setTimeout(() => setDoneAction(null), 2500);
      await load();
    } finally { setBusyAction(null); }
  }

  return (
    <section className={card} aria-label="First-cohort scholarship drive">
      <h2 className="text-xl font-bold text-[#0A2E6E]">First-cohort scholarship drive (locked rate)</h2>
      <p className="mt-1 text-sm text-[#42566E]">
        Scholarship is awarded on application, readiness and acceptance. Set the seats, open the drive,
        then award accepted applicants below — checkout applies their half automatically.
      </p>
      {error && <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-red-800">{error}</div>}
      {notice && <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-900">{notice}</div>}
      {!data ? <p className="mt-3">Loading scholarship drive…</p> : (
        <>
          <p className="mt-3 font-semibold">{data.seats.message}</p>
          <ul className="mt-2 space-y-1 text-sm">
            {data.prices.map((p: any) => <li key={p.productSlug}><strong>{p.title}:</strong> {p.line}</li>)}
          </ul>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <label className="text-sm font-semibold">Scholarship seats (0 = closed)
              <input type="number" min={0} max={45} className={input} value={seats}
                onChange={(e) => setSeats(Number(e.target.value))} />
            </label>
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" className="h-5 w-5" checked={open}
                onChange={(e) => setOpen(e.target.checked)} /> Drive open
            </label>
            <DssButton loading={busyAction === 'config'} loadingLabel="Saving…"
              success={doneAction === 'config'} successLabel="Saved"
              onClick={() => act({ action: 'config', scholarshipSeats: seats, scholarshipOpen: open })}>
              Save drive settings
            </DssButton>
          </div>
          <h3 className="mt-6 font-bold text-[#0A2E6E]">Accept an applicant with scholarship</h3>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold">Applicant email
              <input type="email" className={input} value={award.learnerEmail} placeholder="student@example.com"
                onChange={(e) => setAward({ ...award, learnerEmail: e.target.value })} />
            </label>
            <label className="text-sm font-semibold">Applicant name
              <input type="text" className={input} value={award.learnerName}
                onChange={(e) => setAward({ ...award, learnerName: e.target.value })} />
            </label>
            <label className="text-sm font-semibold">Programme
              <select className={input} value={award.productSlug}
                onChange={(e) => setAward({ ...award, productSlug: e.target.value })}>
                {data.prices.map((p: any) => (
                  <option key={p.productSlug} value={p.productSlug}>
                    {p.title} — full ₦{p.fullTuitionNGN.toLocaleString()}, pays ₦{p.scholarshipPayableNGN.toLocaleString()}
                  </option>
                ))}
              </select>
            </label>
            <DssButton disabled={!award.learnerEmail} loading={busyAction === 'award'} loadingLabel="Awarding…"
              success={doneAction === 'award'} successLabel="Awarded"
              onClick={() => act({ action: 'award', ...award })}>
              Award scholarship (locked rate)
            </DssButton>
          </div>
          {data.awards.length > 0 && (
            <ul className="mt-4 space-y-1 text-sm">
              {data.awards.map((a: any) => (
                <li key={a.id}>
                  <strong>{a.learnerName || a.learnerEmail}</strong> · {a.productSlug} · {a.status} ·
                  full ₦{a.fullTuitionNGN.toLocaleString()}, pays ₦{a.payableNGN.toLocaleString()},
                  saves ₦{(a.fullTuitionNGN - a.payableNGN).toLocaleString()}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
