'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Loader2,
  ShieldCheck,
} from 'lucide-react';

/**
 * Guardrails, client ownership & respond SLA (Slice C, 29 Dec 2026).
 *
 * One dominant next action: if automation is paused, resuming is the
 * action; otherwise the first ownership item needing action is
 * surfaced. Everything shown comes from /api/settings/guardrails —
 * real connection state, real SLA maths, real meter — never invented.
 */

interface OwnershipItem {
  key: string;
  label: string;
  status: 'CONNECTED' | 'ACTION_NEEDED' | 'NOT_VERIFIABLE';
  detail: string;
  actionHref?: string;
  actionLabel?: string;
}

interface GuardrailsData {
  settings: {
    automationPaused: boolean;
    instantAck: boolean;
    firstResponseSlaMinutes: number;
    leadRecoveryAgent: boolean;
  };
  ownership: OwnershipItem[];
  sla: {
    targetMinutes: number;
    totalLeads: number;
    responded: number;
    met: number;
    breachedResponded: number;
    breachedWaiting: number;
    withinSlaWaiting: number;
    breachRatePct: number | null;
    medianResponseMinutes: number | null;
    p90ResponseMinutes: number | null;
    windowDays: number;
    sampled: boolean;
    definition: string;
  };
  aiMeter: {
    planCode: string;
    used: number;
    cap: number;
    credits: number;
    periodKey: string;
    isOperational: boolean;
  } | null;
  auditEntries: {
    id: string;
    action: string;
    actorType: string;
    reason: string | null;
    createdAt: string;
  }[];
}

const SLA_OPTIONS = [5, 15, 30, 60, 120, 240, 1440];

function fmtMinutes(minutes: number | null): string {
  if (minutes === null) return '—';
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const hours = minutes / 60;
  return hours < 24 ? `${hours.toFixed(1)} hrs` : `${(hours / 24).toFixed(1)} days`;
}

export function GuardrailsCard() {
  const [data, setData] = useState<GuardrailsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/settings/guardrails');
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not load guardrails.');
      setData(body);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load guardrails.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function patch(payload: Record<string, unknown>, key: string) {
    setSaving(key);
    setError(null);
    try {
      const res = await fetch('/api/settings/guardrails', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not save that change.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save that change.');
    } finally {
      setSaving(null);
    }
  }

  if (!data && !error) {
    return (
      <div className="flex items-center gap-2 text-xs text-gray-400 py-4">
        <Loader2 size={14} className="animate-spin" /> Loading guardrails, ownership and respond SLA…
      </div>
    );
  }

  if (!data) {
    return (
      <p className="text-xs text-red-300 flex items-start gap-1.5 py-2">
        <AlertTriangle size={13} className="shrink-0 mt-px" />
        <span>
          {error} Workspace Owners, Admins and Managers can view guardrails.
        </span>
      </p>
    );
  }

  const { settings, ownership, sla, aiMeter, auditEntries } = data;
  const nextAction = ownership.find((item) => item.status === 'ACTION_NEEDED');
  const meterPct = aiMeter && aiMeter.cap > 0 ? Math.min(100, Math.round((aiMeter.used / aiMeter.cap) * 100)) : null;

  return (
    <div className="space-y-6">
      {error && (
        <p className="text-xs text-red-300 flex items-start gap-1.5">
          <AlertTriangle size={13} className="shrink-0 mt-px" /> <span>{error}</span>
        </p>
      )}

      {/* Kill switch — the dominant control */}
      <div
        className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-start justify-between gap-4 ${
          settings.automationPaused
            ? 'bg-amber-500/10 border-amber-500/30'
            : 'bg-[#0a0d12] border-white/5'
        }`}
      >
        <div className="space-y-1 max-w-xl">
          <p className="text-xs font-bold text-white flex items-center gap-1.5">
            <ShieldCheck size={14} className="text-[#45bfae]" />
            Automation kill switch — {settings.automationPaused ? 'PAUSED' : 'automation running'}
          </p>
          <p className="text-[11px] text-gray-400 leading-relaxed">
            Pausing stops every automated WhatsApp send, cancels pending Lead Recovery Agent
            approvals, and switches AI qualification to the rules-based fallback. Replies your
            team types by hand still send — pausing automation never stops you answering your
            own customers.
          </p>
        </div>
        <button
          type="button"
          disabled={saving !== null}
          onClick={() => patch({ automationPaused: !settings.automationPaused }, 'kill-switch')}
          className={`shrink-0 px-4 py-2 rounded-xl font-bold text-xs transition-colors disabled:opacity-60 ${
            settings.automationPaused
              ? 'bg-[#45bfae] text-[#0f1214] hover:bg-[#5cd4c3]'
              : 'bg-amber-500/20 text-amber-200 border border-amber-500/40 hover:bg-amber-500/30'
          }`}
        >
          {saving === 'kill-switch'
            ? 'Saving…'
            : settings.automationPaused
              ? 'Resume automation'
              : 'Pause all automation'}
        </button>
      </div>

      {/* Instant acknowledgement — the feasible first-touch promise */}
      <div className="p-4 rounded-2xl border border-white/5 bg-[#0a0d12] flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="space-y-1 max-w-xl">
          <p className="text-xs font-bold text-white">
            Instant acknowledgement — {settings.instantAck ? 'ON' : 'OFF'}
          </p>
          <p className="text-[11px] text-gray-400 leading-relaxed">
            A new WhatsApp enquiry instantly receives one pre-approved message confirming
            receipt and setting expectations — no prices, no promises. A named human then
            replies within 15 minutes in coverage; the acknowledgement never counts as that
            human reply. Turning this off means customers wait in silence until your team replies.
          </p>
        </div>
        <button
          type="button"
          disabled={saving !== null}
          onClick={() => patch({ instantAck: !settings.instantAck }, 'instant-ack')}
          className="shrink-0 px-4 py-2 rounded-xl font-bold text-xs transition-colors disabled:opacity-60 bg-white/5 text-white border border-white/10 hover:bg-white/10"
        >
          {saving === 'instant-ack'
            ? 'Saving…'
            : settings.instantAck
              ? 'Turn acknowledgement off'
              : 'Turn acknowledgement on'}
        </button>
      </div>

      {/* Ownership checklist */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-white">Client ownership checklist</h3>
        <p className="text-[11px] text-gray-400 leading-relaxed">
          You own the Page, Instagram, ad account, WhatsApp Business Account and data.
          CloseCraft holds only the revocable access you granted.
          {nextAction ? (
            <>
              {' '}
              <strong className="text-amber-300">Next action: {nextAction.label}.</strong>
            </>
          ) : (
            <> Everything verifiable is connected.</>
          )}
        </p>
        <ul className="space-y-2">
          {ownership.map((item) => (
            <li
              key={item.key}
              className="p-3.5 rounded-2xl bg-[#0a0d12] border border-white/5 flex items-start gap-3"
            >
              {item.status === 'CONNECTED' ? (
                <CheckCircle2 size={16} className="text-emerald-400 shrink-0 mt-0.5" />
              ) : item.status === 'ACTION_NEEDED' ? (
                <AlertTriangle size={16} className="text-amber-400 shrink-0 mt-0.5" />
              ) : (
                <HelpCircle size={16} className="text-gray-400 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-bold text-white">
                  {item.label}{' '}
                  <span className="font-mono text-[10px] uppercase tracking-wider text-gray-500">
                    {item.status.replace(/_/g, ' ')}
                  </span>
                </p>
                <p className="text-[11px] text-gray-400 leading-relaxed">{item.detail}</p>
                {item.actionHref && item.actionLabel && (
                  <Link
                    href={item.actionHref}
                    className="inline-block text-[11px] font-bold text-[#45bfae] hover:text-[#5cd4c3]"
                  >
                    {item.actionLabel} →
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>

      {/* Respond SLA */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-white">
            First-response SLA — last {sla.windowDays} days
          </h3>
          <label className="text-[11px] text-gray-400 flex items-center gap-2">
            Target
            <select
              value={settings.firstResponseSlaMinutes}
              disabled={saving !== null}
              onChange={(e) =>
                patch({ firstResponseSlaMinutes: Number(e.target.value) }, 'sla-target')
              }
              className="bg-[#13171a] border border-white/10 rounded-lg px-2 py-1 text-xs text-white disabled:opacity-60"
              aria-label="First-response SLA target"
            >
              {SLA_OPTIONS.map((minutes) => (
                <option key={minutes} value={minutes}>
                  {fmtMinutes(minutes)}
                </option>
              ))}
            </select>
          </label>
        </div>
        {sla.totalLeads === 0 ? (
          <p className="text-[11px] text-gray-400 leading-relaxed">
            No leads recorded in the last {sla.windowDays} days, so there is no SLA performance
            to report yet. The timer starts the moment a lead is recorded.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[
                { label: 'Leads counted', value: String(sla.totalLeads) },
                {
                  label: 'Breach rate',
                  value: sla.breachRatePct === null ? '—' : `${sla.breachRatePct}%`,
                },
                { label: 'Median first response', value: fmtMinutes(sla.medianResponseMinutes) },
                { label: 'Breaching now (waiting)', value: String(sla.breachedWaiting) },
              ].map((stat) => (
                <div key={stat.label} className="p-3 rounded-xl bg-[#0a0d12] border border-white/5">
                  <p className="text-[10px] uppercase tracking-wider text-gray-500 font-bold">
                    {stat.label}
                  </p>
                  <p className="text-base font-bold text-white font-mono mt-0.5">{stat.value}</p>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-gray-400 leading-relaxed">
              {sla.met} met · {sla.breachedResponded} responded late · {sla.withinSlaWaiting}{' '}
              waiting inside target · p90 first response {fmtMinutes(sla.p90ResponseMinutes)}.
              {sla.sampled ? ' Showing the most recent 500 leads.' : ''} {sla.definition}
            </p>
          </>
        )}
      </div>

      {/* AI meter / spend cap */}
      <div className="space-y-2">
        <h3 className="text-sm font-bold text-white">AI spend cap</h3>
        {aiMeter ? (
          <>
            <p className="text-[11px] text-gray-400 leading-relaxed">
              {aiMeter.used.toLocaleString()} of {aiMeter.cap.toLocaleString()} AI operations
              used in {aiMeter.periodKey} on {aiMeter.planCode}
              {aiMeter.credits > 0 ? ` (includes ${aiMeter.credits} prepaid credits)` : ''}. At
              the cap, AI qualification falls back to rules-based analysis and drafting stops —
              a hard stop, with no automatic overage charges.
              {!aiMeter.isOperational
                ? ' Your subscription/trial is not active, so AI operations are currently blocked.'
                : ''}
            </p>
            {meterPct !== null && (
              <div
                className="h-2 rounded-full bg-white/5 overflow-hidden"
                role="progressbar"
                aria-valuenow={meterPct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="AI operations used"
              >
                <div
                  className={`h-full rounded-full ${meterPct >= 100 ? 'bg-red-400' : meterPct >= 85 ? 'bg-amber-400' : 'bg-[#45bfae]'}`}
                  style={{ width: `${meterPct}%` }}
                />
              </div>
            )}
          </>
        ) : (
          <p className="text-[11px] text-gray-400">
            AI meter could not be read right now. The cap is still enforced server-side before
            every AI operation.
          </p>
        )}
      </div>

      {/* Recent sensitive actions */}
      <div className="space-y-2">
        <h3 className="text-sm font-bold text-white">Recent sensitive actions</h3>
        {auditEntries.length === 0 ? (
          <p className="text-[11px] text-gray-400">
            No sensitive actions recorded yet. Connection changes, kill-switch flips, exports
            and agent approvals will appear here with who did them and when.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {auditEntries.map((entry) => (
              <li
                key={entry.id}
                className="text-[11px] text-gray-400 flex flex-col sm:flex-row sm:items-baseline gap-0.5 sm:gap-2"
              >
                <span className="font-mono text-gray-500 shrink-0">
                  {new Date(entry.createdAt).toLocaleString()}
                </span>
                <span>
                  <strong className="text-gray-200">{entry.action.replace(/_/g, ' ')}</strong>
                  {entry.reason ? ` — ${entry.reason}` : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
