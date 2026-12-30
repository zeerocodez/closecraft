/**
 * WhatsApp approved-template registry.
 *
 * Meta policy: outside the 24-hour customer service window a business
 * may only initiate a WhatsApp conversation with a template Meta has
 * approved for that WhatsApp Business Account (WABA). This module is
 * the registry of those templates per workspace + WABA, and the only
 * source the Lead Recovery Agent may draw an out-of-window touch from.
 *
 * Failure isolation: production does not auto-apply migrations, so
 * until Emmanuel runs the registry SQL the table may not exist. Every
 * read used on a send path degrades to "no approved template" (the
 * agent falls back to email / visible failure exactly as before), and
 * the admin API reports `setupRequired` instead of a 500. A template
 * whose approval cannot be verified is never sent — fail closed on
 * sending, fail soft on everything else.
 */

export const WHATSAPP_TEMPLATE_CATEGORIES = ['MARKETING', 'UTILITY', 'AUTHENTICATION'] as const;
export const WHATSAPP_TEMPLATE_STATUSES = ['APPROVED', 'PENDING', 'REJECTED'] as const;
export const WHATSAPP_TEMPLATE_PURPOSES = ['LEAD_RECOVERY', 'APPOINTMENT_REMINDER', 'GENERAL'] as const;

/**
 * Body-parameter keys the Lead Recovery Agent knows how to fill from
 * records it already holds. A template using any other key is valid in
 * the registry (for future/manual use) but the agent will not select
 * it — it never guesses a parameter value.
 */
export const AGENT_BODY_PARAM_KEYS = ['lead_first_name', 'lead_name', 'business_name'] as const;

export type WhatsAppTemplateCategory = (typeof WHATSAPP_TEMPLATE_CATEGORIES)[number];
export type WhatsAppTemplateStatus = (typeof WHATSAPP_TEMPLATE_STATUSES)[number];
export type WhatsAppTemplatePurpose = (typeof WHATSAPP_TEMPLATE_PURPOSES)[number];

export interface WhatsAppTemplateRecord {
  id: string;
  organizationId: string;
  wabaId: string;
  name: string;
  language: string;
  category: string;
  status: string;
  purpose: string;
  bodyText: string | null;
  bodyParams: unknown;
  metaTemplateId?: string | null;
  rawMetaStatus?: string | null;
  rejectionReason?: string | null;
  syncSource?: string | null;
  lastSyncedAt?: Date | string | null;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}

export interface WhatsAppTemplateInput {
  wabaId: string;
  name: string;
  language: string;
  category: WhatsAppTemplateCategory;
  status: WhatsAppTemplateStatus;
  purpose: WhatsAppTemplatePurpose;
  bodyText: string | null;
  bodyParams: { key: string }[];
}

/** Structural db surface — the subset of Prisma this module uses. */
export type WhatsAppTemplateDb = {
  whatsAppTemplate: {
    findMany: (args: any) => Promise<any[]>;
    findFirst: (args: any) => Promise<any>;
    create: (args: any) => Promise<any>;
    update: (args: any) => Promise<any>;
    deleteMany: (args: any) => Promise<{ count: number }>;
  };
};

// ---------------------------------------------------------------------------
// Validation / normalisation (pure)
// ---------------------------------------------------------------------------

const NAME_RE = /^[a-z0-9_]{1,512}$/;
const LANGUAGE_RE = /^[a-z]{2,3}(_[A-Z]{2})?$/;
const WABA_RE = /^\d{5,25}$/;
const PARAM_KEY_RE = /^[a-z][a-z0-9_]{0,63}$/;

/** Ordered {{1}}, {{2}}… placeholder numbers appearing in a body text. */
export function templatePlaceholders(bodyText: string | null | undefined): number[] {
  if (!bodyText) return [];
  const found: number[] = [];
  for (const m of String(bodyText).matchAll(/\{\{\s*(\d+)\s*\}\}/g)) {
    found.push(Number(m[1]));
  }
  return found;
}

/** Normalise stored/entered body params to an ordered list of keys. */
export function bodyParamKeys(bodyParams: unknown): string[] {
  if (!Array.isArray(bodyParams)) return [];
  const keys: string[] = [];
  for (const entry of bodyParams) {
    if (typeof entry === 'string') keys.push(entry.trim());
    else if (entry && typeof entry === 'object' && typeof (entry as any).key === 'string') {
      keys.push((entry as any).key.trim());
    } else {
      keys.push('');
    }
  }
  return keys;
}

export function validateTemplateInput(
  raw: Record<string, unknown>
): { ok: true; value: WhatsAppTemplateInput } | { ok: false; error: string } {
  const wabaId = String(raw.wabaId ?? '').trim();
  if (!WABA_RE.test(wabaId)) {
    return { ok: false, error: 'Enter the WhatsApp Business Account (WABA) ID this template belongs to (digits only).' };
  }
  const name = String(raw.name ?? '').trim();
  if (!NAME_RE.test(name)) {
    return { ok: false, error: 'Template name must be the exact Meta name: lowercase letters, digits and underscores only.' };
  }
  const language = String(raw.language ?? '').trim();
  if (!LANGUAGE_RE.test(language)) {
    return { ok: false, error: 'Language must be a Meta language code such as en or en_US.' };
  }
  const category = String(raw.category ?? '').trim().toUpperCase();
  if (!(WHATSAPP_TEMPLATE_CATEGORIES as readonly string[]).includes(category)) {
    return { ok: false, error: `Category must be one of ${WHATSAPP_TEMPLATE_CATEGORIES.join(', ')}.` };
  }
  const status = String(raw.status ?? 'PENDING').trim().toUpperCase();
  if (!(WHATSAPP_TEMPLATE_STATUSES as readonly string[]).includes(status)) {
    return { ok: false, error: `Status must be one of ${WHATSAPP_TEMPLATE_STATUSES.join(', ')}.` };
  }
  const purpose = String(raw.purpose ?? 'GENERAL').trim().toUpperCase();
  if (!(WHATSAPP_TEMPLATE_PURPOSES as readonly string[]).includes(purpose)) {
    return { ok: false, error: `Purpose must be one of ${WHATSAPP_TEMPLATE_PURPOSES.join(', ')}.` };
  }
  const bodyTextRaw = raw.bodyText == null ? '' : String(raw.bodyText).trim();
  const bodyText = bodyTextRaw ? bodyTextRaw : null;
  if (bodyText && bodyText.length > 1024) {
    return { ok: false, error: 'Body text is limited to 1,024 characters (Meta template body limit).' };
  }

  let keys: string[];
  if (typeof raw.bodyParams === 'string') {
    keys = raw.bodyParams.split(',').map((k) => k.trim()).filter(Boolean);
  } else {
    keys = bodyParamKeys(raw.bodyParams);
  }
  if (keys.length > 10) {
    return { ok: false, error: 'A template body may declare at most 10 parameters here.' };
  }
  for (const key of keys) {
    if (!PARAM_KEY_RE.test(key)) {
      return { ok: false, error: `Body parameter key "${key}" must be lowercase snake_case (e.g. lead_first_name).` };
    }
  }

  if (bodyText) {
    const placeholders = templatePlaceholders(bodyText);
    const expected = keys.map((_, i) => i + 1);
    const uniqueSorted = [...new Set(placeholders)].sort((a, b) => a - b);
    if (JSON.stringify(uniqueSorted) !== JSON.stringify(expected)) {
      return {
        ok: false,
        error:
          `Body text placeholders (${uniqueSorted.map((n) => `{{${n}}}`).join(', ') || 'none'}) must match the ` +
          `${keys.length} declared body parameter(s) in order ({{1}}…{{${keys.length}}}).`,
      };
    }
  } else if (keys.length > 0 && purpose === 'LEAD_RECOVERY') {
    return {
      ok: false,
      error: 'A Lead Recovery template needs its body text, so the approver sees exactly what the prospect will receive.',
    };
  }

  return {
    ok: true,
    value: {
      wabaId,
      name,
      language,
      category: category as WhatsAppTemplateCategory,
      status: status as WhatsAppTemplateStatus,
      purpose: purpose as WhatsAppTemplatePurpose,
      bodyText,
      bodyParams: keys.map((key) => ({ key })),
    },
  };
}

// ---------------------------------------------------------------------------
// Rendering / agent resolution (pure)
// ---------------------------------------------------------------------------

export function renderTemplateBody(bodyText: string, values: string[]): string {
  return String(bodyText).replace(/\{\{\s*(\d+)\s*\}\}/g, (_m, n) => values[Number(n) - 1] ?? '');
}

export interface ResolvedAgentTemplate {
  template: WhatsAppTemplateRecord;
  paramKeys: string[];
  paramValues: string[];
  renderedText: string;
}

/**
 * Decide whether the agent may use this template for this lead, and if
 * so produce the exact parameter values + rendered text the human
 * approver will see. Returns null (template skipped, never guessed)
 * when: not APPROVED, no body text, placeholder/parameter mismatch, or
 * a parameter key the agent cannot fill from its own records.
 */
export function resolveTemplateForLead(
  template: WhatsAppTemplateRecord,
  context: { leadName: string; businessName: string }
): ResolvedAgentTemplate | null {
  if (!template || template.status !== 'APPROVED') return null;
  if (!template.bodyText || !String(template.bodyText).trim()) return null;
  const keys = bodyParamKeys(template.bodyParams);
  const placeholders = [...new Set(templatePlaceholders(template.bodyText))].sort((a, b) => a - b);
  if (JSON.stringify(placeholders) !== JSON.stringify(keys.map((_, i) => i + 1))) return null;

  const firstName = String(context.leadName || '').trim().split(/\s+/)[0] || '';
  const values: string[] = [];
  for (const key of keys) {
    if (key === 'lead_first_name') values.push(/^[A-Za-z][A-Za-z'-]*$/.test(firstName) ? firstName : 'there');
    else if (key === 'lead_name') values.push(String(context.leadName || '').trim() || 'there');
    else if (key === 'business_name') values.push(String(context.businessName || '').trim() || 'our team');
    else return null; // unknown key — the agent never invents a value
  }
  if (values.some((v) => !v.trim())) return null;
  return {
    template,
    paramKeys: keys,
    paramValues: values,
    renderedText: renderTemplateBody(template.bodyText, values),
  };
}

/** Meta Cloud API template components for a body-only template send. */
export function buildTemplateComponents(paramValues: string[]): any[] {
  if (!paramValues.length) return [];
  return [
    {
      type: 'body',
      parameters: paramValues.map((text) => ({ type: 'text', text })),
    },
  ];
}

// ---------------------------------------------------------------------------
// Meta status mapping / sync payload parsing (pure)
// ---------------------------------------------------------------------------

/**
 * Registry keeps the three statuses the product reasons about. Meta's
 * wider set maps honestly: only APPROVED is sendable; REJECTED stays
 * REJECTED; everything else (PENDING, IN_APPEAL, PAUSED, DISABLED,
 * PENDING_DELETION…) is not approved and not a fresh rejection, so it
 * lands in PENDING with the raw Meta status preserved on the record.
 * PAUSED/DISABLED templates must never send — PENDING guarantees that.
 */
export function mapMetaTemplateStatus(rawStatus: unknown): WhatsAppTemplateStatus {
  const raw = String(rawStatus ?? '').trim().toUpperCase();
  if (raw === 'APPROVED') return 'APPROVED';
  if (raw === 'REJECTED') return 'REJECTED';
  return 'PENDING';
}

export interface ParsedMetaTemplate {
  metaTemplateId: string | null;
  name: string;
  language: string;
  category: string;
  status: WhatsAppTemplateStatus;
  rawMetaStatus: string;
  bodyText: string | null;
  /** Parameter count from placeholders / Meta's example values. */
  paramCount: number;
  rejectionReason: string | null;
}

export function parseMetaMessageTemplate(raw: any): ParsedMetaTemplate | null {
  if (!raw || typeof raw !== 'object') return null;
  const name = String(raw.name ?? '').trim();
  const language = String(raw.language ?? '').trim();
  if (!NAME_RE.test(name) || !LANGUAGE_RE.test(language)) return null;
  const categoryRaw = String(raw.category ?? '').trim().toUpperCase();
  const category = (WHATSAPP_TEMPLATE_CATEGORIES as readonly string[]).includes(categoryRaw)
    ? categoryRaw
    : 'UTILITY';

  let bodyText: string | null = null;
  let exampleCount = 0;
  for (const component of Array.isArray(raw.components) ? raw.components : []) {
    if (String(component?.type ?? '').toUpperCase() === 'BODY') {
      bodyText = typeof component.text === 'string' && component.text.trim() ? component.text.trim() : null;
      const example = component.example?.body_text;
      if (Array.isArray(example) && Array.isArray(example[0])) exampleCount = example[0].length;
    }
  }
  const placeholderCount = bodyText ? new Set(templatePlaceholders(bodyText)).size : 0;

  return {
    metaTemplateId: raw.id != null ? String(raw.id) : null,
    name,
    language,
    category,
    status: mapMetaTemplateStatus(raw.status),
    rawMetaStatus: String(raw.status ?? '').trim().toUpperCase() || 'UNKNOWN',
    bodyText,
    paramCount: Math.max(placeholderCount, exampleCount),
    rejectionReason:
      typeof raw.rejected_reason === 'string' && raw.rejected_reason.trim() && raw.rejected_reason !== 'NONE'
        ? raw.rejected_reason.trim()
        : null,
  };
}

// ---------------------------------------------------------------------------
// Missing-table detection (migration not yet applied in production)
// ---------------------------------------------------------------------------

export function isRegistryTableMissing(err: unknown): boolean {
  const e = err as any;
  if (!e) return false;
  if (e.code === 'P2021') return true; // Prisma: table does not exist
  const message = String(e.message ?? e);
  return /WhatsAppTemplate/.test(message) && /(does not exist|doesn't exist|not exist|undefined table)/i.test(message);
}

// ---------------------------------------------------------------------------
// Registry reads used on send paths — failure-isolated, fail closed
// ---------------------------------------------------------------------------

/**
 * APPROVED Lead Recovery templates registered for this workspace AND
 * the WABA its connected number belongs to. No WABA on the workspace
 * means no template can be matched to the sending account, so the
 * answer is honestly "none". Any registry failure (including the
 * table not existing yet) also answers "none" — the agent then uses
 * its pre-registry behaviour (email fallback / visible failure).
 */
export async function findApprovedLeadRecoveryTemplates(
  db: WhatsAppTemplateDb,
  organizationId: string,
  wabaId: string | null | undefined
): Promise<WhatsAppTemplateRecord[]> {
  if (!organizationId || !wabaId) return [];
  try {
    const rows = await db.whatsAppTemplate.findMany({
      where: {
        organizationId,
        wabaId: String(wabaId),
        status: 'APPROVED',
        purpose: 'LEAD_RECOVERY',
      },
      orderBy: { createdAt: 'asc' },
    });
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

/**
 * Re-verify at send time that the exact template a human approved is
 * still APPROVED in the registry for this workspace + WABA. A template
 * rejected, paused, deleted or re-pointed after approval must not
 * send. Any failure to verify answers false.
 */
export async function verifyApprovedTemplate(
  db: WhatsAppTemplateDb,
  params: { organizationId: string; templateId: string; wabaId: string | null | undefined }
): Promise<boolean> {
  if (!params.organizationId || !params.templateId || !params.wabaId) return false;
  try {
    const row = await db.whatsAppTemplate.findFirst({
      where: {
        id: params.templateId,
        organizationId: params.organizationId,
        wabaId: String(params.wabaId),
        status: 'APPROVED',
      },
    });
    return !!row;
  } catch {
    return false;
  }
}

/**
 * Sender-level check: a template send by name must match an APPROVED
 * registry entry for the workspace (and its WABA, when known). Used by
 * sendWhatsAppMessage as defence in depth behind the agent's check.
 */
export async function isTemplateSendApproved(
  db: WhatsAppTemplateDb,
  params: {
    organizationId: string;
    wabaId: string | null | undefined;
    templateName: string;
    templateLanguage: string;
  }
): Promise<boolean> {
  if (!params.organizationId || !params.templateName) return false;
  try {
    const row = await db.whatsAppTemplate.findFirst({
      where: {
        organizationId: params.organizationId,
        name: params.templateName,
        language: params.templateLanguage,
        status: 'APPROVED',
        ...(params.wabaId ? { wabaId: String(params.wabaId) } : {}),
      },
    });
    return !!row;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Admin list + Meta sync
// ---------------------------------------------------------------------------

export async function listTemplates(
  db: WhatsAppTemplateDb,
  organizationId: string
): Promise<{ templates: WhatsAppTemplateRecord[]; setupRequired: boolean }> {
  try {
    const templates = await db.whatsAppTemplate.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'asc' },
    });
    return { templates: Array.isArray(templates) ? templates : [], setupRequired: false };
  } catch (err) {
    if (isRegistryTableMissing(err)) return { templates: [], setupRequired: true };
    throw err;
  }
}

export interface TemplateSyncResult {
  setupRequired: boolean;
  fetched: number;
  created: number;
  updated: number;
  approved: number;
  pending: number;
  rejected: number;
}

/**
 * Pull the WABA's message templates from Meta and upsert them into the
 * registry. Meta is the source of truth for name/language/category/
 * status/body; the admin's purpose and body-parameter keys are local
 * decisions and are preserved across syncs (keys only while the
 * parameter count still matches). Newly synced templates arrive as
 * purpose GENERAL with placeholder keys (param_1…) — an admin must set
 * purpose LEAD_RECOVERY and real parameter keys before the agent will
 * use one. Nothing is deleted by a sync: a template Meta no longer
 * lists stays visible for the admin to remove deliberately.
 */
export async function syncTemplatesFromMeta(
  db: WhatsAppTemplateDb,
  params: {
    organizationId: string;
    wabaId: string;
    accessToken: string;
    graphVersion?: string;
    fetchFn?: typeof fetch;
    now?: () => Date;
  }
): Promise<TemplateSyncResult> {
  const fetchFn = params.fetchFn ?? fetch;
  const version = params.graphVersion || process.env.META_GRAPH_API_VERSION || 'v21.0';
  const now = params.now ?? (() => new Date());

  // Probe the table first so a missing migration reports setupRequired
  // before any Meta call is made.
  try {
    await db.whatsAppTemplate.findMany({ where: { organizationId: params.organizationId }, take: 1 });
  } catch (err) {
    if (isRegistryTableMissing(err)) {
      return { setupRequired: true, fetched: 0, created: 0, updated: 0, approved: 0, pending: 0, rejected: 0 };
    }
    throw err;
  }

  const parsed: ParsedMetaTemplate[] = [];
  let url: string | null =
    `https://graph.facebook.com/${version}/${encodeURIComponent(params.wabaId)}/message_templates` +
    `?fields=id,name,language,category,status,components,rejected_reason&limit=100`;
  for (let page = 0; url && page < 5; page++) {
    const res = await fetchFn(url, {
      headers: { Authorization: `Bearer ${params.accessToken}`, Accept: 'application/json' },
    });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        data?.error?.message ||
          `Meta refused the template list for this WhatsApp Business Account (HTTP ${res.status}). ` +
            'The token needs the whatsapp_business_management permission for this account.'
      );
    }
    for (const raw of Array.isArray(data.data) ? data.data : []) {
      const one = parseMetaMessageTemplate(raw);
      if (one) parsed.push(one);
    }
    url = typeof data?.paging?.next === 'string' ? data.paging.next : null;
  }

  const result: TemplateSyncResult = {
    setupRequired: false,
    fetched: parsed.length,
    created: 0,
    updated: 0,
    approved: 0,
    pending: 0,
    rejected: 0,
  };

  for (const tpl of parsed) {
    if (tpl.status === 'APPROVED') result.approved++;
    else if (tpl.status === 'REJECTED') result.rejected++;
    else result.pending++;

    const existing = await db.whatsAppTemplate.findFirst({
      where: {
        organizationId: params.organizationId,
        wabaId: params.wabaId,
        name: tpl.name,
        language: tpl.language,
      },
    });
    const existingKeys = existing ? bodyParamKeys(existing.bodyParams) : [];
    const bodyParams =
      existing && existingKeys.length === tpl.paramCount
        ? existingKeys.map((key) => ({ key }))
        : Array.from({ length: tpl.paramCount }, (_, i) => ({ key: `param_${i + 1}` }));

    const data = {
      category: tpl.category,
      status: tpl.status,
      rawMetaStatus: tpl.rawMetaStatus,
      bodyText: tpl.bodyText,
      bodyParams,
      metaTemplateId: tpl.metaTemplateId,
      rejectionReason: tpl.rejectionReason,
      syncSource: 'META',
      lastSyncedAt: now(),
    };
    if (existing) {
      await db.whatsAppTemplate.update({ where: { id: existing.id }, data });
      result.updated++;
    } else {
      await db.whatsAppTemplate.create({
        data: {
          organizationId: params.organizationId,
          wabaId: params.wabaId,
          name: tpl.name,
          language: tpl.language,
          purpose: 'GENERAL',
          ...data,
        },
      });
      result.created++;
    }
  }
  return result;
}
