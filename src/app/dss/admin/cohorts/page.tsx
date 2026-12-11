'use client';
import React, { useCallback, useEffect, useState } from 'react';
import ScholarshipPanel from './ScholarshipPanel';
import DssButton from '@/components/dss/DssButton';
import { formatLagosDateTime } from '@/lib/dss/lagos-time';

const card = 'rounded-2xl border border-[#DCE8F5] bg-white p-5 shadow-sm';
const btn = 'dss-btn dss-btn--primary';
const input = 'min-h-[48px] w-full rounded-xl border border-[#DCE8F5] bg-[#F7FAFC] px-3 text-[#10233F]';

export default function DssAdminCohortsPage() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState({ name: 'January 2027 Cohort 1', programme: 'SPRINT', startDate: '2027-01-11', cap: 45, sponsoredSeats: 0, applicationDeadline: '' });
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [doneAction, setDoneAction] = useState<string | null>(null);
  const [live, setLive] = useState({ title: 'Weekend Masterclass — live questions & bonding', startsAt: '', joinUrl: '', hostName: 'Emmanuel (head coach)' });

  const load = useCallback(async () => {
    const res = await fetch('/api/dss/admin/cohorts');
    const json = await res.json().catch(() => ({}));
    if (!res.ok) { setError(json.error || 'Could not load. Please refresh.'); return; }
    setData(json); setError('');
  }, []);
  useEffect(() => { load(); }, [load]);

  async function act(body: any) {
    if (busyAction) return; // one save at a time — no double-submit
    setBusyAction(body.action); setDoneAction(null); setNotice('');
    try {
      const res = await fetch('/api/dss/admin/cohorts', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) { setError(json.error || 'That did not save. Please try again.'); return; }
      setNotice(json.message || 'Saved.'); setDoneAction(body.action);
      window.setTimeout(() => setDoneAction(null), 2500);
      await load();
    } finally { setBusyAction(null); }
  }

  if (!data) return <main className="mx-auto max-w-5xl p-4"><div className={card}>{error || 'Loading cohorts…'}</div></main>;
  const f = data.funnel; const ex = data.exceptions;
  const exceptionTotal = ex.slaOverdue + ex.atRisk + ex.podsWithoutCoach + ex.waitlisted;

  return (
    <main className="mx-auto max-w-5xl space-y-5 p-4 text-[#10233F]">
      <header>
        <h1 className="text-3xl font-bold text-[#0A2E6E]">Cohorts, pods & coaches</h1>
        <p className="mt-1 text-[#42566E]">The system runs itself: students who pay are placed into a cohort and pod automatically (cap and waitlist enforced). You handle exceptions only.</p>
      </header>
      {error && <div className={`${card} border-red-200 bg-red-50 text-red-800`}>{error}</div>}
      {notice && <div className={`${card} border-emerald-200 bg-emerald-50 text-emerald-900`}>{notice}</div>}

      <section className={card} aria-label="What needs you now">
        <h2 className="text-xl font-bold text-[#0A2E6E]">What needs you now</h2>
        {exceptionTotal === 0
          ? <p className="mt-2">All clear. No overdue feedback, no at-risk students, every pod has a coach, nobody waitlisted.</p>
          : <ul className="mt-2 list-disc space-y-1 pl-5">
              {ex.slaOverdue > 0 && <li><strong>{ex.slaOverdue}</strong> coach feedback overdue (24-hour promise) — clear the queue below first.</li>}
              {ex.atRisk > 0 && <li><strong>{ex.atRisk}</strong> student(s) at risk — coach outreach today.</li>}
              {ex.podsWithoutCoach > 0 && <li><strong>{ex.podsWithoutCoach}</strong> pod(s) without a coach — assign one below.</li>}
              {ex.waitlisted > 0 && <li><strong>{ex.waitlisted}</strong> student(s) waitlisted — cohort is full; confirm next steps with them.</li>}
            </ul>}
      </section>

      <section className={card} aria-label="Outcomes funnel">
        <h2 className="text-xl font-bold text-[#0A2E6E]">Outcomes funnel — published definitions</h2>
        <p className="mt-1 text-sm text-[#42566E]">{f.definition}</p>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[['Applied', f.applied], ['Enrolled', f.enrolled], ['Week-1 starters', f.week1Starters],
            ['Reached 50%', f.reached50], ['Finished', f.finished], ['Certified 12/16', f.certified],
            ['Placed', f.placed], ['Completion', f.completionRatePercent === null ? '—' : `${f.completionRatePercent}% / ${f.completionTargetPercent}% target`],
          ].map(([label, value], i) => (
            <div key={String(label)} className={`rounded-2xl bg-gradient-to-br p-4 text-center text-white shadow-md ${['from-[#0A2E6E] to-[#036DFF]','from-[#065F46] to-[#059669]','from-[#4C1D95] to-[#7C3AED]','from-[#155E75] to-[#0E7490]','from-[#92400E] to-[#B45309]'][i % 5]}`}>
              <div className="break-words text-2xl font-extrabold">{value as any}</div>
              <div className="mt-0.5 text-xs font-semibold text-white/90">{label}</div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-sm">Sponsored seats: {data.sponsored.message}</p>
      </section>

      <details className={card}>
        <summary className="flex min-h-[48px] cursor-pointer items-center text-xl font-bold text-[#0A2E6E]">Create a cohort (form)</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold">Cohort name<input className={input} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <label className="text-sm font-semibold">Programme
            <select className={input} value={form.programme} onChange={(e) => setForm({ ...form, programme: e.target.value })}>
              <option value="SPRINT">Career Sprint (4 weeks)</option><option value="FLAGSHIP">Flagship (8 weeks)</option>
            </select></label>
          <label className="text-sm font-semibold">Start date<input type="date" className={input} value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} /></label>
          <label className="text-sm font-semibold">Application deadline<input type="date" className={input} value={form.applicationDeadline} onChange={(e) => setForm({ ...form, applicationDeadline: e.target.value })} /></label>
          <label className="text-sm font-semibold">Seat cap (30–45)<input type="number" min={1} max={45} className={input} value={form.cap} onChange={(e) => setForm({ ...form, cap: Number(e.target.value) })} /></label>
          <label className="text-sm font-semibold">Sponsored seats (0 = closed)<input type="number" min={0} className={input} value={form.sponsoredSeats} onChange={(e) => setForm({ ...form, sponsoredSeats: Number(e.target.value) })} /></label>
        </div>
        <button className={`${btn} mt-4 w-full sm:w-auto`} disabled={!!busyAction} aria-busy={busyAction === 'create-cohort' || undefined} onClick={() => act({ action: 'create-cohort', ...form })}>Create cohort</button>
      </details>

      {data.cohorts.map((c: any) => (
        <section key={c.id} className={card} aria-label={c.name}>
          <h2 className="text-xl font-bold text-[#0A2E6E]">{c.name}</h2>
          <p className="text-sm text-[#42566E]">{c.programme || 'Programme'} · starts {new Date(c.startDate).toLocaleDateString()} · {c.active}/{c.cap} seats filled · {c.waitlisted} waitlisted · {c.sponsoredSeats} sponsored seat(s) configured</p>
          <div className="mt-3 space-y-2">
            {data.pods.filter((p: any) => p.cohortId === c.id).map((p: any) => (
              <div key={p.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-[#F7FAFC] p-3">
                <strong>{p.name}</strong><span className="text-sm">Coach: {p.coachName || 'not assigned yet'}</span>
                <span className="text-sm text-[#42566E]">{c.enrollments.filter((e: any) => e.podId === p.id).length} students</span>
                {!p.coachName && <button className={btn} onClick={() => {
                  const name = window.prompt('Coach name for ' + p.name + '? (Emmanuel = head coach, Cohort 1)');
                  if (name) act({ action: 'assign-coach', podId: p.id, coachName: name });
                }}>Assign coach</button>}
              </div>
            ))}
            <button className={btn} disabled={!!busyAction} onClick={() => act({ action: 'create-pod', cohortId: c.id, name: `Pod ${String.fromCharCode(65 + data.pods.filter((p: any) => p.cohortId === c.id).length)}` })}>Add pod</button>
          </div>
          <ul className="mt-3 divide-y divide-[#EAF1F9]">
            {c.enrollments.map((e: any) => (
              <li key={e.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <span className="font-semibold">{e.name}</span><span>{e.status}</span><span>{e.funding}</span>
                {!e.podId && e.status === 'ACTIVE' && <button className="font-bold text-[#036DFF]" onClick={() => act({ action: 'place-enrollment', enrollmentId: e.id })}>Place in pod</button>}
                {e.funding === 'SELF' && <button className="font-bold text-[#036DFF]" onClick={() => act({ action: 'set-funding', enrollmentId: e.id, funding: 'SPONSORED_FULL' })}>Mark sponsored</button>}
              </li>
            ))}
            {c.enrollments.length === 0 && <li className="py-2 text-sm">No students yet. Paid enrolments land here automatically.</li>}
          </ul>
        </section>
      ))}

      <details className={card}>
        <summary className="flex min-h-[48px] cursor-pointer items-center text-xl font-bold text-[#0A2E6E]">Weekend live masterclass — schedule & questions ({(data.liveSessions || []).length} scheduled)</summary>
        <p className="mt-1 text-sm text-[#42566E]">The human face of the class: live teaching, questions answered, issues handled, learners and faculty bonding. Video stays on Zoom/Meet — students get one plain join button, a question queue, attendance, and the replay after.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold">Title<input className={input} value={live.title} onChange={(e) => setLive({ ...live, title: e.target.value })} /></label>
          <label className="text-sm font-semibold">Date & time (Lagos)<input type="datetime-local" className={input} value={live.startsAt} onChange={(e) => setLive({ ...live, startsAt: e.target.value })} /></label>
          <label className="text-sm font-semibold">Join link (Meet or Zoom)<input className={input} placeholder="https://meet.google.com/…" value={live.joinUrl} onChange={(e) => setLive({ ...live, joinUrl: e.target.value })} /></label>
          <label className="text-sm font-semibold">Host<input className={input} value={live.hostName} onChange={(e) => setLive({ ...live, hostName: e.target.value })} /></label>
        </div>
        <DssButton className="mt-3" loading={busyAction === 'create-live-session'} loadingLabel="Scheduling…"
          success={doneAction === 'create-live-session'} successLabel="Scheduled"
          onClick={() => act({ action: 'create-live-session', ...live, cohortId: data.cohorts[0]?.id })}>Schedule live class</DssButton>
        {(data.liveSessions || []).map((x: any) => (
          <div key={x.id} className="mt-4 rounded-xl bg-[#F7FAFC] p-3">
            <p className="font-semibold">{x.title} — {formatLagosDateTime(x.startsAt)} (Lagos time) · {x.attendanceCount} attended · {x.questions.length} question(s)</p>
            {x.questions.map((q: any) => (
              <p key={q.id} className="mt-1 text-sm">{q.answered ? '✓ ' : ''}<strong>{q.studentName || 'Student'}:</strong> {q.question}
                {!q.answered && <button className="ml-2 font-bold text-[#036DFF]" onClick={() => act({ action: 'answer-question', questionId: q.id })}>Mark answered</button>}</p>
            ))}
            {!x.replayUrl && <button className="mt-2 font-bold text-[#036DFF]" onClick={() => {
              const url = window.prompt('Replay link (YouTube/Drive/Zoom recording):');
              if (url) act({ action: 'set-replay', sessionId: x.id, replayUrl: url });
            }}>Post replay link</button>}
          </div>
        ))}
      </details>

      <details className={card} open={data.slaQueue.some((q: any) => q.sla === 'OVERDUE')}>
        <summary className="flex min-h-[48px] cursor-pointer items-center text-xl font-bold text-[#0A2E6E]">
          Coach feedback queue — {data.slaQueue.length} waiting{ex.slaOverdue > 0 ? `, ${ex.slaOverdue} overdue` : ''} (24-hour promise)
        </summary>
        {data.slaQueue.length === 0 && <p className="mt-2">Nothing waiting. Every scored practice chat has coach feedback.</p>}
        {data.slaQueue.map((q: any) => (
          <div key={q.sessionId} className="mt-3 rounded-xl bg-[#F7FAFC] p-3">
            <p className="font-semibold">{q.title} {q.score !== null && <span>· score {Math.round(q.score)}%</span>}</p>
            <p className="text-sm">{q.sla === 'OVERDUE' ? 'Overdue — feedback was due ' : 'Feedback due '}{new Date(q.dueAt).toLocaleString()}</p>
            <textarea className={`${input} mt-2 min-h-[80px]`} placeholder="One clear strength, one thing to improve, one next rep…"
              value={feedback[q.sessionId] || ''} onChange={(e) => setFeedback({ ...feedback, [q.sessionId]: e.target.value })} />
            <button className={`${btn} mt-2`} disabled={!!busyAction} aria-busy={busyAction === 'coach-feedback' || undefined} onClick={() => act({ action: 'coach-feedback', sessionId: q.sessionId, notes: feedback[q.sessionId] })}>Save feedback</button>
          </div>
        ))}
      </details>

      <section className={card} aria-label="At risk and readiness">
        <h2 className="text-xl font-bold text-[#0A2E6E]">At-risk students & readiness</h2>
        {data.atRisk.length === 0 && <p className="mt-2">No at-risk students right now.</p>}
        {data.atRisk.map((r: any, i: number) => <p key={i} className="mt-1 text-sm"><strong>{r.name}:</strong> {r.reasons.join(' ')}</p>)}
        <h3 className="mt-4 font-bold">Latest readiness checks</h3>
        <p className="text-sm">Every applicant — with or without a readiness check — is listed by name in <a className="font-bold text-[#036DFF] underline" href="/dss/admin/applications">Applications</a>.</p>
        {data.readiness.length === 0 && <p className="text-sm">No readiness checks taken yet. Applicants who applied without one still appear in Applications, marked “readiness check not taken”.</p>}
        {data.readiness.slice(0, 20).map((r: any) => (
          <p key={r.id} className="mt-1 text-sm">{r.name || r.email} — <strong>{r.result.replaceAll('_', ' ')}</strong>
            {r.sponsoredInterest ? ' · interested in sponsored seat' : ''}</p>
        ))}
      </section>

      <ScholarshipPanel />
    </main>
  );
}
