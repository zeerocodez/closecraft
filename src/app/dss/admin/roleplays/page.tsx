import React from 'react';
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { BrainCircuit } from 'lucide-react';
import { listAuthorisedScenarios } from '@/lib/practice/scenarios';

// Phase 5 honesty fix: this page previously rendered a hard-coded
// "no scenarios configured" panel with a dead scenario-create button.
// The DSS scenario catalogue is real — it is defined in the curriculum code
// and served to students through the Practice Studio — so the admin view now
// lists the actual authorised scenarios, read-only.
export default async function RoleplaysAdminPage() {
  const session = await auth();
  if (!session?.user) redirect('/login');

  const scenarios = await listAuthorisedScenarios({ organizationId: null });

  return (
    <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-accent-deep/20 bg-accent-deep/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-brand-teal">
          <BrainCircuit size={14} /> AI Practice
        </div>
        <h1 className="text-3xl font-bold text-white">AI Scenarios</h1>
        <p className="mt-1 text-sm text-on-surface-variant">
          The buyer roleplay scenarios students practise against in the Practice Studio. The catalogue
          ships with the DSS curriculum — {scenarios.length}{' '}
          {scenarios.length === 1 ? 'scenario is' : 'scenarios are'} live.
        </p>
      </div>

      {scenarios.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-accent-deep/30 bg-dss-card p-12 text-center shadow-xl">
          <h2 className="mb-2 text-xl font-bold text-white">No scenarios available</h2>
          <p className="mx-auto max-w-sm text-sm text-on-surface-variant">
            The authorised scenario catalogue returned no scenarios for this workspace.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-accent-deep/30 bg-dss-card shadow-xl">
          <table className="w-full text-left text-sm text-gray-300">
            <thead className="border-b border-white/5 bg-dss-inset">
              <tr>
                <th className="px-6 py-4 font-bold text-white">Scenario</th>
                <th className="px-6 py-4 font-bold text-white">Workshop</th>
                <th className="px-6 py-4 font-bold text-white">Difficulty</th>
                <th className="px-6 py-4 font-bold text-white">Channel</th>
                <th className="px-6 py-4 text-right font-bold text-white">Est. Minutes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {scenarios.map((scenario) => (
                <tr key={scenario.id} className="transition-colors hover:bg-white/5">
                  <td className="px-6 py-4">
                    <div className="font-bold text-white">{scenario.title}</div>
                    <div className="text-xs text-on-surface-muted">
                      {scenario.buyerPersona.name} · {scenario.buyerPersona.company}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    {scenario.workshopNumber ? (
                      <span className="text-xs text-gray-300">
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
                    <span className="rounded border border-white/5 bg-dss-inset px-2 py-1 text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                      {scenario.difficulty}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-xs text-gray-300">{scenario.channel}</td>
                  <td className="px-6 py-4 text-right text-xs text-gray-300">
                    {scenario.estimatedMinutes ?? '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
