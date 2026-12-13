'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle, CheckCircle2, ChevronDown, Loader2, Megaphone,
  Pause, Play, RefreshCw, Settings, Wallet, X,
} from 'lucide-react';

/**
 * Ads Manager Phase 1 — see and steer.
 * Mobile-first: attention-sorted account cards, one dominant next
 * action, every tap target ≥48px. Leads/CPL are pipeline numbers
 * (leads that reached CloseCraft); Meta's count sits beside them so
 * the gap is honest. Pause/resume/budget all go through a confirm
 * sheet showing exactly what will happen; the server audit-logs it.
 */

type Range = 'today' | '7d' | '30d';

interface HealthFlag { code: string; severity: 'critical' | 'warning' | 'info'; label: string; nextStep: string }
interface Account {
  adAccountId: string; name: string; currency: string; accountStatus: number;
  accountStatusLabel: string; timezoneName: string | null; businessName: string | null;
  spendMinor: number; impressions: number; clicks: number;
  metaLeads: number; pipelineLeads: number; leadGap: number; cplMinor: number | null;
  healthFlags: HealthFlag[]; stale: boolean; error: string | null; syncedAt: string;
}
interface Budget {
  level: 'CAMPAIGN' | 'ADSET' | 'NONE';
  field: 'daily_budget' | 'lifetime_budget' | null;
  amountMinor: number | null; targetId: string | null; targetName: string | null; adSetCount: number;
}
interface Campaign {
  campaignId: string; name: string; objective: string | null; status: string;
  effectiveStatus: string | null; budget: Budget; spendMinor: number;
  impressions: number; clicks: number; metaLeads: number; pipelineLeads: number;
  leadGap: number; cplMinor: number | null;
}
interface Overview {
  connected: boolean; setupRequired: boolean; range: Range; accounts: Account[];
  totalsByCurrency: Array<{ currency: string; spendMinor: number; metaLeads: number; pipelineLeads: number; cplMinor: number | null }>;
  pipelineTotal: number; pipelineUnattributed: number; tokenExpiresAt: string | null;
  recentActions: Array<{
    id: string; action: string; status: string; campaignName: string | null;
    campaignId: string; errorMessage: string | null; createdAt: string | null;
  }>;
}

const ZERO_DECIMAL = new Set(['JPY', 'KRW', 'UGX', 'VND', 'CLP', 'ISK']);
function money(minor: number | null | undefined, currency: string): string {
  if (minor == null) return '—';
  const exp = ZERO_DECIMAL.has(currency) ? 0 : 2;
  try {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency', currency, maximumFractionDigits: exp,
    }).format(minor / 10 ** exp);
  } catch {
    return `${currency} ${(minor / 10 ** exp).toLocaleString('en-NG')}`;
  }
}
function majorOf(minor: number | null, currency: string): string {
  if (minor == null) return '';
  const exp = ZERO_DECIMAL.has(currency) ? 0 : 2;
  return String(minor / 10 ** exp);
}

type PendingAction =
  | { kind: 'PAUSE' | 'RESUME'; account: Account; campaign: Campaign }
  | { kind: 'BUDGET_EDIT'; account: Account; campaign: Campaign };

const RANGES: Array<{ value: Range; label: string }> = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
];

export default function AdsManagerDashboard() {
  const [range, setRange] = useState<Range>('7d');
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openAccount, setOpenAccount] = useState<string | null>(null);
  const [campaigns, setCampaigns] = useState<Record<string, Campaign[]>>({});
  const [campaignsLoading, setCampaignsLoading] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [budgetInput, setBudgetInput] = useState('');
  const [acting, setActing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async (r: Range) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/ads/overview?range=${r}`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Ads overview could not be loaded.');
      setOverview(data);
    } catch (err: any) {
      setError(err?.message || 'Ads overview could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(range); }, [range, load]);

  const loadCampaigns = useCallback(async (account: Account) => {
    setCampaignsLoading(account.adAccountId);
    try {
      const res = await fetch(
        `/api/ads/campaigns?adAccountId=${encodeURIComponent(account.adAccountId)}&range=${range}`,
        { cache: 'no-store' },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Campaigns could not be loaded.');
      setCampaigns((prev) => ({ ...prev, [account.adAccountId]: data.campaigns || [] }));
    } catch (err: any) {
      setNotice(err?.message || 'Campaigns could not be loaded.');
    } finally {
      setCampaignsLoading(null);
    }
  }, [range]);

  const toggleAccount = (account: Account) => {
    if (openAccount === account.adAccountId) {
      setOpenAccount(null);
      return;
    }
    setOpenAccount(account.adAccountId);
    if (!campaigns[account.adAccountId]) loadCampaigns(account);
  };

  const openConfirm = (action: PendingAction) => {
    setPending(action);
    setNotice(null);
    if (action.kind === 'BUDGET_EDIT') {
      setBudgetInput(majorOf(action.campaign.budget.amountMinor, action.account.currency));
    }
  };

  const confirmAction = async () => {
    if (!pending) return;
    setActing(true);
    setNotice(null);
    try {
      const res = await fetch('/api/ads/actions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: pending.kind,
          adAccountId: pending.account.adAccountId,
          campaignId: pending.campaign.campaignId,
          budgetMajor: pending.kind === 'BUDGET_EDIT' ? Number(budgetInput) : undefined,
          confirm: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'The action could not be completed. Nothing was changed.');
      setNotice(
        data.auditLogged === false
          ? `${data.message} Note: the audit log table is not set up yet, so this pause was not recorded.`
          : data.message,
      );
      setPending(null);
      await Promise.all([load(range), loadCampaigns(pending.account)]);
    } catch (err: any) {
      // Failed Meta call: UI state stays as it was, reason in plain words.
      setNotice(err?.message || 'The action could not be completed. Nothing was changed.');
      setPending(null);
    } finally {
      setActing(false);
    }
  };

  const budgetMajorNew = Number(budgetInput);
  const budgetValid = Number.isFinite(budgetMajorNew) && budgetMajorNew > 0;

  return (
    <div className="flex flex-col gap-5 w-full max-w-5xl mx-auto pb-20">
      <header className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-heading font-extrabold tracking-tight text-on-surface flex items-center gap-2">
              <Megaphone className="w-7 h-7 text-primary" aria-hidden />
              Ads
            </h1>
            <p className="text-sm text-on-surface-variant mt-1">
              Every connected Meta ad account: spend, leads in your pipeline, and cost per lead.
              Pause, resume and budgets — confirmed and audit-logged.
            </p>
          </div>
          <button
            type="button"
            onClick={() => load(range)}
            className="min-h-[48px] min-w-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-outline-variant/40 px-3 text-sm font-semibold text-on-surface hover:bg-surface-container-high"
            aria-label="Refresh ads data"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>

        <div className="flex gap-2" role="tablist" aria-label="Date range">
          {RANGES.map((r) => (
            <button
              key={r.value}
              type="button"
              role="tab"
              aria-selected={range === r.value}
              onClick={() => { setRange(r.value); setCampaigns({}); setOpenAccount(null); }}
              className={`min-h-[48px] flex-1 sm:flex-none px-5 rounded-xl text-sm font-bold border ${
                range === r.value
                  ? 'bg-primary text-on-primary border-primary'
                  : 'border-outline-variant/40 text-on-surface-variant hover:bg-surface-container-high'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </header>

      {notice && (
        <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-low p-4 text-sm text-on-surface flex gap-2" role="status">
          <CheckCircle2 className="w-5 h-5 shrink-0 text-primary" aria-hidden />
          <span>{notice}</span>
        </div>
      )}

      {overview?.setupRequired && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-on-surface">
          <p className="font-bold flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-500" aria-hidden /> One setup step left
          </p>
          <p className="mt-1 text-on-surface-variant">
            The Ads Manager audit/cache tables are not created yet. Reading ads works; pausing works;
            resume and budget changes stay locked until the SQL in{' '}
            <code className="text-xs">prisma/migrations/20261213_ads_manager_phase1</code> is run in Supabase —
            spend actions are never sent without an audit record.
          </p>
        </div>
      )}

      {loading && !overview && (
        <div className="flex items-center gap-3 text-on-surface-variant text-sm py-16 justify-center">
          <Loader2 className="w-5 h-5 animate-spin" aria-hidden /> Loading your ad accounts from Meta…
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-on-surface" role="alert">
          <p className="font-bold">Could not load ads</p>
          <p className="mt-1 text-on-surface-variant">{error}</p>
          <button type="button" onClick={() => load(range)}
            className="mt-3 min-h-[48px] px-5 rounded-xl bg-primary text-on-primary font-bold text-sm">
            Try again
          </button>
        </div>
      )}

      {overview && !overview.connected && (
        <section className="rounded-3xl border border-outline-variant/40 bg-surface-container-lowest p-6 text-center">
          <Megaphone className="w-10 h-10 mx-auto text-primary" aria-hidden />
          <h2 className="text-lg font-extrabold text-on-surface mt-3">Connect Meta to see your ads here</h2>
          <p className="text-sm text-on-surface-variant mt-2 max-w-md mx-auto">
            Connect the Meta account that owns your ad accounts and Pages. Spend, leads and cost per
            lead will appear here, next to the pipeline those leads land in.
          </p>
          <Link href="/settings#meta-ads"
            className="mt-5 min-h-[48px] inline-flex items-center gap-2 px-6 rounded-xl bg-primary text-on-primary font-bold text-sm">
            <Settings className="w-4 h-4" aria-hidden /> Connect Meta in Settings
          </Link>
        </section>
      )}

      {overview && overview.connected && overview.accounts.length === 0 && (
        <section className="rounded-3xl border border-outline-variant/40 bg-surface-container-lowest p-6 text-center">
          <h2 className="text-lg font-extrabold text-on-surface">No ad accounts connected yet</h2>
          <p className="text-sm text-on-surface-variant mt-2 max-w-md mx-auto">
            Meta is connected, but no ad accounts were shared with CloseCraft. Reconnect in Settings
            and make sure the ad account is selected, or check the connected Meta user has access to it.
          </p>
          <Link href="/settings#meta-ads"
            className="mt-5 min-h-[48px] inline-flex items-center gap-2 px-6 rounded-xl bg-primary text-on-primary font-bold text-sm">
            <Settings className="w-4 h-4" aria-hidden /> Review Meta connection
          </Link>
        </section>
      )}

      {overview && overview.accounts.length > 0 && (
        <>
          <section aria-label="Totals" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {overview.totalsByCurrency.map((t) => (
              <div key={t.currency} className="rounded-3xl border border-outline-variant/40 bg-surface-container-lowest p-5">
                <p className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                  {range === 'today' ? 'Today' : range === '7d' ? 'Last 7 days' : 'Last 30 days'} · {t.currency}
                </p>
                <p className="text-3xl font-extrabold text-on-surface mt-1">{money(t.spendMinor, t.currency)}</p>
                <p className="text-sm text-on-surface-variant mt-1">
                  Meta: {t.metaLeads} lead{t.metaLeads === 1 ? '' : 's'} · in pipeline: {t.pipelineLeads}
                  {t.cplMinor != null && <> · {money(t.cplMinor, t.currency)} per pipeline lead</>}
                </p>
              </div>
            ))}
          </section>

          {overview.pipelineUnattributed > 0 && (
            <p className="text-xs text-on-surface-variant">
              {overview.pipelineUnattributed} Meta lead{overview.pipelineUnattributed === 1 ? '' : 's'} in your
              pipeline {overview.pipelineUnattributed === 1 ? 'has' : 'have'} no campaign attribution, so{' '}
              {overview.pipelineUnattributed === 1 ? 'it is' : 'they are'} not counted under any account above.
            </p>
          )}

          <section aria-label="Ad accounts" className="flex flex-col gap-3">
            {overview.accounts.map((account) => {
              const isOpen = openAccount === account.adAccountId;
              const rows = campaigns[account.adAccountId];
              return (
                <article key={account.adAccountId}
                  className="rounded-3xl border border-outline-variant/40 bg-surface-container-lowest overflow-hidden">
                  <button
                    type="button"
                    onClick={() => toggleAccount(account)}
                    aria-expanded={isOpen}
                    className="w-full min-h-[48px] text-left p-5 flex flex-col gap-3"
                  >
                    <span className="flex items-start justify-between gap-3 w-full">
                      <span>
                        <span className="block font-extrabold text-on-surface">{account.name}</span>
                        <span className="block text-xs text-on-surface-variant mt-0.5">
                          {account.businessName ? `${account.businessName} · ` : ''}
                          {account.accountStatusLabel} · {account.currency}
                          {account.timezoneName ? ` · ${account.timezoneName}` : ''}
                          {account.stale ? ' · showing last synced data (Meta unreachable)' : ''}
                        </span>
                      </span>
                      <ChevronDown className={`w-5 h-5 shrink-0 text-on-surface-variant transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden />
                    </span>
                    <span className="grid grid-cols-3 gap-3 w-full">
                      <span>
                        <span className="block text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">Spend</span>
                        <span className="block text-lg font-extrabold text-on-surface">{money(account.spendMinor, account.currency)}</span>
                      </span>
                      <span>
                        <span className="block text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">Leads</span>
                        <span className="block text-lg font-extrabold text-on-surface">
                          {account.pipelineLeads}
                          <span className="text-xs font-semibold text-on-surface-variant"> in pipeline</span>
                        </span>
                        <span className="block text-xs text-on-surface-variant">Meta: {account.metaLeads}</span>
                      </span>
                      <span>
                        <span className="block text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">Cost / lead</span>
                        <span className="block text-lg font-extrabold text-on-surface">
                          {account.cplMinor != null ? money(account.cplMinor, account.currency) : '—'}
                        </span>
                        <span className="block text-xs text-on-surface-variant">per pipeline lead</span>
                      </span>
                    </span>
                  </button>

                  {account.healthFlags.length > 0 && (
                    <div className="px-5 pb-4 flex flex-col gap-2">
                      {account.healthFlags.map((flag) => (
                        <div key={flag.code}
                          className={`rounded-2xl border p-3 text-sm ${
                            flag.severity === 'critical'
                              ? 'border-red-500/40 bg-red-500/10'
                              : 'border-amber-500/40 bg-amber-500/10'
                          }`}>
                          <p className="font-bold text-on-surface flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden /> {flag.label}
                          </p>
                          <p className="text-on-surface-variant mt-1">{flag.nextStep}</p>
                        </div>
                      ))}
                    </div>
                  )}
                  {account.error && (
                    <p className="px-5 pb-4 text-sm text-on-surface-variant">{account.error}</p>
                  )}

                  {isOpen && (
                    <div className="border-t border-outline-variant/30 px-5 py-4 flex flex-col gap-3">
                      {campaignsLoading === account.adAccountId && (
                        <p className="flex items-center gap-2 text-sm text-on-surface-variant py-4">
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> Loading campaigns…
                        </p>
                      )}
                      {rows && rows.length === 0 && (
                        <p className="text-sm text-on-surface-variant py-2">
                          No campaigns in this account yet. Create one in Meta Ads Manager — it will appear here.
                        </p>
                      )}
                      {rows?.map((campaign) => (
                        <div key={campaign.campaignId}
                          className="rounded-2xl border border-outline-variant/30 bg-surface-container-low p-4 flex flex-col gap-3">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="font-bold text-on-surface">{campaign.name}</p>
                              <p className="text-xs text-on-surface-variant mt-0.5">
                                {campaign.effectiveStatus || campaign.status}
                                {campaign.objective ? ` · ${campaign.objective.replace(/_/g, ' ')}` : ''}
                              </p>
                            </div>
                            <span className={`text-[11px] font-extrabold uppercase tracking-wider px-2 py-1 rounded-full ${
                              campaign.status === 'ACTIVE'
                                ? 'bg-emerald-500/15 text-emerald-600 border border-emerald-500/30'
                                : 'bg-surface-container-high text-on-surface-variant border border-outline-variant/40'
                            }`}>
                              {campaign.status}
                            </span>
                          </div>
                          <div className="grid grid-cols-3 gap-3 text-sm">
                            <span>
                              <span className="block text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">Spend</span>
                              <span className="font-extrabold text-on-surface">{money(campaign.spendMinor, account.currency)}</span>
                            </span>
                            <span>
                              <span className="block text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">Leads</span>
                              <span className="font-extrabold text-on-surface">{campaign.pipelineLeads} in pipeline</span>
                              <span className="block text-xs text-on-surface-variant">Meta: {campaign.metaLeads}</span>
                            </span>
                            <span>
                              <span className="block text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">Budget</span>
                              <span className="font-extrabold text-on-surface">
                                {campaign.budget.amountMinor != null
                                  ? `${money(campaign.budget.amountMinor, account.currency)}${campaign.budget.field === 'daily_budget' ? '/day' : ' lifetime'}`
                                  : '—'}
                              </span>
                              <span className="block text-xs text-on-surface-variant">
                                {campaign.budget.level === 'CAMPAIGN' ? 'campaign budget'
                                  : campaign.budget.level === 'ADSET' ? `ad set budget${campaign.budget.targetName ? ` · ${campaign.budget.targetName}` : ''}`
                                  : 'no budget found'}
                              </span>
                            </span>
                          </div>
                          {campaign.spendMinor > 0 && campaign.pipelineLeads === 0 && (
                            <p className="text-xs font-semibold text-amber-600">
                              Spending with no leads in your pipeline in this period.
                            </p>
                          )}
                          <div className="flex flex-col sm:flex-row gap-2">
                            {campaign.status === 'ACTIVE' ? (
                              <button type="button"
                                onClick={() => openConfirm({ kind: 'PAUSE', account, campaign })}
                                className="min-h-[48px] flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-outline-variant/50 font-bold text-sm text-on-surface hover:bg-surface-container-high">
                                <Pause className="w-4 h-4" aria-hidden /> Pause
                              </button>
                            ) : (
                              <button type="button"
                                onClick={() => openConfirm({ kind: 'RESUME', account, campaign })}
                                className="min-h-[48px] flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-primary text-on-primary font-bold text-sm">
                                <Play className="w-4 h-4" aria-hidden /> Resume
                              </button>
                            )}
                            <button type="button"
                              disabled={!campaign.budget.targetId}
                              onClick={() => openConfirm({ kind: 'BUDGET_EDIT', account, campaign })}
                              className="min-h-[48px] flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-outline-variant/50 font-bold text-sm text-on-surface hover:bg-surface-container-high disabled:opacity-50">
                              <Wallet className="w-4 h-4" aria-hidden />
                              {campaign.budget.targetId ? 'Edit budget' : 'Budget in Meta only'}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              );
            })}
          </section>

          {overview.recentActions.length > 0 && (
            <section aria-label="Recent ads actions" className="rounded-3xl border border-outline-variant/40 bg-surface-container-lowest p-5">
              <h2 className="font-extrabold text-on-surface">Recent actions</h2>
              <ul className="mt-3 flex flex-col divide-y divide-outline-variant/20">
                {overview.recentActions.map((a) => (
                  <li key={a.id} className="py-3 text-sm flex items-start justify-between gap-3">
                    <span>
                      <span className="font-bold text-on-surface">
                        {a.action === 'PAUSE' ? 'Paused' : a.action === 'RESUME' ? 'Resumed' : 'Budget edited'}
                      </span>{' '}
                      <span className="text-on-surface-variant">{a.campaignName || a.campaignId}</span>
                      {a.errorMessage && <span className="block text-xs text-red-500 mt-0.5">{a.errorMessage}</span>}
                    </span>
                    <span className="text-xs text-on-surface-variant shrink-0">
                      {a.status}{a.createdAt ? ` · ${new Date(a.createdAt).toLocaleString('en-NG')}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {pending && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
          role="dialog" aria-modal="true" aria-label="Confirm ads action">
          <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-surface-container-lowest p-6 flex flex-col gap-4 max-h-[92dvh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-extrabold text-on-surface">
                {pending.kind === 'PAUSE' ? 'Pause this campaign?'
                  : pending.kind === 'RESUME' ? 'Resume this campaign?'
                  : 'Change this budget?'}
              </h2>
              <button type="button" onClick={() => setPending(null)} aria-label="Cancel"
                className="min-h-[48px] min-w-[48px] inline-flex items-center justify-center rounded-xl hover:bg-surface-container-high">
                <X className="w-5 h-5" aria-hidden />
              </button>
            </div>
            <div className="text-sm text-on-surface-variant flex flex-col gap-2">
              <p><span className="font-bold text-on-surface">{pending.campaign.name}</span> · {pending.account.name}</p>
              {pending.kind === 'PAUSE' && (
                <p>Spend stops as soon as Meta confirms. Leads already in your pipeline are untouched. You can resume any time.</p>
              )}
              {pending.kind === 'RESUME' && (
                <p>
                  Spend restarts at{' '}
                  <span className="font-bold text-on-surface">
                    {pending.campaign.budget.amountMinor != null
                      ? `${money(pending.campaign.budget.amountMinor, pending.account.currency)}${pending.campaign.budget.field === 'daily_budget' ? ' per day' : ' lifetime'}`
                      : 'its current budget'}
                  </span>. This action is recorded in the audit log with your name.
                </p>
              )}
              {pending.kind === 'BUDGET_EDIT' && (
                <>
                  <p>
                    Current {pending.campaign.budget.field === 'daily_budget' ? 'daily' : 'lifetime'} budget
                    ({pending.campaign.budget.level === 'CAMPAIGN' ? 'campaign level' : `ad set: ${pending.campaign.budget.targetName || ''}`}):{' '}
                    <span className="font-bold text-on-surface">
                      {money(pending.campaign.budget.amountMinor, pending.account.currency)}
                    </span>
                  </p>
                  <label className="flex flex-col gap-1">
                    <span className="font-bold text-on-surface">
                      New budget ({pending.account.currency}{pending.campaign.budget.field === 'daily_budget' ? ' per day' : ' lifetime'})
                    </span>
                    <input
                      type="number" inputMode="decimal" min="0" step="any"
                      value={budgetInput}
                      onChange={(e) => setBudgetInput(e.target.value)}
                      className="min-h-[48px] rounded-xl border border-outline-variant/50 bg-surface-container-low px-4 text-base text-on-surface"
                      aria-label="New budget amount"
                    />
                  </label>
                  {budgetValid && pending.campaign.budget.field === 'daily_budget' && (
                    <p>
                      {money(pending.campaign.budget.amountMinor, pending.account.currency)} →{' '}
                      <span className="font-bold text-on-surface">
                        {new Intl.NumberFormat('en-NG', { style: 'currency', currency: pending.account.currency }).format(budgetMajorNew)}
                      </span>{' '}
                      per day. Estimated monthly impact:{' '}
                      {new Intl.NumberFormat('en-NG', { style: 'currency', currency: pending.account.currency, maximumFractionDigits: 0 })
                        .format(budgetMajorNew * 30.44)}{' '}
                      (estimate — actual spend depends on delivery).
                    </p>
                  )}
                  {!budgetValid && <p className="text-red-500 font-semibold">Enter a budget greater than zero.</p>}
                </>
              )}
            </div>
            <div className="flex flex-col gap-2">
              <button type="button" disabled={acting || (pending.kind === 'BUDGET_EDIT' && !budgetValid)}
                onClick={confirmAction}
                className="min-h-[48px] w-full rounded-xl bg-primary text-on-primary font-bold text-sm disabled:opacity-50 inline-flex items-center justify-center gap-2">
                {acting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}
                {pending.kind === 'PAUSE' ? 'Yes, pause it'
                  : pending.kind === 'RESUME' ? 'Yes, resume and start spending'
                  : 'Yes, change the budget'}
              </button>
              <button type="button" disabled={acting} onClick={() => setPending(null)}
                className="min-h-[48px] w-full rounded-xl border border-outline-variant/50 font-bold text-sm text-on-surface">
                Cancel — change nothing
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
