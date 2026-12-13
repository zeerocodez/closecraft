/**
 * Ads Manager Phase 1 — see and steer.
 *
 * One screen: every connected Meta ad account in the workspace,
 * attention-sorted, with spend / leads / cost-per-lead. Leads and CPL
 * are computed from CloseCraft's own pipeline records (Lead rows with
 * Meta campaign attribution) — "leads that reached your pipeline" is
 * the number CloseCraft can stand behind — cross-checked against
 * Meta's reported leads, with the gap shown honestly
 * ("Meta: 14 · in pipeline: 11").
 *
 * Two writes, both confirm-gated and audit-logged: pause/resume a
 * campaign, and edit its budget where the budget actually lives
 * (campaign CBO or ad set). Spend-increasing writes (resume, budget
 * edit) fail closed when the AdsActionLog table is missing: no audit
 * row, no spend action. Pausing (stopping spend) still works and
 * reports auditLogged=false. Reads failure-isolate the same way —
 * live Meta data, setup notice, honestly labelled stale cache.
 *
 * Tenant isolation: the organization id always comes from the
 * session (route layer); every query here is organization-scoped, the
 * ad account must belong to the workspace, and a campaign write
 * re-reads the campaign from Meta and verifies its account matches
 * before anything is sent.
 */
import type { MetaAdsClient, RawCampaign } from '@/lib/integrations/meta/adsClient';
import { MetaAdsError } from '@/lib/integrations/meta/adsClient';

// ---------------------------------------------------------------------------
// Ranges, money, parsing (pure)
// ---------------------------------------------------------------------------

export const ADS_RANGES = ['today', '7d', '30d'] as const;
export type AdsRange = (typeof ADS_RANGES)[number];

export function parseAdsRange(raw: unknown): AdsRange {
  return (ADS_RANGES as readonly string[]).includes(String(raw)) ? (String(raw) as AdsRange) : '7d';
}

export function rangeMetaPreset(range: AdsRange): string {
  return range === 'today' ? 'today' : range === '30d' ? 'last_30d' : 'last_7d';
}

/** Start of the pipeline-lead window for a range (UTC, inclusive). */
export function rangeWindowStart(range: AdsRange, now = new Date()): Date {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (range === '7d') start.setUTCDate(start.getUTCDate() - 6);
  if (range === '30d') start.setUTCDate(start.getUTCDate() - 29);
  return start;
}

const ZERO_DECIMAL_CURRENCIES = new Set([
  'BIF', 'CLP', 'DJF', 'GNF', 'ISK', 'JPY', 'KMF', 'KRW', 'PYG', 'RWF',
  'UGX', 'VND', 'VUV', 'XAF', 'XOF', 'XPF',
]);

export function currencyExponent(currency: string): number {
  return ZERO_DECIMAL_CURRENCIES.has(String(currency || '').toUpperCase()) ? 0 : 2;
}

/** Major units (Meta insights spend string) -> integer minor units. */
export function majorToMinor(amountMajor: number, currency: string): number {
  return Math.round(amountMajor * 10 ** currencyExponent(currency));
}

export function minorToMajor(amountMinor: number, currency: string): number {
  return amountMinor / 10 ** currencyExponent(currency);
}

export function formatMoneyMinor(amountMinor: number | null | undefined, currency: string): string {
  if (amountMinor == null || !Number.isFinite(amountMinor)) return '—';
  const major = minorToMajor(amountMinor, currency);
  try {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: String(currency || 'USD').toUpperCase(),
      maximumFractionDigits: currencyExponent(currency),
    }).format(major);
  } catch {
    return `${currency} ${major.toLocaleString('en-NG')}`;
  }
}

/**
 * Meta lead count from an insights actions array. Prefer the grouped
 * onsite lead action; never sum overlapping action types (that double
 * counts the same lead).
 */
export function metaLeadsFromActions(
  actions: Array<{ action_type: string; value: string }> | undefined | null,
): number {
  if (!Array.isArray(actions)) return 0;
  const byType = new Map<string, number>();
  for (const a of actions) {
    const v = Number(a?.value);
    if (a?.action_type && Number.isFinite(v)) byType.set(a.action_type, v);
  }
  for (const type of [
    'onsite_conversion.lead_grouped',
    'lead',
    'offsite_conversion.fb_pixel_lead',
    'onsite_conversion.messaging_conversation_started_7d',
  ]) {
    // Messaging conversations are not leads; only reached if nothing
    // lead-shaped exists, and then they are still not counted.
    if (type.includes('messaging')) break;
    if (byType.has(type)) return Math.round(byType.get(type)!);
  }
  return 0;
}

export interface ParsedInsights {
  spendMinor: number;
  impressions: number;
  clicks: number;
  metaLeads: number;
}

export function parseInsightsRow(row: any, currency: string): ParsedInsights {
  const spendMajor = Number(row?.spend);
  return {
    spendMinor: Number.isFinite(spendMajor) ? majorToMinor(spendMajor, currency) : 0,
    impressions: Math.round(Number(row?.impressions) || 0),
    clicks: Math.round(Number(row?.clicks) || 0),
    metaLeads: metaLeadsFromActions(row?.actions),
  };
}

/** Cost per pipeline lead in minor units; null when no pipeline leads. */
export function costPerLeadMinor(spendMinor: number, pipelineLeads: number): number | null {
  if (!pipelineLeads || pipelineLeads <= 0) return null;
  return Math.round(spendMinor / pipelineLeads);
}

// ---------------------------------------------------------------------------
// Health flags + attention sorting (pure)
// ---------------------------------------------------------------------------

export interface HealthFlag {
  code: string;
  severity: 'critical' | 'warning' | 'info';
  label: string;
  nextStep: string;
}

export const ACCOUNT_STATUS_LABELS: Record<number, string> = {
  1: 'Active',
  2: 'Disabled',
  3: 'Unsettled — payment due',
  7: 'Pending risk review',
  8: 'Pending settlement',
  9: 'In grace period',
  100: 'Pending closure',
  101: 'Closed',
  201: 'Active',
  202: 'Closed',
};

export function deriveHealthFlags(input: {
  accountStatus: number;
  disableReason?: number | null;
  spendMinor: number;
  metaLeads: number;
  pipelineLeads: number;
  currency: string;
  disapprovedAdCount?: number | null;
  spendCapMinor?: number | null;
  amountSpentMinor?: number | null;
  tokenExpiresAt?: Date | string | null;
  now?: Date;
}): HealthFlag[] {
  const flags: HealthFlag[] = [];
  const status = input.accountStatus;
  if (status === 2) {
    flags.push({
      code: 'ACCOUNT_DISABLED', severity: 'critical',
      label: 'Ad account disabled by Meta',
      nextStep: 'Open Meta Business Settings → Account Quality to see the reason and request review. Other accounts keep running.',
    });
  } else if (status === 3 || status === 8 || status === 9) {
    flags.push({
      code: 'PAYMENT_ISSUE', severity: 'critical',
      label: ACCOUNT_STATUS_LABELS[status],
      nextStep: 'Check the payment method in Meta Ads Manager → Billing. Ads pause until the balance settles.',
    });
  } else if (status === 7) {
    flags.push({
      code: 'RISK_REVIEW', severity: 'warning',
      label: 'Pending Meta risk review',
      nextStep: 'Meta is reviewing this account. No action usually needed; watch Account Quality.',
    });
  } else if (status === 100 || status === 101 || status === 202) {
    flags.push({
      code: 'ACCOUNT_CLOSED', severity: 'critical',
      label: ACCOUNT_STATUS_LABELS[status],
      nextStep: 'This account is closing or closed in Meta. Spend here has stopped.',
    });
  } else if (status !== 1 && status !== 201) {
    flags.push({
      code: 'ACCOUNT_STATUS_UNKNOWN', severity: 'warning',
      label: `Account status ${status} — check in Meta`,
      nextStep: 'Open the account in Meta Ads Manager to see what Meta needs.',
    });
  }

  if (input.disapprovedAdCount != null && input.disapprovedAdCount > 0) {
    flags.push({
      code: 'DISAPPROVED_ADS', severity: 'warning',
      label: `${input.disapprovedAdCount} disapproved ad${input.disapprovedAdCount === 1 ? '' : 's'}`,
      nextStep: 'Review the rejection reason in Meta Ads Manager and edit or appeal the ad.',
    });
  }

  if (input.spendMinor > 0 && input.pipelineLeads === 0) {
    flags.push({
      code: 'SPEND_NO_PIPELINE_LEADS', severity: 'warning',
      label: `Spent ${formatMoneyMinor(input.spendMinor, input.currency)} with no leads in your pipeline`,
      nextStep: input.metaLeads > 0
        ? 'Meta reports leads CloseCraft never received — check the Page lead-access grant and webhook in Settings → Meta Lead Ads.'
        : 'No leads reported by Meta either. Consider pausing or fixing the offer/audience before more spend.',
    });
  } else if (input.metaLeads > input.pipelineLeads) {
    const gap = input.metaLeads - input.pipelineLeads;
    flags.push({
      code: 'LEAD_GAP', severity: 'warning',
      label: `${gap} lead${gap === 1 ? '' : 's'} Meta reports never reached your pipeline`,
      nextStep: 'Check Settings → Meta Lead Ads: Page subscription and lead-access grant. Import historical leads to recover them.',
    });
  }

  if (
    input.spendCapMinor != null && input.spendCapMinor > 0 &&
    input.amountSpentMinor != null && input.amountSpentMinor >= input.spendCapMinor
  ) {
    flags.push({
      code: 'SPEND_CAP_REACHED', severity: 'warning',
      label: 'Account spend cap reached',
      nextStep: 'Raise or reset the spend cap in Meta Ads Manager → Billing if you want ads to keep running.',
    });
  }

  if (input.tokenExpiresAt) {
    const expires = new Date(input.tokenExpiresAt).getTime();
    const now = (input.now || new Date()).getTime();
    const days = Math.ceil((expires - now) / 86400000);
    if (expires <= now) {
      flags.push({
        code: 'TOKEN_EXPIRED', severity: 'critical',
        label: 'Meta connection expired',
        nextStep: 'Reconnect Meta in Settings → Meta Lead Ads.',
      });
    } else if (days <= 14) {
      flags.push({
        code: 'TOKEN_EXPIRING', severity: 'warning',
        label: `Meta connection expires in ${days} day${days === 1 ? '' : 's'}`,
        nextStep: 'Reconnect Meta in Settings before it lapses so lead capture and ads data keep flowing.',
      });
    }
  }
  return flags;
}

/** Higher = needs attention sooner. Critical flags dominate, then spend. */
export function attentionScore(account: {
  healthFlags: HealthFlag[];
  spendMinor: number;
}): number {
  let score = 0;
  for (const f of account.healthFlags) {
    score += f.severity === 'critical' ? 1_000_000_000 : f.severity === 'warning' ? 100_000_000 : 1_000_000;
  }
  // Spend breaks ties within a severity band, capped so it can never
  // outrank a flag.
  score += Math.min(account.spendMinor, 99_999_999);
  return score;
}

export function sortByAttention<T extends { healthFlags: HealthFlag[]; spendMinor: number; name: string }>(
  accounts: T[],
): T[] {
  return [...accounts].sort((a, b) =>
    attentionScore(b) - attentionScore(a) || a.name.localeCompare(b.name));
}

// ---------------------------------------------------------------------------
// Campaign / budget shape (pure)
// ---------------------------------------------------------------------------

export interface CampaignBudget {
  level: 'CAMPAIGN' | 'ADSET' | 'NONE';
  field: 'daily_budget' | 'lifetime_budget' | null;
  amountMinor: number | null;
  targetId: string | null; // campaign id (CBO) or ad set id
  targetName: string | null;
  adSetCount: number;
}

export function resolveCampaignBudget(
  campaign: RawCampaign,
  adSets: Array<{ id: string; name?: string; daily_budget?: string; lifetime_budget?: string }>,
): CampaignBudget {
  const cDaily = Number(campaign.daily_budget) || 0;
  const cLifetime = Number(campaign.lifetime_budget) || 0;
  if (cDaily > 0 || cLifetime > 0) {
    return {
      level: 'CAMPAIGN',
      field: cDaily > 0 ? 'daily_budget' : 'lifetime_budget',
      amountMinor: cDaily > 0 ? cDaily : cLifetime,
      targetId: campaign.id,
      targetName: campaign.name || null,
      adSetCount: adSets.length,
    };
  }
  const withBudget = adSets.filter((s) => (Number(s.daily_budget) || 0) > 0 || (Number(s.lifetime_budget) || 0) > 0);
  if (withBudget.length === 1) {
    const s = withBudget[0];
    const daily = Number(s.daily_budget) || 0;
    return {
      level: 'ADSET',
      field: daily > 0 ? 'daily_budget' : 'lifetime_budget',
      amountMinor: daily > 0 ? daily : Number(s.lifetime_budget) || 0,
      targetId: s.id,
      targetName: s.name || null,
      adSetCount: adSets.length,
    };
  }
  if (withBudget.length > 1) {
    // Several ad-set budgets: editing "the campaign budget" would be a
    // lie. Surface the total, refuse a single edit, point at Meta.
    const totalDaily = withBudget.reduce((sum, s) => sum + (Number(s.daily_budget) || 0), 0);
    return {
      level: 'ADSET',
      field: totalDaily > 0 ? 'daily_budget' : null,
      amountMinor: totalDaily > 0 ? totalDaily : null,
      targetId: null,
      targetName: `${withBudget.length} ad sets`,
      adSetCount: adSets.length,
    };
  }
  return { level: 'NONE', field: null, amountMinor: null, targetId: null, targetName: null, adSetCount: adSets.length };
}

export const ADS_ACTIONS = ['PAUSE', 'RESUME', 'BUDGET_EDIT'] as const;
export type AdsAction = (typeof ADS_ACTIONS)[number];

export interface ValidatedAction {
  action: AdsAction;
  adAccountId: string;
  campaignId: string;
  budgetMajor: number | null;
}

export function validateActionInput(raw: Record<string, unknown>):
  | { ok: true; value: ValidatedAction }
  | { ok: false; error: string; status: number } {
  const action = String(raw.action ?? '').trim().toUpperCase();
  if (!(ADS_ACTIONS as readonly string[]).includes(action)) {
    return { ok: false, status: 400, error: 'Action must be PAUSE, RESUME or BUDGET_EDIT.' };
  }
  // Every write is confirm-gated: the UI confirm sheet shows exactly
  // what will happen (old -> new for budgets) and only then sends
  // confirm: true. No silent spend actions, from UI or agent.
  if (raw.confirm !== true) {
    return {
      ok: false, status: 400,
      error: 'This action needs explicit confirmation. Review the change and confirm to proceed.',
    };
  }
  const adAccountId = String(raw.adAccountId ?? '').trim();
  if (!/^act_\d{5,25}$/.test(adAccountId)) {
    return { ok: false, status: 400, error: 'A valid Meta ad account id (act_…) is required.' };
  }
  const campaignId = String(raw.campaignId ?? '').trim();
  if (!/^\d{5,25}$/.test(campaignId)) {
    return { ok: false, status: 400, error: 'A valid Meta campaign id is required.' };
  }
  let budgetMajor: number | null = null;
  if (action === 'BUDGET_EDIT') {
    budgetMajor = Number(raw.budgetMajor);
    if (!Number.isFinite(budgetMajor) || budgetMajor <= 0) {
      return { ok: false, status: 400, error: 'Enter a budget greater than zero.' };
    }
    if (budgetMajor > 100_000_000) {
      return { ok: false, status: 400, error: 'That budget is implausibly large — check the amount and currency, then try again.' };
    }
  }
  return { ok: true, value: { action: action as AdsAction, adAccountId, campaignId, budgetMajor } };
}

/** Estimated monthly impact of a daily budget, labelled an estimate in UI. */
export function estimatedMonthlyMinor(dailyBudgetMinor: number): number {
  return Math.round(dailyBudgetMinor * 30.44);
}

// ---------------------------------------------------------------------------
// Missing-table detection (migration not yet applied in production)
// ---------------------------------------------------------------------------

export function isAdsTableMissing(err: unknown): boolean {
  const e = err as any;
  if (!e) return false;
  if (e.code === 'P2021') return true;
  const message = String(e.message ?? e);
  return /(AdsActionLog|MetaCampaignSnapshot|MetaInsightsDaily)/.test(message) &&
    /(does not exist|doesn't exist|not exist|undefined table)/i.test(message);
}

// ---------------------------------------------------------------------------
// DB surface (structural — route casts the Prisma client to this)
// ---------------------------------------------------------------------------

export type AdsDb = {
  metaIntegration: { findUnique: (args: any) => Promise<any> };
  metaAdAccount: { findMany: (args: any) => Promise<any[]>; findFirst: (args: any) => Promise<any> };
  lead: { findMany: (args: any) => Promise<any[]> };
  adsActionLog: {
    create: (args: any) => Promise<any>;
    update: (args: any) => Promise<any>;
    findMany: (args: any) => Promise<any[]>;
  };
  metaCampaignSnapshot: {
    upsert: (args: any) => Promise<any>;
    findMany: (args: any) => Promise<any[]>;
  };
  metaInsightsDaily: {
    upsert: (args: any) => Promise<any>;
    findMany: (args: any) => Promise<any[]>;
  };
};

export interface AdsContext {
  organizationId: string;
  userId: string;
  accessToken: string;
  tokenExpiresAt: Date | string | null;
  connected: boolean;
  metaUserName: string | null;
}

/** Load the workspace Meta connection; token decrypted by caller-supplied fn. */
export async function loadAdsContext(
  db: AdsDb,
  organizationId: string,
  userId: string,
  decrypt: (cipher: string) => string,
): Promise<AdsContext> {
  const integration = await db.metaIntegration.findUnique({ where: { organizationId } });
  if (!integration || integration.status !== 'CONNECTED' || !integration.accessToken) {
    return {
      organizationId, userId, accessToken: '', tokenExpiresAt: integration?.tokenExpiresAt ?? null,
      connected: false, metaUserName: integration?.metaUserName ?? null,
    };
  }
  let token = '';
  try { token = decrypt(integration.accessToken); } catch { token = ''; }
  return {
    organizationId, userId, accessToken: token,
    tokenExpiresAt: integration.tokenExpiresAt ?? null,
    connected: Boolean(token), metaUserName: integration.metaUserName ?? null,
  };
}

// ---------------------------------------------------------------------------
// Pipeline leads (CloseCraft records — the honest denominator)
// ---------------------------------------------------------------------------

export interface PipelineLeadCounts {
  byCampaign: Map<string, number>;
  byAdAccount: Map<string, number>;
  /** Lead-level attribution pairs, for deduped account roll-up when
   *  some leads carry an account id and others only a campaign id. */
  entries: Array<{ campaignId: string | null; adAccountId: string | null }>;
  total: number;
  unattributed: number; // Meta leads in pipeline with no campaign attribution
}

/** Pipeline leads belonging to an account: direct account attribution
 *  OR campaign membership, each lead counted once. */
export function pipelineLeadsForAccount(
  pipeline: PipelineLeadCounts,
  adAccountId: string,
  campaignIds: Set<string>,
): number {
  let count = 0;
  for (const e of pipeline.entries) {
    if (e.adAccountId === adAccountId || (e.campaignId && campaignIds.has(e.campaignId))) count++;
  }
  return count;
}

export async function pipelineLeadCounts(
  db: AdsDb,
  organizationId: string,
  range: AdsRange,
  now = new Date(),
): Promise<PipelineLeadCounts> {
  const leads = await db.lead.findMany({
    where: {
      organizationId,
      source: 'FACEBOOK_LEAD_AD',
      createdAt: { gte: rangeWindowStart(range, now) },
    },
    select: { metaCampaignId: true, metaAdAccountId: true },
  });
  const byCampaign = new Map<string, number>();
  const byAdAccount = new Map<string, number>();
  let unattributed = 0;
  for (const lead of leads) {
    if (lead.metaCampaignId) {
      byCampaign.set(String(lead.metaCampaignId), (byCampaign.get(String(lead.metaCampaignId)) || 0) + 1);
    } else {
      unattributed++;
    }
    if (lead.metaAdAccountId) {
      const key = String(lead.metaAdAccountId);
      byAdAccount.set(key, (byAdAccount.get(key) || 0) + 1);
    }
  }
  return {
    byCampaign, byAdAccount,
    entries: leads.map((l: any) => ({
      campaignId: l.metaCampaignId ? String(l.metaCampaignId) : null,
      adAccountId: l.metaAdAccountId ? String(l.metaAdAccountId) : null,
    })),
    total: leads.length, unattributed,
  };
}

// ---------------------------------------------------------------------------
// Cache writes (best-effort, failure-isolated)
// ---------------------------------------------------------------------------

async function cacheSnapshot(db: AdsDb, row: Record<string, unknown>): Promise<boolean> {
  try {
    await db.metaCampaignSnapshot.upsert({
      where: { organizationId_campaignId: { organizationId: row.organizationId, campaignId: row.campaignId } },
      create: row,
      update: { ...row, syncedAt: new Date() },
    });
    return true;
  } catch (err) {
    if (isAdsTableMissing(err)) return false;
    return false; // cache must never break the dashboard
  }
}

async function cacheInsightsDaily(db: AdsDb, row: Record<string, unknown>): Promise<boolean> {
  try {
    await db.metaInsightsDaily.upsert({
      where: {
        organizationId_adAccountId_campaignId_date: {
          organizationId: row.organizationId, adAccountId: row.adAccountId,
          campaignId: row.campaignId, date: row.date,
        },
      },
      create: row,
      update: { ...row, syncedAt: new Date() },
    });
    return true;
  } catch {
    return false;
  }
}

/** Probe whether the Phase 1 tables exist (setup notice + write gate). */
export async function adsTablesReady(db: AdsDb, organizationId: string): Promise<boolean> {
  try {
    await db.adsActionLog.findMany({ where: { organizationId }, take: 1 });
    return true;
  } catch (err) {
    if (isAdsTableMissing(err)) return false;
    return false;
  }
}

export async function listActionLog(db: AdsDb, organizationId: string, take = 20) {
  try {
    const rows = await db.adsActionLog.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      take,
    });
    return { rows, setupRequired: false };
  } catch (err) {
    if (isAdsTableMissing(err)) return { rows: [], setupRequired: true };
    return { rows: [], setupRequired: false };
  }
}

// ---------------------------------------------------------------------------
// Overview: every connected account, attention-sorted
// ---------------------------------------------------------------------------

export interface AccountOverview {
  adAccountId: string;
  name: string;
  currency: string;
  accountStatus: number;
  accountStatusLabel: string;
  timezoneName: string | null;
  businessName: string | null;
  spendMinor: number;
  impressions: number;
  clicks: number;
  metaLeads: number;
  pipelineLeads: number;
  leadGap: number;
  cplMinor: number | null;
  healthFlags: HealthFlag[];
  stale: boolean;
  error: string | null;
  syncedAt: string;
}

export interface AdsOverview {
  connected: boolean;
  setupRequired: boolean;
  range: AdsRange;
  accounts: AccountOverview[];
  totalsByCurrency: Array<{
    currency: string; spendMinor: number; metaLeads: number; pipelineLeads: number; cplMinor: number | null;
  }>;
  pipelineTotal: number;
  pipelineUnattributed: number;
  tokenExpiresAt: string | null;
}

const MAX_ACCOUNTS = 25;

export async function getAdsOverview(
  db: AdsDb,
  meta: MetaAdsClient,
  ctx: AdsContext,
  range: AdsRange,
  now = new Date(),
): Promise<AdsOverview> {
  const [accounts, pipeline, tablesReady] = await Promise.all([
    db.metaAdAccount.findMany({
      where: { organizationId: ctx.organizationId, isActive: true },
      orderBy: { createdAt: 'asc' },
      take: MAX_ACCOUNTS,
    }),
    pipelineLeadCounts(db, ctx.organizationId, range, now),
    adsTablesReady(db, ctx.organizationId),
  ]);

  const preset = rangeMetaPreset(range);
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  const overviews: AccountOverview[] = await Promise.all(accounts.map(async (account: any) => {
    const adAccountId = String(account.adAccountId);
    const baseCurrency = String(account.currency || 'USD');
    let health: any = null;
    let insights: ParsedInsights | null = null;
    let disapproved: number | null = null;
    let error: string | null = null;

    if (ctx.connected) {
      try {
        const [h, row, dis] = await Promise.all([
          meta.fetchAdAccountHealth(ctx.accessToken, adAccountId),
          meta.fetchAccountInsights(ctx.accessToken, adAccountId, preset),
          meta.fetchDisapprovedAdCount(ctx.accessToken, adAccountId),
        ]);
        health = h;
        insights = parseInsightsRow(row, String(h?.currency || baseCurrency));
        disapproved = dis;
      } catch (err) {
        error = err instanceof MetaAdsError ? err.message : 'Meta could not be read for this account.';
      }
    } else {
      error = 'Meta is not connected for this workspace.';
    }

    const currency = String(health?.currency || baseCurrency);
    const accountStatus = Number(health?.account_status ?? account.accountStatus ?? 1);

    // Pipeline leads for this account, deduped across mixed
    // attribution (newer leads carry the account id, older ones only
    // the campaign id). Campaign membership comes from snapshots,
    // falling back to the live campaign list so a first visit never
    // under-reports (a false "spend, no leads" flag would be a lie).
    let campaignIds = new Set<string>();
    if (tablesReady) {
      try {
        const snapshots = await db.metaCampaignSnapshot.findMany({
          where: { organizationId: ctx.organizationId, adAccountId },
          select: { campaignId: true },
        });
        campaignIds = new Set(snapshots.map((s: any) => String(s.campaignId)));
      } catch { /* cache read is best-effort */ }
    }
    if (campaignIds.size === 0 && pipeline.byCampaign.size > 0 && ctx.connected && !error) {
      try {
        const liveCampaigns = await meta.fetchCampaigns(ctx.accessToken, adAccountId);
        campaignIds = new Set(liveCampaigns.map((c) => c.id));
      } catch { /* direct attribution still counts below */ }
    }
    const pipelineLeads = pipelineLeadsForAccount(pipeline, adAccountId, campaignIds);

    let stale = false;
    let spendMinor = insights?.spendMinor ?? 0;
    let metaLeads = insights?.metaLeads ?? 0;
    let impressions = insights?.impressions ?? 0;
    let clicks = insights?.clicks ?? 0;

    if (insights && range === 'today' && tablesReady) {
      await cacheInsightsDaily(db, {
        organizationId: ctx.organizationId, adAccountId, campaignId: '', date: today,
        spendMinor, impressions, clicks, metaLeads, currency,
      });
    }
    if (!insights && tablesReady) {
      // Meta unreachable: fall back to cached daily rows in range,
      // labelled stale — never presented as live.
      try {
        const rows = await db.metaInsightsDaily.findMany({
          where: {
            organizationId: ctx.organizationId, adAccountId, campaignId: '',
            date: { gte: rangeWindowStart(range, now) },
          },
        });
        if (rows.length) {
          stale = true;
          spendMinor = rows.reduce((s: number, r: any) => s + Number(r.spendMinor || 0), 0);
          metaLeads = rows.reduce((s: number, r: any) => s + Number(r.metaLeads || 0), 0);
          impressions = rows.reduce((s: number, r: any) => s + Number(r.impressions || 0), 0);
          clicks = rows.reduce((s: number, r: any) => s + Number(r.clicks || 0), 0);
        }
      } catch { /* stale fallback is best-effort */ }
    }

    const healthFlags = deriveHealthFlags({
      accountStatus,
      disableReason: health?.disable_reason ?? null,
      spendMinor, metaLeads, pipelineLeads, currency,
      disapprovedAdCount: disapproved,
      spendCapMinor: health?.spend_cap ? Number(health.spend_cap) : null,
      amountSpentMinor: health?.amount_spent ? Number(health.amount_spent) : null,
      tokenExpiresAt: ctx.tokenExpiresAt,
      now,
    });

    return {
      adAccountId,
      name: String(health?.name || account.name || adAccountId),
      currency,
      accountStatus,
      accountStatusLabel: ACCOUNT_STATUS_LABELS[accountStatus] || `Status ${accountStatus}`,
      timezoneName: health?.timezone_name || null,
      businessName: health?.business?.name || null,
      spendMinor, impressions, clicks, metaLeads, pipelineLeads,
      leadGap: metaLeads - pipelineLeads,
      cplMinor: costPerLeadMinor(spendMinor, pipelineLeads),
      healthFlags, stale, error,
      syncedAt: now.toISOString(),
    };
  }));

  const sorted = sortByAttention(overviews);

  const totals = new Map<string, { currency: string; spendMinor: number; metaLeads: number; pipelineLeads: number }>();
  for (const a of sorted) {
    const t = totals.get(a.currency) || { currency: a.currency, spendMinor: 0, metaLeads: 0, pipelineLeads: 0 };
    t.spendMinor += a.spendMinor;
    t.metaLeads += a.metaLeads;
    t.pipelineLeads += a.pipelineLeads;
    totals.set(a.currency, t);
  }

  return {
    connected: ctx.connected,
    setupRequired: !tablesReady,
    range,
    accounts: sorted,
    totalsByCurrency: [...totals.values()].map((t) => ({
      ...t, cplMinor: costPerLeadMinor(t.spendMinor, t.pipelineLeads),
    })),
    pipelineTotal: pipeline.total,
    pipelineUnattributed: pipeline.unattributed,
    tokenExpiresAt: ctx.tokenExpiresAt ? new Date(ctx.tokenExpiresAt).toISOString() : null,
  };
}

// ---------------------------------------------------------------------------
// Campaigns for one account
// ---------------------------------------------------------------------------

export interface CampaignRow {
  campaignId: string;
  name: string;
  objective: string | null;
  status: string;
  effectiveStatus: string | null;
  budget: CampaignBudget;
  spendMinor: number;
  impressions: number;
  clicks: number;
  metaLeads: number;
  pipelineLeads: number;
  leadGap: number;
  cplMinor: number | null;
}

export async function getAccountCampaigns(
  db: AdsDb,
  meta: MetaAdsClient,
  ctx: AdsContext,
  adAccountId: string,
  range: AdsRange,
  now = new Date(),
): Promise<{ account: any; currency: string; campaigns: CampaignRow[]; setupRequired: boolean }> {
  const account = await db.metaAdAccount.findFirst({
    where: { organizationId: ctx.organizationId, adAccountId, isActive: true },
  });
  if (!account) {
    throw new AdsActionFailure(404, 'That ad account is not connected to this workspace.');
  }
  if (!ctx.connected) {
    throw new AdsActionFailure(409, 'Meta is not connected for this workspace. Connect it in Settings → Meta Lead Ads.');
  }
  const currency = String(account.currency || 'USD');
  const [campaigns, insightRows, pipeline, tablesReady] = await Promise.all([
    meta.fetchCampaigns(ctx.accessToken, adAccountId),
    meta.fetchCampaignInsights(ctx.accessToken, adAccountId, rangeMetaPreset(range)).catch(() => []),
    pipelineLeadCounts(db, ctx.organizationId, range, now),
    adsTablesReady(db, ctx.organizationId),
  ]);
  const insightsByCampaign = new Map<string, ParsedInsights>();
  for (const row of insightRows) {
    if (row.campaign_id) insightsByCampaign.set(String(row.campaign_id), parseInsightsRow(row, currency));
  }

  const rows: CampaignRow[] = await Promise.all(campaigns.map(async (campaign) => {
    const adSets = (Number(campaign.daily_budget) || 0) > 0 || (Number(campaign.lifetime_budget) || 0) > 0
      ? []
      : await meta.fetchAdSets(ctx.accessToken, campaign.id).catch(() => []);
    const budget = resolveCampaignBudget(campaign, adSets);
    const ins = insightsByCampaign.get(campaign.id) || { spendMinor: 0, impressions: 0, clicks: 0, metaLeads: 0 };
    const pipelineLeads = pipeline.byCampaign.get(campaign.id) || 0;

    if (tablesReady) {
      await cacheSnapshot(db, {
        organizationId: ctx.organizationId, adAccountId, campaignId: campaign.id,
        name: campaign.name || campaign.id, objective: campaign.objective || null,
        status: campaign.status || 'UNKNOWN', effectiveStatus: campaign.effective_status || null,
        dailyBudgetMinor: budget.field === 'daily_budget' ? budget.amountMinor : null,
        lifetimeBudgetMinor: budget.field === 'lifetime_budget' ? budget.amountMinor : null,
        budgetLevel: budget.level, budgetTargetId: budget.targetId, currency,
      });
    }

    return {
      campaignId: campaign.id,
      name: campaign.name || campaign.id,
      objective: campaign.objective || null,
      status: campaign.status || 'UNKNOWN',
      effectiveStatus: campaign.effective_status || null,
      budget,
      spendMinor: ins.spendMinor, impressions: ins.impressions, clicks: ins.clicks,
      metaLeads: ins.metaLeads, pipelineLeads,
      leadGap: ins.metaLeads - pipelineLeads,
      cplMinor: costPerLeadMinor(ins.spendMinor, pipelineLeads),
    };
  }));

  rows.sort((a, b) => {
    const aSpendNoLeads = a.spendMinor > 0 && a.pipelineLeads === 0 ? 1 : 0;
    const bSpendNoLeads = b.spendMinor > 0 && b.pipelineLeads === 0 ? 1 : 0;
    return bSpendNoLeads - aSpendNoLeads || b.spendMinor - a.spendMinor || a.name.localeCompare(b.name);
  });

  return { account, currency, campaigns: rows, setupRequired: !tablesReady };
}

// ---------------------------------------------------------------------------
// Writes: pause / resume / budget edit (confirm-gated, audit-logged)
// ---------------------------------------------------------------------------

export class AdsActionFailure extends Error {
  status: number;
  setupRequired: boolean;
  constructor(status: number, message: string, setupRequired = false) {
    super(message);
    this.name = 'AdsActionFailure';
    this.status = status;
    this.setupRequired = setupRequired;
  }
}

export interface ActionResult {
  action: AdsAction;
  campaignId: string;
  campaignName: string;
  status: string;
  budget: CampaignBudget;
  currency: string;
  alreadyInState: boolean;
  auditLogged: boolean;
  setupRequired: boolean;
  message: string;
}

export async function executeCampaignAction(
  db: AdsDb,
  meta: MetaAdsClient,
  ctx: AdsContext,
  input: ValidatedAction,
): Promise<ActionResult> {
  const account = await db.metaAdAccount.findFirst({
    where: { organizationId: ctx.organizationId, adAccountId: input.adAccountId, isActive: true },
  });
  if (!account) {
    throw new AdsActionFailure(404, 'That ad account is not connected to this workspace.');
  }
  if (!ctx.connected) {
    throw new AdsActionFailure(409, 'Meta is not connected for this workspace. Connect it in Settings → Meta Lead Ads.');
  }
  const currency = String(account.currency || 'USD');

  // Re-read from Meta and verify ownership before any write: a
  // campaign id from another workspace/account must never be steered.
  let campaign: RawCampaign;
  try {
    campaign = await meta.fetchCampaign(ctx.accessToken, input.campaignId);
  } catch (err) {
    throw new AdsActionFailure(502, err instanceof MetaAdsError ? err.message : 'Meta could not read that campaign.');
  }
  const campaignAccount = campaign.account_id ? `act_${campaign.account_id}` : null;
  if (campaignAccount && campaignAccount !== input.adAccountId) {
    throw new AdsActionFailure(403, 'That campaign does not belong to the selected ad account. Nothing was changed.');
  }

  const adSets = await meta.fetchAdSets(ctx.accessToken, campaign.id).catch(() => []);
  const budgetBefore = resolveCampaignBudget(campaign, adSets);
  const before = {
    status: campaign.status || null,
    effectiveStatus: campaign.effective_status || null,
    budgetLevel: budgetBefore.level,
    budgetField: budgetBefore.field,
    budgetMinor: budgetBefore.amountMinor,
    budgetTargetId: budgetBefore.targetId,
    currency,
  };

  // Resolve the intended after-state + no-op detection.
  let after: Record<string, unknown> = { ...before };
  let alreadyInState = false;
  let budgetMinorNew: number | null = null;
  if (input.action === 'PAUSE') {
    alreadyInState = campaign.status === 'PAUSED';
    after = { ...before, status: 'PAUSED' };
  } else if (input.action === 'RESUME') {
    alreadyInState = campaign.status === 'ACTIVE';
    after = { ...before, status: 'ACTIVE' };
  } else {
    if (!budgetBefore.targetId || !budgetBefore.field) {
      throw new AdsActionFailure(409,
        budgetBefore.level === 'ADSET'
          ? 'This campaign has budgets on several ad sets, so there is no single budget to edit here. Edit each ad set in Meta Ads Manager.'
          : 'This campaign has no budget CloseCraft can edit. Set one in Meta Ads Manager first.');
    }
    budgetMinorNew = majorToMinor(input.budgetMajor!, currency);
    if (budgetMinorNew <= 0) {
      throw new AdsActionFailure(400, 'Enter a budget greater than zero.');
    }
    alreadyInState = budgetBefore.amountMinor === budgetMinorNew;
    after = { ...before, budgetMinor: budgetMinorNew };
  }

  // Audit first. Spend-increasing actions fail closed without an
  // audit row; pausing proceeds and reports the missing log.
  const spendIncreasing = input.action !== 'PAUSE';
  let auditId: string | null = null;
  let setupRequired = false;
  try {
    const row = await db.adsActionLog.create({
      data: {
        organizationId: ctx.organizationId,
        actorType: 'USER',
        actorId: ctx.userId,
        approvedByUserId: ctx.userId,
        action: input.action,
        adAccountId: input.adAccountId,
        campaignId: input.campaignId,
        campaignName: campaign.name || null,
        before, after,
        status: 'APPROVED',
      },
    });
    auditId = row?.id ?? null;
  } catch (err) {
    if (isAdsTableMissing(err)) {
      setupRequired = true;
      if (spendIncreasing) {
        throw new AdsActionFailure(503,
          'Resume and budget changes need the Ads Manager audit table first. Run the Ads Manager SQL in Supabase (prisma/migrations/20261213_ads_manager_phase1), then try again. Nothing was changed.',
          true);
      }
    } else if (spendIncreasing) {
      throw new AdsActionFailure(503, 'The audit log could not be written, so this spend action was not sent to Meta. Nothing was changed.');
    }
  }

  const finishAudit = async (status: string, errorMessage?: string) => {
    if (!auditId) return;
    try {
      await db.adsActionLog.update({
        where: { id: auditId },
        data: { status, errorMessage: errorMessage || null, executedAt: new Date() },
      });
    } catch { /* audit update is best-effort after the fact */ }
  };

  if (!alreadyInState) {
    try {
      if (input.action === 'PAUSE') {
        await meta.updateCampaignStatus(ctx.accessToken, campaign.id, 'PAUSED');
      } else if (input.action === 'RESUME') {
        await meta.updateCampaignStatus(ctx.accessToken, campaign.id, 'ACTIVE');
      } else {
        await meta.updateBudget(ctx.accessToken, budgetBefore.targetId!, budgetBefore.field!, budgetMinorNew!);
      }
    } catch (err) {
      const message = err instanceof MetaAdsError ? err.message : 'Meta refused the change. Nothing was changed.';
      await finishAudit('FAILED', message);
      throw new AdsActionFailure(502, message);
    }
  }
  await finishAudit('EXECUTED');

  // Re-read so the UI shows Meta's truth, not our hope.
  let statusAfter = String(after.status || campaign.status || 'UNKNOWN');
  let budgetAfter = budgetBefore;
  try {
    const fresh = await meta.fetchCampaign(ctx.accessToken, campaign.id);
    statusAfter = fresh.status || statusAfter;
    const freshAdSets = await meta.fetchAdSets(ctx.accessToken, campaign.id).catch(() => adSets);
    budgetAfter = resolveCampaignBudget(fresh, freshAdSets);
  } catch { /* keep intended state; next refresh reconciles */ }

  const verb = input.action === 'PAUSE' ? 'paused' : input.action === 'RESUME' ? 'resumed' : 'budget updated';
  return {
    action: input.action,
    campaignId: campaign.id,
    campaignName: campaign.name || campaign.id,
    status: statusAfter,
    budget: budgetAfter,
    currency,
    alreadyInState,
    auditLogged: Boolean(auditId),
    setupRequired,
    message: alreadyInState
      ? `“${campaign.name || campaign.id}” was already in that state — nothing sent to Meta.`
      : `“${campaign.name || campaign.id}” ${verb}.`,
  };
}
