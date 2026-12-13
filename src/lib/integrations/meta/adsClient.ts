/**
 * Meta Marketing API client for Ads Manager Phase 1 (see and steer).
 *
 * Read-mostly with exactly two writes: campaign pause/resume and budget
 * edit (wherever the budget actually lives — campaign CBO or ad set).
 * Tokens are the tenant's existing encrypted MetaIntegration token,
 * decrypted server-side by the caller and sent as a Bearer header —
 * never in a URL, never returned to the browser.
 *
 * Standard access note: until Advanced Access (business verification +
 * App Review) is granted, these calls only succeed for ad accounts
 * owned by people with a role in the CloseCraft Meta app. That is a
 * Meta gate, not a code path — errors surface in plain language.
 */
import { META_GRAPH_VERSION } from './client';

const GRAPH_BASE = `https://graph.facebook.com/${META_GRAPH_VERSION}`;

export class MetaAdsError extends Error {
  code: number | null;
  subcode: number | null;
  throttled: boolean;
  constructor(message: string, code: number | null = null, subcode: number | null = null) {
    super(message);
    this.name = 'MetaAdsError';
    this.code = code;
    this.subcode = subcode;
    // 80004 = ads management throttling, 17/32/613 = rate limits.
    this.throttled = code === 80004 || code === 17 || code === 32 || code === 613;
  }
}

async function graph(
  accessToken: string,
  path: string,
  init?: { method?: string; body?: Record<string, unknown> },
): Promise<any> {
  let res: Response;
  try {
    res = await fetch(`${GRAPH_BASE}/${path}`, {
      method: init?.method || 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: init?.body ? JSON.stringify(init.body) : undefined,
      cache: 'no-store',
    });
  } catch {
    throw new MetaAdsError('Could not reach Meta. Check the connection and try again — nothing was changed.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.error) {
    const err = data?.error || {};
    const raw = String(err.error_user_msg || err.message || `Meta request failed (HTTP ${res.status}).`);
    // Plain-language mapping for the failures an operator actually hits.
    let message = raw;
    if (err.code === 190) {
      message = 'The Meta connection has expired or was revoked. Reconnect Meta in Settings, then try again.';
    } else if (err.code === 80004 || err.code === 17 || err.code === 32 || err.code === 613) {
      message = 'Meta is rate-limiting ad account requests right now. Wait a few minutes and refresh — nothing was changed.';
    } else if (err.code === 200 || err.code === 10 || err.code === 294) {
      message = `Meta refused this action for this ad account: ${raw} The connected Meta user may not have admin access to the account, or the account is restricted.`;
    }
    throw new MetaAdsError(message, typeof err.code === 'number' ? err.code : null,
      typeof err.error_subcode === 'number' ? err.error_subcode : null);
  }
  return data;
}

function qs(params: Record<string, string>): string {
  return new URLSearchParams(params).toString();
}

/** Follow Meta paging cursors, capped so a huge account cannot hang the page. */
async function graphList(accessToken: string, path: string, maxPages = 5): Promise<any[]> {
  const rows: any[] = [];
  let next: string | null = path;
  for (let page = 0; page < maxPages && next; page++) {
    const data: any = next.startsWith('http')
      ? await graphAbsolute(accessToken, next)
      : await graph(accessToken, next);
    if (Array.isArray(data?.data)) rows.push(...data.data);
    next = typeof data?.paging?.next === 'string' ? data.paging.next : null;
  }
  return rows;
}

async function graphAbsolute(accessToken: string, url: string): Promise<any> {
  // paging.next is a graph.facebook.com URL issued by Meta; only follow
  // that host, and strip any access_token Meta embedded in it — the
  // Bearer header carries auth.
  const parsed = new URL(url);
  if (parsed.hostname !== 'graph.facebook.com') {
    throw new MetaAdsError('Meta returned an unexpected paging URL; stopped reading.');
  }
  parsed.searchParams.delete('access_token');
  return graph(accessToken, `${parsed.pathname.replace(/^\/v[\d.]+\//, '')}?${parsed.searchParams.toString()}`);
}

export interface RawAdAccountHealth {
  id: string;
  name?: string;
  currency?: string;
  account_status?: number;
  disable_reason?: number;
  timezone_name?: string;
  spend_cap?: string;
  amount_spent?: string;
  business?: { id: string; name?: string };
}

export async function fetchAdAccountHealth(
  accessToken: string,
  adAccountId: string,
): Promise<RawAdAccountHealth> {
  return graph(accessToken, `${encodeURIComponent(adAccountId)}?${qs({
    fields: 'id,name,currency,account_status,disable_reason,timezone_name,spend_cap,amount_spent,business{id,name}',
  })}`);
}

export interface RawInsightsRow {
  spend?: string;
  impressions?: string;
  clicks?: string;
  actions?: Array<{ action_type: string; value: string }>;
  campaign_id?: string;
  campaign_name?: string;
  date_start?: string;
  date_stop?: string;
}

/** Account-level insights for a date preset (today | last_7d | last_30d). */
export async function fetchAccountInsights(
  accessToken: string,
  adAccountId: string,
  datePreset: string,
): Promise<RawInsightsRow | null> {
  const rows = await graphList(accessToken, `${encodeURIComponent(adAccountId)}/insights?${qs({
    fields: 'spend,impressions,clicks,actions',
    date_preset: datePreset,
  })}`, 1);
  return rows[0] || null;
}

/** Campaign-level insights for a date preset. */
export async function fetchCampaignInsights(
  accessToken: string,
  adAccountId: string,
  datePreset: string,
): Promise<RawInsightsRow[]> {
  return graphList(accessToken, `${encodeURIComponent(adAccountId)}/insights?${qs({
    level: 'campaign',
    fields: 'campaign_id,campaign_name,spend,impressions,clicks,actions',
    date_preset: datePreset,
    limit: '100',
  })}`);
}

export interface RawCampaign {
  id: string;
  name?: string;
  objective?: string;
  status?: string;
  effective_status?: string;
  daily_budget?: string;
  lifetime_budget?: string;
  account_id?: string;
}

const CAMPAIGN_FIELDS = 'id,name,objective,status,effective_status,daily_budget,lifetime_budget,account_id';

export async function fetchCampaigns(
  accessToken: string,
  adAccountId: string,
): Promise<RawCampaign[]> {
  return graphList(accessToken, `${encodeURIComponent(adAccountId)}/campaigns?${qs({
    fields: CAMPAIGN_FIELDS,
    limit: '100',
  })}`);
}

export async function fetchCampaign(accessToken: string, campaignId: string): Promise<RawCampaign> {
  return graph(accessToken, `${encodeURIComponent(campaignId)}?${qs({ fields: CAMPAIGN_FIELDS })}`);
}

export interface RawAdSet {
  id: string;
  name?: string;
  status?: string;
  effective_status?: string;
  daily_budget?: string;
  lifetime_budget?: string;
  campaign_id?: string;
}

export async function fetchAdSets(accessToken: string, campaignId: string): Promise<RawAdSet[]> {
  return graphList(accessToken, `${encodeURIComponent(campaignId)}/adsets?${qs({
    fields: 'id,name,status,effective_status,daily_budget,lifetime_budget,campaign_id',
    limit: '100',
  })}`, 3);
}

/** Count of disapproved ads in an account (health flag), best-effort. */
export async function fetchDisapprovedAdCount(
  accessToken: string,
  adAccountId: string,
): Promise<number | null> {
  try {
    const rows = await graphList(accessToken, `${encodeURIComponent(adAccountId)}/ads?${qs({
      fields: 'id,effective_status',
      filtering: JSON.stringify([{ field: 'effective_status', operator: 'IN', value: ['DISAPPROVED'] }]),
      limit: '100',
    })}`, 1);
    return rows.length;
  } catch {
    return null; // unknown is not zero — caller omits the flag
  }
}

export async function updateCampaignStatus(
  accessToken: string,
  campaignId: string,
  status: 'PAUSED' | 'ACTIVE',
): Promise<void> {
  await graph(accessToken, encodeURIComponent(campaignId), {
    method: 'POST',
    body: { status },
  });
}

/**
 * Edit a budget where it lives: targetId is the campaign id for CBO
 * budgets or the ad set id for ad-set budgets. Amount is in the ad
 * account currency's minor units (kobo/cents), as Meta requires.
 */
export async function updateBudget(
  accessToken: string,
  targetId: string,
  field: 'daily_budget' | 'lifetime_budget',
  amountMinor: number,
): Promise<void> {
  await graph(accessToken, encodeURIComponent(targetId), {
    method: 'POST',
    body: { [field]: String(amountMinor) },
  });
}

/** The Meta client surface the Ads Manager service depends on (injectable for tests). */
export interface MetaAdsClient {
  fetchAdAccountHealth: typeof fetchAdAccountHealth;
  fetchAccountInsights: typeof fetchAccountInsights;
  fetchCampaignInsights: typeof fetchCampaignInsights;
  fetchCampaigns: typeof fetchCampaigns;
  fetchCampaign: typeof fetchCampaign;
  fetchAdSets: typeof fetchAdSets;
  fetchDisapprovedAdCount: typeof fetchDisapprovedAdCount;
  updateCampaignStatus: typeof updateCampaignStatus;
  updateBudget: typeof updateBudget;
}

export const liveMetaAdsClient: MetaAdsClient = {
  fetchAdAccountHealth,
  fetchAccountInsights,
  fetchCampaignInsights,
  fetchCampaigns,
  fetchCampaign,
  fetchAdSets,
  fetchDisapprovedAdCount,
  updateCampaignStatus,
  updateBudget,
};
