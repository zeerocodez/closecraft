'use client';

import React, { useState, useTransition } from 'react';
import {
  upsertWorkerRateCardAction,
  approveWorkerPayableAction,
  recordWorkerPayoutAction,
} from '@/app/(saas)/operator/workforceActions';

/**
 * W-2: the Worker Pay surface — the per-service rate card (what a
 * worker earns for one approved unit of each service) and the payable
 * ledger it feeds. Approving a task/milestone generates a payable at
 * the snapshotted rate; here an operator approves it and records the
 * payout reference once the money has actually moved.
 */

const TASK_CATEGORY_KEYS: Array<{ key: string; label: string }> = [
  { key: 'LEAD_GENERATION', label: 'Lead Generation (per task)' },
  { key: 'LEAD_MANAGEMENT', label: 'Lead Management (per task)' },
  { key: 'APPOINTMENT_SETTING', label: 'Appointment Setting (per task)' },
  { key: 'SALES_CLOSING', label: 'Sales Closing (per task)' },
  { key: 'SALES_ENABLEMENT', label: 'Sales Enablement (per task)' },
  { key: 'GENERAL', label: 'General (per task)' },
];

const GROWTH_SERVICE_KEYS: Array<{ key: string; label: string }> = [
  { key: 'AI_FLYER_DESIGN', label: 'AI Flyer Design (per project milestone)' },
  { key: 'AI_VIDEO_CREATION', label: 'AI Video / UGC (per project milestone)' },
  { key: 'LANDING_PAGE_DESIGN', label: 'Landing Page Design (per project milestone)' },
  { key: 'VSL_DESIGN', label: 'VSL Design (per project milestone)' },
  { key: 'ADS_MANAGEMENT', label: 'Ads Management (per project milestone)' },
];

function formatNgn(amount: number): string {
  return `₦${amount.toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;
}

const STATUS_STYLES: Record<string, string> = {
  EARNED: 'bg-amber-500/15 text-amber-300',
  OPERATOR_APPROVED: 'bg-sky-500/15 text-sky-300',
  PAID_OUT: 'bg-emerald-500/15 text-emerald-300',
  DISPUTED: 'bg-rose-500/15 text-rose-300',
};

export default function WorkerPaySection({
  rateCards = [],
  payables = [],
}: {
  rateCards?: any[];
  payables?: any[];
}) {
  const [isPending, startTransition] = useTransition();
  const [rateInputs, setRateInputs] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const card of rateCards) {
      initial[`${card.scope}:${card.key}`] = String(card.rate);
    }
    return initial;
  });
  const [payoutRefs, setPayoutRefs] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const saveRate = (scope: 'TASK_CATEGORY' | 'GROWTH_SERVICE', key: string) => {
    const raw = rateInputs[`${scope}:${key}`];
    const rate = Number(raw);
    if (raw === undefined || raw.trim() === '' || Number.isNaN(rate) || rate < 0) {
      setError('Enter a valid non-negative rate.');
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        await upsertWorkerRateCardAction({ scope, key, rate });
      } catch (err: any) {
        setError(err?.message || 'Failed to save rate.');
      }
    });
  };

  const approve = (payableId: string) => {
    setError(null);
    startTransition(async () => {
      try {
        await approveWorkerPayableAction(payableId);
      } catch (err: any) {
        setError(err?.message || 'Failed to approve payable.');
      }
    });
  };

  const recordPayout = (payableId: string) => {
    const reference = (payoutRefs[payableId] || '').trim();
    if (!reference) {
      setError('Enter the payout reference (transfer receipt / transaction id) first.');
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        await recordWorkerPayoutAction({ payableId, payoutReference: reference });
      } catch (err: any) {
        setError(err?.message || 'Failed to record payout.');
      }
    });
  };

  const renderRateGroup = (
    title: string,
    scope: 'TASK_CATEGORY' | 'GROWTH_SERVICE',
    keys: Array<{ key: string; label: string }>
  ) => (
    <div className="p-4 rounded-xl bg-[#0f1214] border border-white/10">
      <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-3">{title}</h4>
      <div className="space-y-2">
        {keys.map(({ key, label }) => {
          const inputKey = `${scope}:${key}`;
          const current = rateCards.find((c: any) => c.scope === scope && c.key === key);
          return (
            <div key={inputKey} className="flex items-center gap-2 flex-wrap">
              <span className="text-xs text-slate-300 flex-1 min-w-[220px]">{label}</span>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 text-xs">₦</span>
                <input
                  type="number"
                  min="0"
                  step="any"
                  aria-label={`Worker rate for ${label}`}
                  value={rateInputs[inputKey] ?? ''}
                  placeholder="Not set"
                  onChange={(e) => setRateInputs((prev) => ({ ...prev, [inputKey]: e.target.value }))}
                  className="w-32 bg-white/5 px-2.5 py-1.5 rounded-lg text-xs border border-white/10 text-white"
                />
              </div>
              <button
                onClick={() => saveRate(scope, key)}
                disabled={isPending}
                className="px-3 py-1.5 rounded-lg bg-[#248277] text-white text-xs font-bold hover:opacity-90 disabled:opacity-50"
              >
                {current ? 'Update' : 'Set rate'}
              </button>
              {current && <span className="text-[10px] text-slate-500">applies to new work only</span>}
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-400 leading-relaxed max-w-3xl">
        Set what a worker earns per approved unit of work. The rate is copied onto each task or milestone when it is
        created, so changing the card never changes pay for work already in flight. When a deliverable is approved,
        a payable appears below at the copied rate — approve it, pay the worker, then record the payout reference.
      </p>

      {error && (
        <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">{error}</div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {renderRateGroup('Package delivery tasks', 'TASK_CATEGORY', TASK_CATEGORY_KEYS)}
        {renderRateGroup('Concierge project milestones', 'GROWTH_SERVICE', GROWTH_SERVICE_KEYS)}
      </div>

      <div className="p-4 rounded-xl bg-[#0f1214] border border-white/10">
        <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-3">
          Worker payables ({payables.length})
        </h4>
        {payables.length === 0 ? (
          <p className="text-xs text-slate-400">
            No payables yet. They are generated automatically when a rated, assigned task or milestone is approved.
          </p>
        ) : (
          <div className="divide-y divide-white/5">
            {payables.map((p: any) => {
              const workerName = p.staffProfile?.user?.name || p.professional?.fullName || 'Worker';
              const sourceLabel = p.sourceType === 'PROJECT_MILESTONE' ? 'Milestone' : 'Delivery task';
              return (
                <div key={p.id} className="py-3 flex flex-col sm:flex-row sm:items-center gap-2 text-xs">
                  <div className="flex-1 space-y-0.5">
                    <p className="text-white font-semibold">
                      {workerName} <span className="text-slate-500 font-normal">· {sourceLabel}</span>
                    </p>
                    <p className="text-slate-400">{p.sourceTitle}</p>
                    <p className="text-[10px] text-slate-500">
                      Earned {new Date(p.createdAt).toLocaleDateString()}
                      {p.payoutReference ? ` · Ref: ${p.payoutReference}` : ''}
                    </p>
                  </div>
                  <span className="font-mono font-bold text-white">{formatNgn(p.amount)}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${STATUS_STYLES[p.status] || 'bg-white/10 text-slate-300'}`}>
                    {p.status}
                  </span>
                  {p.status === 'EARNED' && (
                    <button
                      onClick={() => approve(p.id)}
                      disabled={isPending}
                      className="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-bold hover:opacity-90 disabled:opacity-50"
                    >
                      Approve
                    </button>
                  )}
                  {p.status === 'OPERATOR_APPROVED' && (
                    <span className="flex items-center gap-1.5">
                      <input
                        type="text"
                        aria-label={`Payout reference for ${p.sourceTitle}`}
                        placeholder="Transfer reference"
                        value={payoutRefs[p.id] || ''}
                        onChange={(e) => setPayoutRefs((prev) => ({ ...prev, [p.id]: e.target.value }))}
                        className="w-40 bg-white/5 px-2.5 py-1.5 rounded-lg border border-white/10 text-white"
                      />
                      <button
                        onClick={() => recordPayout(p.id)}
                        disabled={isPending}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold hover:opacity-90 disabled:opacity-50"
                      >
                        Record payout
                      </button>
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
