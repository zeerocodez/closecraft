import React from 'react';
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { BrainCircuit } from 'lucide-react';
import { listAuthorisedScenarios } from '@/lib/practice/scenarios';
import { getEngineHealthStats } from '@/lib/practice/analytics';
import { safeAdminQuery } from '@/lib/dss/admin-safe';
import AdminNotAvailable from '../AdminNotAvailable';

// Phase 5 honesty fix: this page previously rendered a hard-coded
// "no scenarios configured" panel with a dead scenario-create button.
// The DSS scenario catalogue is real — it is defined in the curriculum code
// and served to students through the Practice Studio — so the admin view now
// lists the actual authorised scenarios, read-only.
export default async function RoleplaysAdminPage() {
  const session = await auth();
  if (!session?.user) redirect('/login');

  const scenariosResult = await safeAdminQuery('AI scenario catalogue', [] as any[], () =>
    listAuthorisedScenarios({ organizationId: null }),
  );
  const scenarios = scenariosResult.value;
  const healthResult = await safeAdminQuery('AI engine health', null as any, () =>
    getEngineHealthStats(30),
  );
  const health = healthResult.value;

  return (
    <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-accent-deep/20 bg-accent-deep/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-brand-teal">
          <BrainCircuit size={14} /> AI Practice
        </div>
        <h1 className="text-3xl font-bold text-student-navy">AI Scenarios</h1>
        <p className="mt-1 text-sm text-on-surface-variant">
          The buyer roleplay scenarios students practise against in the Practice Studio. The catalogue
          ships with the DSS curriculum — {scenarios.length}{' '}
          {scenarios.length === 1 ? 'scenario is' : 'scenarios are'} live.
        </p>
      </div>

      <section aria-label="AI engine health" className="mb-8 rounded-2xl border border-student-line bg-white p-5 shadow-sm">
        <h2 className="text-lg font-bold text-student-navy">AI engine health — last 30 days</h2>
        {healthResult.unavailable || !health ? (
          <p className="mt-1 text-sm text-on-surface-variant">Engine health is not available right now.</p>
        ) : (
          <div className="mt-3 grid grid-cols-1 gap-3 text-sm text-slate-600 sm:grid-cols-2 lg:grid-cols-4">
            <p><strong className="text-student-navy">Buyer turns:</strong> {health.buyerTurnsRecorded}
              {Object.entries(health.buyerModes || {}).map(([mode, count]: any) => (
                <span key={mode} className="block">{mode}: {count}</span>
              ))}
              {health.buyerTurnsRecorded === 0 && <span className="block">No buyer telemetry recorded yet — turns record from now on.</span>}
            </p>
            <p><strong className="text-student-navy">Evaluations:</strong> {health.evaluationsCompleted} completed · {health.evaluationsFailed} failed
              {Object.entries(health.engineModes || {}).map(([mode, count]: any) => (
                <span key={mode} className="block">{mode}: {count}</span>
              ))}
            </p>
            <p><strong className="text-student-navy">Sessions:</strong> {health.sessionsStarted} started · {health.sessionsCompleted} completed</p>
            <p><strong className="text-student-navy">Buyer latency:</strong> {health.buyerAverageLatencyMs === null ? '—' : `${health.buyerAverageLatencyMs} ms average`}</p>
          </div>
        )}
        <p className="mt-2 text-xs text-on-surface-muted">Model names mean the AI buyer/evaluator ran; deterministic means the built-in buyer answered (no key, anti-gaming, or provider fallback).</p>
      </section>

      {scenariosResult.unavailable ? (
        <AdminNotAvailable what="AI scenario catalogue" />
      ) : scenarios.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-accent-deep/30 bg-dss-card p-12 text-center shadow-xl">
          <h2 className="mb-2 text-xl font-bold text-student-navy">No scenarios available</h2>
          <p className="mx-auto max-w-sm text-sm text-on-surface-variant">
            The authorised scenario catalogue returned no scenarios for this workspace.
          </p>
        </div>
      ) : (
        <>
        <div className="space-y-3 md:hidden">
          {scenarios.map((scenario) => (
            <article key={scenario.id} className="rounded-3xl border border-student-line bg-white p-5 shadow-sm">
              <p className="break-words font-bold text-student-navy">{scenario.title}</p>
              <p className="mt-0.5 text-xs text-on-surface-muted">{scenario.buyerPersona.name} · {scenario.buyerPersona.company}</p>
              <div className="mt-3 flex flex-wrap gap-2 text-[10px] font-bold uppercase tracking-widest">
                <span className="rounded-full bg-student-blue-soft px-3 py-1.5 text-student-navy">{scenario.workshopNumber ? `W${scenario.workshopNumber}${scenario.workshopTitle ? ` — ${scenario.workshopTitle}` : ''}` : 'Workshop —'}</span>
                {scenario.isCapstone && <span className="rounded-full bg-student-success-soft px-3 py-1.5 text-student-success">Capstone</span>}
                <span className="rounded-full bg-student-raised px-3 py-1.5 text-slate-600">{scenario.difficulty}</span>
                <span className="rounded-full bg-student-raised px-3 py-1.5 text-slate-600">{scenario.channel}</span>
                <span className="rounded-full bg-student-raised px-3 py-1.5 text-slate-600">{scenario.estimatedMinutes ?? '—'} min</span>
              </div>
            </article>
          ))}
        </div>
        <div className="hidden overflow-hidden rounded-2xl border border-student-line bg-white shadow-sm md:block">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="border-b border-student-line bg-dss-inset">
              <tr>
                <th className="px-6 py-4 font-bold text-student-navy">Scenario</th>
                <th className="px-6 py-4 font-bold text-student-navy">Workshop</th>
                <th className="px-6 py-4 font-bold text-student-navy">Difficulty</th>
                <th className="px-6 py-4 font-bold text-student-navy">Channel</th>
                <th className="px-6 py-4 text-right font-bold text-student-navy">Est. Minutes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-student-raised">
              {scenarios.map((scenario) => (
                <tr key={scenario.id} className="transition-colors hover:bg-student-raised">
                  <td className="px-6 py-4">
                    <div className="font-bold text-student-navy">{scenario.title}</div>
                    <div className="text-xs text-on-surface-muted">
                      {scenario.buyerPersona.name} · {scenario.buyerPersona.company}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    {scenario.workshopNumber ? (
                      <span className="text-xs text-slate-600">
                        W{scenario.workshopNumber}
                        {scenario.workshopTitle ? ` — ${scenario.workshopTitle}` : ''}
                      </span>
                    ) : (
                      <span className="text-xs italic text-on-surface-muted">—</span>
                    )}
                    {scenario.isCapstone && (
                      <span className="ml-2 rounded border border-brand-teal/30 bg-accent-deep/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-brand-teal">
                        Capstone
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <span className="rounded border border-student-line bg-dss-inset px-2 py-1 text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                      {scenario.difficulty}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-xs text-slate-600">{scenario.channel}</td>
                  <td className="px-6 py-4 text-right text-xs text-slate-600">
                    {scenario.estimatedMinutes ?? '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
    </main>
  );
}
