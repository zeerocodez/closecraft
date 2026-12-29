/**
 * Capture attribution normalisation (Slice A — Capture + Qualify + Scoreboard).
 *
 * One canonical shape for every way a lead can arrive: Meta Lead Ads,
 * Click-to-WhatsApp (CTWA) ads, landing pages / funnels, web forms,
 * Instagram / Facebook messages, plain website enquiries and referrals.
 *
 * Persistence needs no schema change: the canonical `Lead.source` column
 * carries the channel label, the existing `meta*` columns carry Meta ids,
 * and the full attribution record is merged into
 * `QualificationData.customData` (JSON string) under the `capture` key,
 * preserving any other keys already stored there.
 *
 * Pure module — no database, no network — so it is unit-testable and safe
 * to call from every ingestion route. Callers must failure-isolate it:
 * attribution must never break lead capture.
 */

export const CAPTURE_CHANNELS = [
  'META_LEAD_AD',
  'CTWA',
  'LANDING_PAGE',
  'WEB_FORM',
  'INSTAGRAM',
  'FACEBOOK',
  'WHATSAPP',
  'WEBSITE',
  'REFERRAL',
  'MANUAL',
  'UNKNOWN',
] as const;

export type CaptureChannel = (typeof CAPTURE_CHANNELS)[number];

export interface CaptureAttribution {
  channel: CaptureChannel;
  /** Canonical value written to Lead.source. */
  sourceLabel: string;
  campaignId: string | null;
  campaignName: string | null;
  adSetId: string | null;
  adSetName: string | null;
  adId: string | null;
  adName: string | null;
  formId: string | null;
  formName: string | null;
  pageId: string | null;
  pageName: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmContent: string | null;
  utmTerm: string | null;
  referralCode: string | null;
  landingUrl: string | null;
  referrer: string | null;
  /** Meta click id from a CTWA referral object. */
  ctwaClid: string | null;
  /** ISO timestamp of first capture; first-touch wins on backfill. */
  capturedAt: string;
}

export interface AttributionInput {
  /** Free-form source string from a form/webhook, any historical spelling. */
  source?: string | null;
  channelHint?: string | null;
  campaignId?: string | null;
  campaignName?: string | null;
  adSetId?: string | null;
  adSetName?: string | null;
  adId?: string | null;
  adName?: string | null;
  formId?: string | null;
  formName?: string | null;
  pageId?: string | null;
  pageName?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  utmContent?: string | null;
  utmTerm?: string | null;
  referralCode?: string | null;
  /** Landing / page URL the enquiry came from; UTM + ref are parsed out. */
  landingUrl?: string | null;
  pageUrl?: string | null;
  referrer?: string | null;
  ctwaClid?: string | null;
  /** Raw WhatsApp Cloud API referral object (CTWA). */
  whatsappReferral?: {
    source_url?: string | null;
    source_id?: string | null;
    source_type?: string | null;
    headline?: string | null;
    body?: string | null;
    ctwa_clid?: string | null;
  } | null;
  capturedAt?: Date | string | null;
}

const MAX_LEN = 300;

function clean(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (!text) return null;
  return text.slice(0, MAX_LEN);
}

function cleanUrl(value: unknown): string | null {
  const text = clean(value);
  if (!text) return null;
  return text.slice(0, 1000);
}

/** Parse UTM + referral params out of a landing/page URL, if present. */
export function parseUrlAttribution(url: string | null | undefined): {
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmContent: string | null;
  utmTerm: string | null;
  referralCode: string | null;
} {
  const empty = {
    utmSource: null, utmMedium: null, utmCampaign: null,
    utmContent: null, utmTerm: null, referralCode: null,
  };
  if (!url) return empty;
  try {
    const parsed = new URL(url, 'https://placeholder.invalid');
    const p = parsed.searchParams;
    return {
      utmSource: clean(p.get('utm_source')),
      utmMedium: clean(p.get('utm_medium')),
      utmCampaign: clean(p.get('utm_campaign')),
      utmContent: clean(p.get('utm_content')),
      utmTerm: clean(p.get('utm_term')),
      referralCode: clean(p.get('ref') || p.get('refCode') || p.get('referral')),
    };
  } catch {
    return empty;
  }
}

/**
 * Map any historical / free-form source spelling onto a canonical channel.
 * Order matters: specific paid channels win over generic ones.
 */
export function channelFromSource(raw: string | null | undefined): CaptureChannel {
  const s = (raw || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (!s) return 'UNKNOWN';
  if (/(ctwa|click_to_whatsapp|whatsapp_ad)/.test(s)) return 'CTWA';
  if (/(lead_ad|leadads|instant_form|meta_lead|facebook_lead)/.test(s)) return 'META_LEAD_AD';
  if (/(instagram|^ig$|_ig_|ig_dm)/.test(s)) return 'INSTAGRAM';
  if (/(facebook|messenger|^fb$|_fb_)/.test(s)) return 'FACEBOOK';
  if (/whatsapp/.test(s)) return 'WHATSAPP';
  if (/(landing|funnel|squeeze)/.test(s)) return 'LANDING_PAGE';
  if (/(referral|referred|affiliate)/.test(s)) return 'REFERRAL';
  if (/(widget|embed|web_form|form)/.test(s)) return 'WEB_FORM';
  if (/(website|web|site|organic)/.test(s)) return 'WEBSITE';
  if (/(manual|import|csv|walk_in|phone|call)/.test(s)) return 'MANUAL';
  return 'UNKNOWN';
}

export const CHANNEL_LABELS: Record<CaptureChannel, string> = {
  META_LEAD_AD: 'Meta Lead Ads',
  CTWA: 'Click-to-WhatsApp ad',
  LANDING_PAGE: 'Landing page',
  WEB_FORM: 'Web form',
  INSTAGRAM: 'Instagram',
  FACEBOOK: 'Facebook',
  WHATSAPP: 'WhatsApp',
  WEBSITE: 'Website',
  REFERRAL: 'Referral',
  MANUAL: 'Manual / import',
  UNKNOWN: 'Unknown source',
};

/**
 * Normalise one capture event. Explicit fields beat URL-parsed fields;
 * a WhatsApp referral object (CTWA) beats a generic WhatsApp source;
 * Meta form/ad ids imply META_LEAD_AD when nothing else says otherwise.
 */
export function normalizeAttribution(input: AttributionInput): CaptureAttribution {
  const referral = input.whatsappReferral || null;
  const landingUrl = cleanUrl(input.landingUrl || input.pageUrl || referral?.source_url);
  const fromUrl = parseUrlAttribution(landingUrl);

  const utmSource = clean(input.utmSource) || fromUrl.utmSource;
  const utmMedium = clean(input.utmMedium) || fromUrl.utmMedium;
  const utmCampaign = clean(input.utmCampaign) || fromUrl.utmCampaign;
  const referralCode = clean(input.referralCode) || fromUrl.referralCode;
  const formId = clean(input.formId);
  const adId = clean(input.adId) || clean(referral?.source_id);
  const ctwaClid = clean(input.ctwaClid) || clean(referral?.ctwa_clid);

  let channel = channelFromSource(input.channelHint || input.source);
  if (referral && (ctwaClid || referral.source_type === 'ad' || adId)) {
    channel = 'CTWA';
  } else if (channel === 'UNKNOWN' && formId) {
    channel = 'META_LEAD_AD';
  } else if (channel === 'UNKNOWN' && utmSource) {
    channel = channelFromSource(utmSource);
    if (channel === 'UNKNOWN') channel = 'LANDING_PAGE';
  } else if (channel === 'UNKNOWN' && referralCode) {
    channel = 'REFERRAL';
  } else if (channel === 'UNKNOWN' && landingUrl) {
    channel = 'LANDING_PAGE';
  }

  const capturedAt = input.capturedAt
    ? new Date(input.capturedAt).toISOString()
    : new Date().toISOString();

  return {
    channel,
    sourceLabel: channel,
    campaignId: clean(input.campaignId),
    campaignName: clean(input.campaignName) || utmCampaign,
    adSetId: clean(input.adSetId),
    adSetName: clean(input.adSetName),
    adId,
    adName: clean(input.adName) || clean(referral?.headline),
    formId,
    formName: clean(input.formName),
    pageId: clean(input.pageId),
    pageName: clean(input.pageName),
    utmSource,
    utmMedium,
    utmCampaign,
    utmContent: clean(input.utmContent) || fromUrl.utmContent,
    utmTerm: clean(input.utmTerm) || fromUrl.utmTerm,
    referralCode,
    landingUrl,
    referrer: cleanUrl(input.referrer),
    ctwaClid,
    capturedAt,
  };
}

/** Parse QualificationData.customData (JSON string) without ever throwing. */
export function parseCustomData(customData: string | null | undefined): Record<string, unknown> {
  if (!customData) return {};
  try {
    const parsed = JSON.parse(customData);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

/**
 * Merge a patch into customData, preserving every unrelated key
 * (e.g. DSS referral data, extractor fields). Returns the JSON string
 * to persist.
 */
export function mergeCustomData(
  customData: string | null | undefined,
  patch: Record<string, unknown>,
): string {
  return JSON.stringify({ ...parseCustomData(customData), ...patch });
}

/**
 * Read a lead's attribution back: stored `capture` record first, then a
 * reconstruction from the legacy Lead columns (source + meta* fields) so
 * leads captured before this slice still appear on the scoreboard.
 */
export function readAttribution(lead: {
  source?: string | null;
  createdAt?: Date | string | null;
  metaPageId?: string | null;
  metaPageName?: string | null;
  metaCampaignId?: string | null;
  metaCampaignName?: string | null;
  metaAdSetId?: string | null;
  metaAdSetName?: string | null;
  metaAdId?: string | null;
  metaAdName?: string | null;
  metaFormId?: string | null;
  metaFormName?: string | null;
  qualificationData?: { customData?: string | null } | null;
}): CaptureAttribution {
  const stored = parseCustomData(lead.qualificationData?.customData).capture;
  if (stored && typeof stored === 'object') {
    const s = stored as Partial<CaptureAttribution>;
    if (s.channel && (CAPTURE_CHANNELS as readonly string[]).includes(s.channel)) {
      return {
        ...normalizeAttribution({ source: s.channel, capturedAt: s.capturedAt || lead.createdAt }),
        ...s,
        channel: s.channel,
        sourceLabel: s.channel,
      } as CaptureAttribution;
    }
  }
  return normalizeAttribution({
    source: lead.source,
    campaignId: lead.metaCampaignId,
    campaignName: lead.metaCampaignName,
    adSetId: lead.metaAdSetId,
    adSetName: lead.metaAdSetName,
    adId: lead.metaAdId,
    adName: lead.metaAdName,
    formId: lead.metaFormId,
    formName: lead.metaFormName,
    pageId: lead.metaPageId,
    pageName: lead.metaPageName,
    capturedAt: lead.createdAt,
  });
}
