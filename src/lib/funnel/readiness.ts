/**
 * Funnel readiness — one truthful checklist for a tenant going live
 * (30 Dec 2026). "Connected" is not "working": a workspace can have
 * Meta + WhatsApp stored while every outbound send silently dry-runs
 * (WHATSAPP_LIVE_DISPATCH_ENABLED off), no approved template exists
 * for outside-24h reminders, or the WABA is not subscribed so inbound
 * never arrives. The Settings health monitor and the WhatsApp status
 * API both compute from this single definition; nothing may claim
 * operational unless every required item passes.
 */
export interface FunnelReadinessInput {
  metaConnected: boolean;
  whatsappConnected: boolean;
  liveDispatchEnabled: boolean;
  approvedTemplateCount: number | null;
  wabaSubscribed: boolean | null;
  webhookConfigured: boolean;
}

export interface ReadinessItem {
  key: string;
  label: string;
  ok: boolean | null;
  fix: string;
}

export function funnelReadiness(input: FunnelReadinessInput): {
  items: ReadinessItem[];
  ready: boolean;
  blockers: string[];
} {
  const items: ReadinessItem[] = [
    { key: 'meta', label: 'Meta Page / Lead Ads connected', ok: input.metaConnected,
      fix: 'Settings → Integrations → connect Meta (client-owned Page/ad account).' },
    { key: 'whatsapp', label: 'Own WhatsApp Business number connected', ok: input.whatsappConnected,
      fix: 'Settings → Workspace → WhatsApp Connection: connect this workspace’s own number/token.' },
    { key: 'dispatch', label: 'Live WhatsApp dispatch enabled (not dry-run)', ok: input.liveDispatchEnabled,
      fix: 'Vercel → CloseCraft → Environment Variables: WHATSAPP_LIVE_DISPATCH_ENABLED=true (Production), then redeploy. Until then sends are logged, not delivered.' },
    { key: 'template', label: 'At least one APPROVED WhatsApp template (reminders / outside 24h)',
      ok: input.approvedTemplateCount === null ? null : input.approvedTemplateCount > 0,
      fix: 'Settings → WhatsApp templates: register/sync a reminder template and wait for Meta APPROVED on the connected WABA.' },
    { key: 'subscribed', label: 'WABA subscribed to the app (inbound reaches inbox)', ok: input.wabaSubscribed,
      fix: 'Settings → WhatsApp → Verify Webhook / live check; re-subscribe the WABA in Meta if it reports not subscribed.' },
    { key: 'webhook', label: 'Webhook verify token + app secret configured', ok: input.webhookConfigured,
      fix: 'Set WHATSAPP_VERIFY_TOKEN (or FACEBOOK_VERIFY_TOKEN) and WHATSAPP_APP_SECRET (or META_APP_SECRET) in Vercel Production, then redeploy. Never create ENCRYPTION_KEY.' },
  ];
  const blockers = items.filter((i) => i.ok !== true).map((i) => `${i.label} — ${i.fix}`);
  return { items, ready: blockers.length === 0, blockers };
}

export function webhookConfiguredFromEnv(env: Record<string, string | undefined>): boolean {
  const token = env.WHATSAPP_VERIFY_TOKEN || env.FACEBOOK_VERIFY_TOKEN || env.META_VERIFY_TOKEN;
  const secret = env.WHATSAPP_APP_SECRET || env.META_APP_SECRET;
  return Boolean(token && secret);
}
