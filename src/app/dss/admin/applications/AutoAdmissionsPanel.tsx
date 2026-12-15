'use client';

import React, { useState } from 'react';

/**
 * Automatic admissions panel (11 Dec 2026). Emmanuel: "Shouldn't
 * the flow be automatic? I shouldn't have to manually verify all
 * application." System accepts; this panel shows the switches,
 * the exception queue (his decisions), and the automated activity
 * log. Manual buttons below remain as override.
 */
export type AutoAdmissionsData = {
  settings: { autoAccept: boolean; autoScholarship: boolean; readinessThreshold: string };
  exceptions: Array<{ leadId: string; name: string; email: string; reason: string; appliedAt: string }>;
  seatOverrides: Array<{ leadId: string | null; email: string; reason: string | null; at: string }>;
  activity: Array<{ id: string; action: string; reason: string | null; at: string }>;
};

const ACTION_LABELS: Record<string, string> = {
  DSS_AUTO_ACCEPTED_SCHOLARSHIP: 'Auto-accepted + scholarship (locked rate)',
  DSS_AUTO_ACCEPTED: 'Auto-accepted (published tuition)',
  DSS_AUTO_READINESS_INVITED: 'Readiness invite sent',
  DSS_AUTO_NOT_YET: 'Not-yet support email sent',
  DSS_AUTO_EXCEPTION: 'Flagged for your decision',
};

export default function AutoAdmissionsPanel({ data }: { data: AutoAdmissionsData }) {
  const [settings, setSettings] = useState(data.settings);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function save(next: typeof settings) {
    setSettings(next);
    setSaving(true);
    setNote(null);
    try {
      const res = await fetch('/api/dss/admin/admissions-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      });
      const body = await res.json().catch(() => ({}));
      setNote(body.message || body.error || 'Saved.');
      if (res.ok) setTimeout(() => window.location.reload(), 1200);
    } catch {
      setNote('That did not save. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  const toggle = (
    label: string,
    hint: string,
    value: boolean,
    onChange: (v: boolean) => void,
  ) => (
    <label className="flex min-h-[52px] cursor-pointer items-center justify-between gap-4 rounded-xl bg-slate-50 px-4 py-3">
      <span>
        <span className="block text-sm font-bold text-student-navy">{label}</span>
        <span className="block text-xs text-slate-600">{hint}</span>
      </span>
      <input
        type="checkbox"
        checked={value}
        disabled={saving}
        onChange={(e) => onChange(e.target.checked)}
        className="h-6 w-6 shrink-0 accent-[#0A2E6E]"
        aria-label={label}
      />
    </label>
  );

  return (
    <section className="mb-6 rounded-2xl border border-student-blue/20 bg-white p-4 shadow-sm sm:p-5" aria-label="Automatic admissions">
      <h2 className="text-lg font-extrabold text-student-navy">Automatic admissions</h2>
      <p className="mt-1 text-sm text-slate-600">
        The system accepts applicants who pass readiness — account, cohort, pod and scholarship
        handled. You only decide the exceptions below. Manual buttons further down still override.
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {toggle('Auto-accept', 'Ready applicants are accepted instantly, no queue.', settings.autoAccept,
          (v) => save({ ...settings, autoAccept: v }))}
        {toggle('Auto-scholarship (50%)', 'Awarded while drive seats remain; honest waitlist after.', settings.autoScholarship,
          (v) => save({ ...settings, autoScholarship: v }))}
      </div>
      <label className="mt-3 block text-sm font-bold text-student-navy">
        Readiness needed to auto-accept
        <select
          value={settings.readinessThreshold}
          disabled={saving}
          onChange={(e) => save({ ...settings, readinessThreshold: e.target.value })}
          className="mt-1 block min-h-[48px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-800 sm:w-80"
        >
          <option value="READY_WITH_SUPPORT">Ready, or ready with support (recommended)</option>
          <option value="READY">Fully ready only — others come to you</option>
        </select>
      </label>
      {note ? <p className="mt-3 rounded-xl bg-student-blue-soft px-4 py-3 text-sm font-semibold text-student-navy" role="status">{note}</p> : null}

      <h3 className="mt-6 text-base font-extrabold text-student-navy">
        Needs your decision ({data.exceptions.length + data.seatOverrides.length})
      </h3>
      {data.exceptions.length === 0 && data.seatOverrides.length === 0 ? (
        <p className="mt-1 text-sm text-slate-600">Nothing needs you. The system is handling admissions.</p>
      ) : (
        <ul className="mt-2 divide-y divide-slate-100">
          {data.exceptions.map((e) => (
            <li key={e.leadId} className="py-3">
              <p className="text-sm font-bold text-slate-900">{e.name} <span className="font-normal text-slate-500">{e.email}</span></p>
              <p className="text-sm text-slate-600">{e.reason} Use the manual buttons on their card below.</p>
            </li>
          ))}
          {data.seatOverrides.map((o, i) => (
            <li key={`seat-${i}`} className="py-3">
              <p className="text-sm font-bold text-slate-900">{o.email || 'Applicant'} <span className="font-normal text-slate-500">scholarship override</span></p>
              <p className="text-sm text-slate-600">{o.reason} Award manually from Cohorts if you want to override.</p>
            </li>
          ))}
        </ul>
      )}

      <h3 className="mt-6 text-base font-extrabold text-student-navy">Automated activity</h3>
      {data.activity.length === 0 ? (
        <p className="mt-1 text-sm text-slate-600">No automated admissions yet — the next ready applicant will appear here.</p>
      ) : (
        <ul className="mt-2 divide-y divide-slate-100">
          {data.activity.map((a) => (
            <li key={a.id} className="py-2.5">
              <p className="text-sm font-bold text-slate-900">
                {ACTION_LABELS[a.action] || a.action}
                <span className="ml-2 text-xs font-normal text-slate-500">
                  {new Date(a.at).toLocaleString('en-NG', { timeZone: 'Africa/Lagos' })}
                </span>
              </p>
              {a.reason ? <p className="text-sm text-slate-600">{a.reason}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
