import React from 'react';
import Link from 'next/link';
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { getCloseRetainOverview, getLeadCallBrief } from '@/lib/close-retain/service';
import { closerOwnerLabel, DSS_STAFFING_NOTE } from '@/lib/close-retain/staffing';
import { EMPTY_LIBRARY_NOTE } from '@/lib/close-retain/objections';
import { formatRate } from '@/lib/close-retain/scoreboard';

export const metadata = {
  title: 'Close & Retain | CloseCraft HQ',
  description:
    'Close-support and retain/reactivate: call briefs, tenant-approved objection responses, approval-gated follow-up drafts and a revenue scoreboard with honest denominators.',
};

export default async function CloseRetainPage({
  searchParams,
}: {
  searchParams: Promise<{ leadId?: string }>;
}) {
  const session = await auth();
  const organizationId = (session as { organizationId?: string } | null)?.organizationId;
  if (!session?.user || !organizationId) redirect('/login');

  const { leadId } = await searchParams;
  const overview = await getCloseRetainOverview(organizationId);
  const selected = leadId ? await getLeadCallBrief(organizationId, leadId) : null;

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6 space-y-6 text-on-surface">
      <header>
        <h1 className="text-2xl font-bold">Close &amp; Retain</h1>
        <p className="mt-1 text-sm text-on-surface-variant">{closerOwnerLabel(overview.staffing)}</p>
        <p className="mt-1 text-xs text-on-surface-variant">{DSS_STAFFING_NOTE}</p>
      </header>

      <section aria-label="Revenue pipeline stages">
        <h2 className="text-base font-semibold">Pipeline</h2>
        <ol className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {overview.stages.map((s) => (
            <li
              key={s.stage}
              className="min-w-[7rem] shrink-0 rounded-xl border border-outline-variant/50 bg-surface-container text-on-surface p-3 text-center"
            >
              <div className="text-xl font-bold">{s.leads}</div>
              <div className="text-xs text-on-surface-variant">{s.label}</div>
            </li>
          ))}
        </ol>
        <p className="mt-1 text-xs text-on-surface-variant">
          Each lead sits at the furthest stage its recorded evidence supports. Attract is the
          pre-capture audience, so stored leads start at Capture.
        </p>
      </section>

      <section aria-label="Revenue scoreboard">
        <h2 className="text-base font-semibold">Revenue scoreboard</h2>
        <div className="mt-2 overflow-hidden rounded-xl border border-outline-variant/50 bg-surface-container text-on-surface">
          {overview.scoreboard.map((row) => (
            <div
              key={row.key}
              className="flex items-baseline justify-between gap-3 border-b border-outline-variant/30 px-4 py-3 last:border-b-0"
            >
              <div>
                <div className="text-sm font-medium">{row.label}</div>
                {row.denominator !== null && (
                  <div className="text-xs text-on-surface-variant">
                    {row.count} of {row.denominator} {row.denominatorLabel}
                  </div>
                )}
              </div>
              <div className="text-right">
                <span className="text-lg font-bold">{row.count}</span>{' '}
                <span className="text-sm text-on-surface-variant">{formatRate(row.rate)}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section aria-label="Leads needing close support">
        <h2 className="text-base font-semibold">Needs close-support or retaining</h2>
        {overview.focusLeads.length === 0 ? (
          <p className="mt-2 text-sm text-on-surface-variant">
            No leads here yet. When a prospect shows up, reaches a proposal, closes or reactivates,
            they will appear with a call brief.
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {overview.focusLeads.map((lead) => (
              <li key={lead.id}>
                <Link
                  href={`/close-retain?leadId=${lead.id}`}
                  className="flex items-center justify-between rounded-xl border border-outline-variant/50 bg-surface-container text-on-surface px-4 py-3 text-sm transition-colors duration-75 hover:bg-surface-container-high active:bg-surface-container-high"
                >
                  <span className="font-medium">{lead.name}</span>
                  <span className="text-xs text-on-surface-variant">
                    {lead.stage === 'CLOSE_SUPPORT' ? 'Close-support' : 'Retain / Reactivate'} ·{' '}
                    {lead.status}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {selected && (
        <section aria-label="Call brief" className="rounded-xl border border-outline-variant/50 bg-surface-container text-on-surface p-4">
          <h2 className="text-base font-semibold">Call brief — {selected.leadName}</h2>
          <p className="mt-1 text-xs text-on-surface-variant">{selected.brief.label}</p>
          <p className="mt-1 text-xs text-on-surface-variant">{selected.brief.whoCloses}</p>

          <h3 className="mt-4 text-sm font-semibold">Suggested open</h3>
          <p className="text-sm">{selected.brief.suggestedOpen}</p>

          {selected.brief.known.length > 0 && (
            <>
              <h3 className="mt-4 text-sm font-semibold">Known</h3>
              <ul className="list-disc pl-5 text-sm">
                {selected.brief.known.map((k) => <li key={k}>{k}</li>)}
              </ul>
            </>
          )}

          <h3 className="mt-4 text-sm font-semibold">Ask on the call</h3>
          {selected.brief.askOnCall.length === 0 ? (
            <p className="text-sm">Qualification is complete — confirm it still holds.</p>
          ) : (
            <ul className="list-disc pl-5 text-sm">
              {selected.brief.askOnCall.map((a) => <li key={a}>{a}</li>)}
            </ul>
          )}

          {selected.brief.prospectSaid.length > 0 && (
            <>
              <h3 className="mt-4 text-sm font-semibold">In their words</h3>
              <ul className="space-y-1 text-sm text-on-surface">
                {selected.brief.prospectSaid.map((m, i) => (
                  <li key={i} className="rounded-lg bg-surface-container-high/70 px-3 py-2">“{m}”</li>
                ))}
              </ul>
            </>
          )}

          {selected.brief.likelyObjections.length > 0 && (
            <>
              <h3 className="mt-4 text-sm font-semibold">Approved responses that may help</h3>
              <ul className="space-y-2 text-sm">
                {selected.brief.likelyObjections.map((o) => (
                  <li key={o.objection}>
                    <span className="font-medium">{o.objection}</span>
                    <br />{o.response}
                    <span className="block text-xs text-on-surface-variant">From {o.playbookTitle}</span>
                  </li>
                ))}
              </ul>
            </>
          )}

          <h3 className="mt-4 text-sm font-semibold">Follow-up cadence</h3>
          {selected.cadence.suppressed ? (
            <p className="text-sm text-on-surface-variant">{selected.cadence.reason}</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {selected.cadence.steps.map((step) => (
                <li key={step.dayOffset} className="rounded-lg bg-surface-container-high/70 px-3 py-2">
                  <span className="text-xs font-medium text-on-surface-variant">
                    Day {step.dayOffset} · {step.kind === 'PROPOSAL_NUDGE' ? 'Proposal nudge' : 'Follow-up'} ·
                    approval required before sending
                  </span>
                  <span className="block">{step.draft}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section aria-label="Approved objection library">
        <h2 className="text-base font-semibold">Objection library (your approved responses)</h2>
        {overview.objectionLibrary.length === 0 ? (
          <p className="mt-2 text-sm text-on-surface-variant">{EMPTY_LIBRARY_NOTE}</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {overview.objectionLibrary.map((o) => (
              <li key={`${o.playbookTitle}-${o.objection}`} className="rounded-xl border border-outline-variant/50 bg-surface-container text-on-surface px-4 py-3 text-sm">
                <span className="font-medium">{o.objection}</span>
                <span className="block">{o.response}</span>
                <span className="block text-xs text-on-surface-variant">From {o.playbookTitle}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
