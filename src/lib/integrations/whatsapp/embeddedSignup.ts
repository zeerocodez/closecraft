/**
 * WhatsApp Embedded Signup (Meta's hosted onboarding popup).
 *
 * Clients do not have a WABA ID, a Phone Number ID or a system-user token —
 * they have a WhatsApp number. Embedded Signup is Meta's supported flow for
 * that reality: the client logs in with Facebook inside CloseCraft, picks or
 * creates their Business Portfolio, WhatsApp Business Account and phone
 * number in Meta's wizard, and approves access. Meta returns two separate
 * channels to the page:
 *   1. a short-lived authorization `code` via the FB.login callback, and
 *   2. a WA_EMBEDDED_SIGNUP postMessage carrying the selected asset IDs.
 * The server exchanges the code (app secret never reaches the browser) for a
 * Business Integration System User token scoped to the client's assets, then
 * subscribes the WABA to this app (webhook delivery) and registers the
 * number for Cloud API sending.
 *
 * Prerequisites owned by CloseCraft, not the client (see
 * docs/WHATSAPP_EMBEDDED_SIGNUP_SETUP.md): a Facebook Login for Business
 * configuration with the WhatsApp Embedded Signup variation (its ID is
 * WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID), Advanced Access for
 * whatsapp_business_management + whatsapp_business_messaging (+
 * public_profile) via App Review, a verified business portfolio, and the
 * production domain in Allowed Domains / Valid OAuth Redirect URIs.
 * Until the config ID is set the UI keeps the manual ID/token form as the
 * fallback and says plainly that Facebook connect is not switched on yet.
 */
import { META_GRAPH_VERSION, getMetaConfig } from '@/lib/integrations/meta/client';

const GRAPH_BASE = `https://graph.facebook.com/${META_GRAPH_VERSION}`;

export interface EmbeddedSignupPublicConfig {
  /** True only when the popup can actually launch (app ID + config ID). */
  available: boolean;
  /** Public Meta app ID for FB.init — not a secret. */
  appId: string | null;
  /** Facebook Login for Business configuration ID — not a secret. */
  configId: string | null;
  graphVersion: string;
  /** Env var names still missing, for the operator hint in Settings. */
  missing: string[];
}

export function getEmbeddedSignupPublicConfig(
  env: Record<string, string | undefined> = process.env,
): EmbeddedSignupPublicConfig {
  const appId = (env.META_APP_ID || env.FACEBOOK_APP_ID || '').trim();
  const configId = (
    env.WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID ||
    env.META_WHATSAPP_CONFIG_ID ||
    ''
  ).trim();
  const missing: string[] = [];
  if (!/^\d{6,25}$/.test(appId)) missing.push('META_APP_ID');
  if (!/^\d{6,25}$/.test(configId)) missing.push('WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID');
  return {
    available: missing.length === 0,
    appId: /^\d{6,25}$/.test(appId) ? appId : null,
    configId: /^\d{6,25}$/.test(configId) ? configId : null,
    graphVersion: META_GRAPH_VERSION,
    missing,
  };
}

export interface EmbeddedSignupSessionInfo {
  wabaId: string | null;
  phoneNumberId: string | null;
  businessId: string | null;
  /** FINISH | FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING | FINISH_ONLY_WABA | CANCEL | ERROR */
  event: string;
}

/**
 * Parses one WA_EMBEDDED_SIGNUP postMessage payload. Returns null for
 * anything that is not a well-formed Embedded Signup event. The caller must
 * still check event.origin is a facebook.com origin before trusting IDs —
 * and the server re-validates every ID against the exchanged token, so a
 * forged message can at worst point at assets the token cannot access.
 */
export function parseEmbeddedSignupMessage(raw: unknown): EmbeddedSignupSessionInfo | null {
  let data: any = raw;
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!data || data.type !== 'WA_EMBEDDED_SIGNUP') return null;
  const digits = (value: unknown): string | null => {
    const text = String(value ?? '').trim();
    return /^\d{5,25}$/.test(text) ? text : null;
  };
  const payload = data.data || {};
  // v5 session info renames waba_id to messaging_account_ids (same IDs).
  const messagingIds = Array.isArray(payload.messaging_account_ids)
    ? payload.messaging_account_ids
    : [];
  return {
    wabaId: digits(payload.waba_id) || digits(messagingIds[0]),
    phoneNumberId: digits(payload.phone_number_id),
    businessId: digits(payload.business_id),
    event: String(data.event || '').toUpperCase(),
  };
}

export function isEmbeddedSignupFinish(event: string): boolean {
  return (
    event === 'FINISH' ||
    event === 'FINISH_ONLY_WABA' ||
    event === 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING'
  );
}

/**
 * Exchanges the single-use Embedded Signup authorization code for the
 * client's Business Integration System User token. Server-side only: this
 * call needs the app secret. Codes are short-lived and single-use — a
 * failed exchange is terminal, the client restarts the popup.
 */
export async function exchangeEmbeddedSignupCode(code: string): Promise<{ accessToken: string }> {
  const { appId, appSecret } = getMetaConfig();
  if (!appId || !appSecret) {
    throw new Error('Meta app credentials are not configured on the server (META_APP_ID / META_APP_SECRET).');
  }
  const url =
    `${GRAPH_BASE}/oauth/access_token?` +
    new URLSearchParams({ client_id: appId, client_secret: appSecret, code }).toString();
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error(
      data?.error?.message ||
        `Meta rejected the Embedded Signup code (HTTP ${res.status}). The code may have expired — connect again.`,
    );
  }
  return { accessToken: String(data.access_token) };
}

/**
 * Reads the token's granular scopes via debug_token and returns the WABA IDs
 * the client actually granted. This is the ground truth when the
 * postMessage channel raced or omitted IDs (common in the WhatsApp Business
 * app / coexistence branch), and the check that a supplied WABA ID is one
 * the token may really manage.
 */
export async function fetchGrantedWabaIds(accessToken: string): Promise<string[]> {
  const { appId, appSecret } = getMetaConfig();
  if (!appId || !appSecret) return [];
  const url =
    `${GRAPH_BASE}/debug_token?` +
    new URLSearchParams({ input_token: accessToken }).toString();
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${appId}|${appSecret}` },
    });
  } catch {
    return [];
  }
  if (!res.ok) return [];
  const data = await res.json().catch(() => ({}));
  const granular = Array.isArray(data?.data?.granular_scopes) ? data.data.granular_scopes : [];
  const ids = new Set<string>();
  for (const scope of granular) {
    if (
      scope?.scope === 'whatsapp_business_management' ||
      scope?.scope === 'whatsapp_business_messaging'
    ) {
      for (const target of Array.isArray(scope.target_ids) ? scope.target_ids : []) {
        const id = String(target).trim();
        if (/^\d{5,25}$/.test(id)) ids.add(id);
      }
    }
  }
  return [...ids];
}

export interface WabaPhoneNumber {
  id: string;
  displayPhoneNumber?: string;
  verifiedName?: string;
  status?: string;
}

/** Lists the phone numbers on a WABA the token can access. */
export async function listWabaPhoneNumbers(
  wabaId: string,
  accessToken: string,
): Promise<WabaPhoneNumber[]> {
  const url =
    `${GRAPH_BASE}/${encodeURIComponent(wabaId)}/phone_numbers?` +
    new URLSearchParams({
      fields: 'id,display_phone_number,verified_name,status',
      limit: '100',
      access_token: accessToken,
    }).toString();
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !Array.isArray(data.data)) {
    throw new Error(
      data?.error?.message ||
        `Meta could not list the phone numbers on that WhatsApp Business Account (HTTP ${res.status}).`,
    );
  }
  return data.data.map((n: any) => ({
    id: String(n.id),
    displayPhoneNumber: n.display_phone_number,
    verifiedName: n.verified_name,
    status: n.status,
  }));
}

export interface ResolvedEmbeddedSignupAssets {
  wabaId: string;
  phoneNumberId: string;
}

/**
 * Resolves the WABA + phone number to connect from the two return channels,
 * validating against what the token was actually granted:
 * - a supplied WABA must be in the granted set when Meta reported one;
 * - a missing WABA falls back to the single granted WABA;
 * - a missing phone number ID (coexistence branch) falls back to the
 *   WABA's number list, but only when exactly one number exists — picking
 *   between several numbers is the client's choice, never a guess.
 */
export async function resolveEmbeddedSignupAssets(params: {
  accessToken: string;
  wabaId?: string | null;
  phoneNumberId?: string | null;
}): Promise<ResolvedEmbeddedSignupAssets> {
  const granted = await fetchGrantedWabaIds(params.accessToken);
  let wabaId = params.wabaId || null;
  if (wabaId && granted.length > 0 && !granted.includes(wabaId)) {
    throw new Error(
      'The WhatsApp Business Account selected in the Facebook popup is not among the accounts granted to CloseCraft. Connect again and approve access for that account.',
    );
  }
  if (!wabaId) {
    if (granted.length === 1) {
      wabaId = granted[0];
    } else if (granted.length > 1) {
      throw new Error(
        'Several WhatsApp Business Accounts were granted and Meta did not say which one to connect. Connect again and select one account.',
      );
    } else {
      throw new Error(
        'Meta did not return a WhatsApp Business Account for this connection. Connect again and complete every step of the Facebook popup.',
      );
    }
  }

  let phoneNumberId = params.phoneNumberId || null;
  if (!phoneNumberId) {
    const numbers = await listWabaPhoneNumbers(wabaId, params.accessToken);
    if (numbers.length === 1) {
      phoneNumberId = numbers[0].id;
    } else if (numbers.length > 1) {
      const list = numbers
        .map((n) => n.displayPhoneNumber || n.id)
        .join(', ');
      throw new Error(
        `That WhatsApp Business Account has several numbers (${list}) and Meta did not say which one you picked. Connect again and select the number inside the Facebook popup.`,
      );
    } else {
      throw new Error(
        'That WhatsApp Business Account has no phone number yet. Connect again and add your WhatsApp number inside the Facebook popup.',
      );
    }
  }
  return { wabaId, phoneNumberId };
}

export interface RegisterPhoneNumberResult {
  registered: boolean;
  /** Meta's error message when registration was refused. */
  error?: string;
  errorCode?: number;
  errorSubcode?: number;
}

/**
 * Registers the selected number for Cloud API sending. The PIN is the
 * number's two-step verification PIN: an existing PIN must match, a new one
 * is set by this call. A number already registered (e.g. coexistence with
 * the WhatsApp Business app) can refuse re-registration — callers check the
 * number's live status before treating that as failure.
 */
export async function registerWhatsAppPhoneNumber(
  phoneNumberId: string,
  accessToken: string,
  pin: string,
): Promise<RegisterPhoneNumberResult> {
  const url = `${GRAPH_BASE}/${encodeURIComponent(phoneNumberId)}/register`;
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', pin }),
    });
  } catch {
    return { registered: false, error: 'Could not reach Meta to register the phone number.' };
  }
  const data = await res.json().catch(() => ({}));
  if (res.ok && data?.success === true) return { registered: true };
  return {
    registered: false,
    error:
      data?.error?.message ||
      `Meta refused to register the phone number (HTTP ${res.status}).`,
    errorCode: data?.error?.code,
    errorSubcode: data?.error?.error_subcode,
  };
}
