'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  PROVIDER_CATEGORIES,
  PROVIDER_STATUSES,
  SCORECARD_DIMENSIONS,
} from '@/lib/providers/application';

type Application = {
  id: string;
  fullName: string;
  email: string;
  whatsapp: string;
  country: string;
  timezone: string;
  category: string;
  yearsExperience: number;
  portfolioUrl: string;
  proofSummary: string;
  bestResult: string;
  referencesText: string;
  tools: string;
  rateExpectation: string;
  availabilityHoursPerWeek: number;
  startAvailability: string;
  conflicts: string;
  dataHandling: string;
  status: string;
  scorecard: Record<string, number> | null;
  scoreTotal: number | null;
  adminNotes: string | null;
  createdAt: string;
};

const DIM_LABELS: Record<string, string> = {
  proofQuality: 'Proof quality',
  references: 'References',
  calibration: 'Calibration',
  communication: 'Communication',
  reliabilitySla: 'Reliability / SLA',
  confidentialityData: 'Confidentiality / data',
  toolsProcess: 'Tools / process',
  valuesFit: 'Values fit',
};

export default function AdminProvidersPage() {
  const [apps, setApps] = useState<Application[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [draftScores, setDraftScores] = useState<Record<string, Record<string, number>>>({});
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
    const res = await fetch(`/api/admin/providers${qs}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || 'Could not load applications.');
      setApps([]);
      return;
    }
    setError('');
    setApps(data.applications || []);
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function patch(id: string, body: Record<string, unknown>) {
    const res = await fetch('/api/admin/providers', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, ...body }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || 'Update failed.');
      return;
    }
    setError('');
    await load();
  }

  const categoryLabel = (id: string) =>
    PROVIDER_CATEGORIES.find((c) => c.id === id)?.label || id;

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-2xl font-bold">Service provider applications</h1>
      <p className="mt-1 text-sm opacity-80">
        Review queue for foundation-service providers. Bench approval needs a complete
        scorecard ≥32/40 with no zero dimension. Probation and QA apply after approval.
      </p>

      <label className="mt-4 block text-sm font-semibold">
        Filter by status
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="ml-2 min-h-[44px] rounded-lg border px-2"
        >
          <option value="">All</option>
          {PROVIDER_STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </label>

      {error && (
        <p role="alert" className="mt-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
          {error}
        </p>
      )}

      {apps.length === 0 && !error && (
        <p className="mt-8 text-sm opacity-80">No applications in this view yet.</p>
      )}

      <ul className="mt-6 space-y-4">
        {apps.map((a) => {
          const open = openId === a.id;
          const scores = draftScores[a.id] || a.scorecard || {};
          return (
            <li key={a.id} className="rounded-2xl border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold">{a.fullName}</span>{' '}
                  <span className="text-sm opacity-80">
                    {categoryLabel(a.category)} · {a.country} · {a.yearsExperience}y ·{' '}
                    {new Date(a.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <span className="rounded-full border px-2 py-1 text-xs font-bold">
                  {a.status}
                  {a.scoreTotal !== null ? ` · ${a.scoreTotal}/40` : ''}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setOpenId(open ? null : a.id)}
                  className="min-h-[44px] rounded-lg border px-3 text-sm font-semibold"
                >
                  {open ? 'Hide details' : 'Review'}
                </button>
                <select
                  aria-label={`Status for ${a.fullName}`}
                  value={a.status}
                  onChange={(e) => void patch(a.id, { status: e.target.value })}
                  className="min-h-[44px] rounded-lg border px-2 text-sm"
                >
                  {PROVIDER_STATUSES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              {open && (
                <div className="mt-4 space-y-3 text-sm">
                  <p>
                    {a.email} · {a.whatsapp} · {a.timezone} · {a.availabilityHoursPerWeek}h/week ·{' '}
                    starts {a.startAvailability} · rate {a.rateExpectation}
                  </p>
                  <p>
                    Portfolio:{' '}
                    <a href={a.portfolioUrl} target="_blank" rel="noreferrer" className="underline">
                      {a.portfolioUrl}
                    </a>
                  </p>
                  <p><strong>Proof:</strong> {a.proofSummary}</p>
                  <p><strong>Best result:</strong> {a.bestResult}</p>
                  <p><strong>References:</strong> {a.referencesText}</p>
                  <p><strong>Tools:</strong> {a.tools}</p>
                  <p><strong>Conflicts:</strong> {a.conflicts}</p>
                  <p><strong>Data handling:</strong> {a.dataHandling}</p>

                  <fieldset className="rounded-xl border p-3">
                    <legend className="px-1 font-bold">Scorecard (0–5 each)</legend>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {SCORECARD_DIMENSIONS.map((dim) => (
                        <label key={dim} className="flex items-center justify-between gap-2">
                          <span>{DIM_LABELS[dim]}</span>
                          <input
                            type="number"
                            min={0}
                            max={5}
                            step={1}
                            value={scores[dim] ?? ''}
                            onChange={(e) =>
                              setDraftScores((prev) => ({
                                ...prev,
                                [a.id]: { ...scores, [dim]: Number(e.target.value) },
                              }))
                            }
                            className="min-h-[44px] w-20 rounded-lg border px-2"
                          />
                        </label>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => void patch(a.id, { scorecard: scores })}
                      className="mt-3 min-h-[44px] rounded-lg border px-3 font-semibold"
                    >
                      Save scorecard
                    </button>
                  </fieldset>

                  <label className="block">
                    <span className="font-bold">Admin notes</span>
                    <textarea
                      rows={3}
                      value={draftNotes[a.id] ?? a.adminNotes ?? ''}
                      onChange={(e) =>
                        setDraftNotes((prev) => ({ ...prev, [a.id]: e.target.value }))
                      }
                      className="mt-1 w-full rounded-lg border px-3 py-2"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      void patch(a.id, { adminNotes: draftNotes[a.id] ?? a.adminNotes ?? '' })
                    }
                    className="min-h-[44px] rounded-lg border px-3 font-semibold"
                  >
                    Save notes
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </main>
  );
}
