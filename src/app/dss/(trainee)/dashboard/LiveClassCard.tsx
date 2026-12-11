'use client';
import React, { useState } from 'react';
import { liveJoinLabel, LIVE_CLASS_GUIDANCE } from '@/lib/dss/cohort-system';
import DssButton from '@/components/dss/DssButton';
import { formatLagosDateTime } from '@/lib/dss/lagos-time';

export default function LiveClassCard({ session }: { session: any }) {
  const [question, setQuestion] = useState('');
  const [notice, setNotice] = useState('');
  const [asking, setAsking] = useState(false);
  const [asked, setAsked] = useState(false);
  const starts = new Date(session.startsAt);
  const past = starts.getTime() < Date.now() - 2 * 3600_000;

  async function post(body: any) {
    if (body.action === 'ask') {
      if (asking) return;
      setAsking(true); setAsked(false);
    }
    try {
      const res = await fetch('/api/dss/live-session', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      setNotice(json.message || json.error || 'Please try again.');
      if (json.ok && body.action === 'ask') {
        setQuestion(''); setAsked(true);
        window.setTimeout(() => setAsked(false), 2500);
      }
    } finally { if (body.action === 'ask') setAsking(false); }
  }

  return (
    <div>
      <p className="text-sm font-bold uppercase tracking-wide text-student-blue">Weekend live masterclass</p>
      <h2 className="mt-1 text-xl font-bold text-student-navy">{session.title}</h2>
      <p className="mt-1 text-student-body">
        {formatLagosDateTime(starts)} (Lagos time)
        {session.hostName ? <> with <strong>{session.hostName}</strong></> : null}
      </p>
      <p className="mt-2 text-student-body">{LIVE_CLASS_GUIDANCE}</p>
      <p className="mt-1 text-sm text-student-muted">
        What to expect: live teaching, answers to your questions, help with anything blocking
        you, and time with your classmates and faculty.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        {!past && session.joinUrl && (
          <a href={session.joinUrl} target="_blank" rel="noreferrer"
            onClick={() => post({ action: 'attend', sessionId: session.id })}
            className="dss-btn dss-btn--primary min-h-[52px] px-5">
            {liveJoinLabel(session.joinUrl)}
          </a>
        )}
        {!past && !session.joinUrl && <p className="font-semibold">Join link coming soon — check back before class.</p>}
        {session.replayUrl && (
          <a href={session.replayUrl} target="_blank" rel="noreferrer"
            className="dss-btn dss-btn--quiet min-h-[52px] px-5">
            Watch the replay
          </a>
        )}
        {past && !session.replayUrl && <p className="text-sm">Replay will be posted here after class.</p>}
      </div>
      {!past && (
        <div className="mt-4">
          <label className="text-sm font-bold text-student-navy" htmlFor="live-q">Ask a question before class</label>
          <textarea id="live-q" value={question} onChange={(e) => setQuestion(e.target.value)}
            className="mt-1 min-h-[72px] w-full rounded-xl border border-[#DCE8F5] bg-[#F7FAFC] p-3"
            placeholder="Example: A prospect asked for a discount I cannot give. What exactly do I say?" />
          <DssButton variant="accent" className="mt-2" loading={asking} loadingLabel="Sending…"
            success={asked} successLabel="Question sent"
            onClick={() => post({ action: 'ask', sessionId: session.id, question })}>
            Send question to my teacher
          </DssButton>
        </div>
      )}
      {notice && <p className="mt-2 text-sm font-semibold">{notice}</p>}
    </div>
  );
}
