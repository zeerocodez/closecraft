/**
 * Lead Recovery Agent (AG-1) — core service.
 *
 * Tier 3 (act-with-approval) ONLY: the agent drafts first responses and
 * follow-ups and queues them as RevenueActions for a human decision.
 * Nothing is sent without a human approving it in this build; approval
 * expiry means silence, never an auto-send (Agentic Platform Plan §5).
 *
 * Everything runs on the existing substrate — RevenueAction queue,
 * FollowUpTask timers, draftReply for drafting, sendWhatsAppMessage /
 * sendTransactionalEmail for sending, AI_OPS entitlement + metering as
 * the cost governor, AuditLog for the decision trail. No parallel
 * systems are created here.
 *
 * The service is dependency-injected (db + deps) in the repo's
 * acceptance-test style: production wiring lives in runtime.ts, tests
 * drive it with an in-memory fake db and fake senders.
 */

import {
  LEAD_RECOVERY_SOURCE,
  LEAD_RECOVERY_ACTION_TYPES,
  AGENT_TOUCH_TASK_TYPE,
  LEAD_RECOVERY_CADENCE,
  APPROVAL_EXPIRY_MS,
  SEND_HOURS,
  getWorkspaceTimezone,
} from './config';
import {
  resolveTemplateForLead,
  buildTemplateComponents,
  type WhatsAppTemplateRecord,
} from '../../whatsapp/templates';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface AgentActionPayload {
  agent: 'LEAD_RECOVERY';
  version: 1;
  /** 0 = first response; 1..3 = follow-ups; 4 = exhaustion check. */
  touchIndex: number;
  channel: 'WHATSAPP' | 'EMAIL' | null;
  state:
    | 'SCHEDULED'
    | 'AWAITING_APPROVAL'
    | 'APPROVED_WAITING_WINDOW'
    | 'SENT'
    | 'STOPPED';
  /** The agent's original draft. NEVER overwritten — a human edit is
   *  stored separately in finalText (repo rule: never erase the
   *  original AI decision when a human overrides it). */
  draftText: string | null;
  draftSource: 'AI' | 'FALLBACK' | 'TEMPLATE' | null;
  finalText?: string | null;
  edited?: boolean;
  decidedByUserId?: string | null;
  decidedAt?: string | null;
  expiresAt?: string | null;
  /** Idempotency key: one chain position = one possible send. */
  sendKey: string;
  followUpTaskId?: string | null;
  scheduledByActionId?: string | null;
  exhaustionCheck?: boolean;
  factCheck?: 'PASS' | 'BLOCKED_INVENTED_FACT';
  stopReason?: string | null;
  /**
   * Set when this touch is an out-of-24h WhatsApp template send: the
   * registry template the human is approving, with the exact body
   * parameter values that will be submitted to Meta. draftText holds
   * the rendered body, so the approver sees precisely what the
   * prospect receives. Template text cannot be edited at approval —
   * Meta sends the approved body + parameters, nothing else.
   */
  whatsappTemplate?: {
    id: string;
    name: string;
    language: string;
    category: string;
    wabaId: string;
    paramKeys: string[];
    paramValues: string[];
  } | null;
}

export interface LeadRecoveryDeps {
  now: () => Date;
  getAiSettings: (organizationId: string) => Promise<{ leadRecoveryAgent: boolean }>;
  /** Throws (EntitlementLimitError or Error) when the workspace may not
   *  spend on the given metered resource. */
  assertEntitlement: (organizationId: string, resource: 'AI_REQUESTS' | 'FOLLOW_UPS') => Promise<unknown>;
  recordUsage: (params: {
    organizationId: string;
    type: 'AI_QUALIFICATION' | 'AI_REQUEST' | 'FOLLOW_UP' | 'CAMPAIGN';
    units?: number;
    estimatedProviderCostUsd?: number;
  }) => Promise<void>;
  draftReply: (input: {
    businessName: string;
    leadName: string;
    leadSource?: string | null;
    aiAssessment?: string | null;
    nextStepsRecommendation?: string | null;
    nextAction?: string | null;
    purpose: 'REPLY' | 'FOLLOW_UP';
    messages: { senderType: string; content: string }[];
    tenantProfile?: import('@/lib/ai/tenantProfile').TenantResponseProfile | null;
  }) => Promise<{ draft: string; source: 'AI' | 'FALLBACK' }>;
  sendWhatsApp: (params: {
    organizationId: string;
    leadId: string;
    recipientPhone: string;
    text: string;
    senderType?: 'AI' | 'HUMAN';
    conversationId?: string;
    messageType?: 'text' | 'template';
    templateName?: string;
    templateLanguage?: string;
    templateComponents?: any[];
  }) => Promise<{ success: boolean; deliveryStatus: string; error?: string; dryRun?: boolean }>;
  /**
   * Approved-template registry lookups (optional so pre-registry
   * callers/tests keep the old behaviour: no registry = no
   * out-of-window WhatsApp). Production wiring supplies both.
   * findApprovedWhatsAppTemplates returns APPROVED + LEAD_RECOVERY
   * templates for the workspace's WABA, oldest first; it must answer
   * [] on any registry failure (including the table not existing).
   * verifyApprovedWhatsAppTemplate re-checks at send time that the
   * approved template is still APPROVED for that workspace + WABA.
   */
  findApprovedWhatsAppTemplates?: (
    organizationId: string,
    wabaId: string | null | undefined
  ) => Promise<WhatsAppTemplateRecord[]>;
  verifyApprovedWhatsAppTemplate?: (params: {
    organizationId: string;
    templateId: string;
    wabaId: string;
  }) => Promise<boolean>;
  sendEmail: (params: {
    to: string;
    subject: string;
    html: string;
    text?: string;
  }) => Promise<{ success: boolean; error?: unknown }>;
  getSubscriptionOperational: (organizationId: string) => Promise<boolean>;
}

/** Structural db surface — the subset of Prisma the service uses. */
export type LeadRecoveryDb = {
  lead: {
    findUnique: (args: any) => Promise<any>;
    update: (args: any) => Promise<any>;
  };
  organization: { findUnique: (args: any) => Promise<any> };
  revenueAction: {
    create: (args: any) => Promise<any>;
    findUnique: (args: any) => Promise<any>;
    findFirst: (args: any) => Promise<any>;
    findMany: (args: any) => Promise<any[]>;
    update: (args: any) => Promise<any>;
    updateMany: (args: any) => Promise<{ count: number }>;
    count: (args: any) => Promise<number>;
  };
  followUpTask: {
    create: (args: any) => Promise<any>;
    findMany: (args: any) => Promise<any[]>;
    update: (args: any) => Promise<any>;
    updateMany: (args: any) => Promise<{ count: number }>;
  };
  conversation: { findMany: (args: any) => Promise<any[]> };
  message: { findMany: (args: any) => Promise<any[]> };
  auditLog: { create: (args: any) => Promise<any>; count: (args: any) => Promise<number> };
};

const TERMINAL_LEAD_STATUSES = ['WON', 'LOST'];
const ACTIVE_ACTION_STATUSES = ['PENDING', 'QUEUED', 'EXECUTING', 'PAUSED'];
const SYNTHETIC_EMAIL_SUFFIX = '@inbound.whatsapp.internal';

// ---------------------------------------------------------------------------
// Pure helpers — send hours (workspace timezone)
// ---------------------------------------------------------------------------

function zonedParts(date: Date, timeZone: string) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const parts: Record<string, number> = {};
  for (const p of fmt.formatToParts(date)) {
    if (p.type !== 'literal') parts[p.type] = Number(p.value);
  }
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour % 24,
    minute: parts.minute,
    second: parts.second,
  };
}

/** Offset (ms) of the timezone's wall clock ahead of UTC at `date`. */
function tzOffsetMs(date: Date, timeZone: string): number {
  const p = zonedParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

function zonedTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string
): Date {
  let utc = Date.UTC(year, month - 1, day, hour, minute, 0);
  for (let i = 0; i < 3; i++) {
    const offset = tzOffsetMs(new Date(utc), timeZone);
    const next = Date.UTC(year, month - 1, day, hour, minute, 0) - offset;
    if (next === utc) break;
    utc = next;
  }
  return new Date(utc);
}

export function isWithinSendHours(date: Date, timeZone: string): boolean {
  const { hour } = zonedParts(date, timeZone);
  return hour >= SEND_HOURS.startHour && hour < SEND_HOURS.endHour;
}

/** The next moment sends may leave: `date` itself if inside the window,
 *  otherwise the next 08:00 in the workspace timezone. */
export function nextSendWindowStart(date: Date, timeZone: string): Date {
  if (isWithinSendHours(date, timeZone)) return date;
  const p = zonedParts(date, timeZone);
  if (p.hour < SEND_HOURS.startHour) {
    return zonedTimeToUtc(p.year, p.month, p.day, SEND_HOURS.startHour, 0, timeZone);
  }
  const nextDay = new Date(Date.UTC(p.year, p.month - 1, p.day + 1));
  return zonedTimeToUtc(
    nextDay.getUTCFullYear(),
    nextDay.getUTCMonth() + 1,
    nextDay.getUTCDate(),
    SEND_HOURS.startHour,
    0,
    timeZone
  );
}

// ---------------------------------------------------------------------------
// Pure helpers — invented-facts hard check (Plan §3 fence 6)
// ---------------------------------------------------------------------------

const MONEY_RE = /(?:₦|NGN|naira)\s*[\d][\d,]*(?:\.\d+)?/gi;
const PERCENT_RE = /\b\d+(?:\.\d+)?\s?%/g;
const FACT_WORDS_RE = /\b(discount|discounted|guarantee|guaranteed)\b/i;

function commercialTokens(text: string): string[] {
  const tokens: string[] = [];
  for (const m of text.matchAll(MONEY_RE)) tokens.push(`money:${m[0].replace(/[^\d]/g, '')}`);
  for (const m of text.matchAll(PERCENT_RE)) tokens.push(`pct:${m[0].replace(/[^\d.]/g, '')}`);
  return tokens;
}

/**
 * Returns commercial claims in `text` that do NOT appear anywhere in the
 * allowed corpus (the lead's own words, the workspace's stated facts).
 * An agent draft carrying one is blocked and replaced — the check is a
 * hard send-path gate, not a prompt hope.
 */
export function findInventedFacts(text: string, allowedCorpus: string[]): string[] {
  const corpus = allowedCorpus.filter(Boolean).join('\n');
  const allowed = new Set(commercialTokens(corpus));
  const invented = commercialTokens(text).filter((t) => !allowed.has(t));
  if (FACT_WORDS_RE.test(text) && !FACT_WORDS_RE.test(corpus)) {
    invented.push('word:discount/guarantee');
  }
  return [...new Set(invented)];
}

// ---------------------------------------------------------------------------
// Pure helpers — drafting
// ---------------------------------------------------------------------------

export function firstNameOf(name: string): string {
  const first = String(name || '').trim().split(/\s+/)[0] || '';
  return /^[A-Za-z][A-Za-z'-]*$/.test(first) ? first : '';
}

/** Template-led first response (§5.2.1): built only from the tenant's
 *  business name, the lead's name and the lead's own enquiry text. */
export function buildFirstResponseTemplate(params: {
  businessName: string;
  leadName: string;
  enquiryText?: string | null;
}): string {
  const first = firstNameOf(params.leadName);
  const greeting = first ? `Hello ${first},` : 'Hello,';
  const topic = String(params.enquiryText || '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!?]+$/, '')
    .slice(0, 140);
  const about = topic ? ` — we have your note: "${topic}"` : '';
  return (
    `${greeting} thank you for reaching out to ${params.businessName}${about}. ` +
    `We are reviewing your enquiry now. To point you to the right next step, could you share a little more about what you need?`
  );
}

export function buildFollowUpTemplate(params: {
  businessName: string;
  leadName: string;
  touchIndex: number;
}): string {
  const first = firstNameOf(params.leadName);
  const greeting = first ? `Hello ${first},` : 'Hello,';
  return (
    `${greeting} following up on your enquiry with ${params.businessName}. ` +
    `We would still like to help you take the next step — reply here whenever you are ready, or let us know if your plans have changed.`
  );
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function textToEmailHtml(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((para) => `<p>${escapeHtml(para).replace(/\n/g, '<br/>')}</p>`)
    .join('\n');
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

async function audit(
  db: LeadRecoveryDb,
  entry: {
    organizationId: string;
    leadId?: string | null;
    actorType: 'USER' | 'AI' | 'SYSTEM';
    actorId?: string | null;
    action: string;
    resourceId: string;
    reason?: string;
    metadata?: Record<string, unknown>;
  }
): Promise<void> {
  try {
    await db.auditLog.create({
      data: {
        organizationId: entry.organizationId,
        leadId: entry.leadId ?? undefined,
        actorType: entry.actorType,
        actorId: entry.actorId ?? undefined,
        action: entry.action,
        resourceType: 'RevenueAction',
        resourceId: entry.resourceId,
        reason: entry.reason,
        metadata: entry.metadata ? JSON.stringify(entry.metadata) : undefined,
      },
    });
  } catch {
    // Auditing must never break lead handling (house pattern).
  }
}

function payloadOf(action: any): AgentActionPayload {
  return (action?.payload || {}) as AgentActionPayload;
}

async function loadLead(db: LeadRecoveryDb, leadId: string) {
  return db.lead.findUnique({ where: { id: leadId } });
}

async function loadOrg(db: LeadRecoveryDb, organizationId: string) {
  return db.organization.findUnique({ where: { id: organizationId } });
}

/** All messages across the lead's conversations, oldest first. */
async function loadLeadMessages(db: LeadRecoveryDb, leadId: string) {
  const conversations = await db.conversation.findMany({ where: { leadId } });
  if (!conversations.length) return { conversations, messages: [] as any[] };
  const messages = await db.message.findMany({
    where: { conversationId: { in: conversations.map((c: any) => c.id) } },
    orderBy: { createdAt: 'asc' },
  });
  return { conversations, messages };
}

function isTerminalLead(lead: any): boolean {
  return (
    !lead ||
    TERMINAL_LEAD_STATUSES.includes(lead.status) ||
    lead.isArchived === true ||
    !!lead.mergedIntoLeadId
  );
}

export type ChainState =
  | { state: 'NONE' }
  | { state: 'ACTIVE'; actions: any[]; touchesSent: number }
  | { state: 'STOPPED'; actions: any[]; touchesSent: number; reason: string }
  | { state: 'RESTARTABLE'; actions: any[]; touchesSent: 0 };

export async function getLeadRecoveryChainState(
  db: LeadRecoveryDb,
  leadId: string
): Promise<ChainState> {
  const actions = await db.revenueAction.findMany({
    where: { leadId, source: LEAD_RECOVERY_SOURCE },
    orderBy: { createdAt: 'asc' },
  });
  const agentActions = actions.filter((a: any) =>
    [LEAD_RECOVERY_ACTION_TYPES.FIRST_RESPONSE, LEAD_RECOVERY_ACTION_TYPES.FOLLOW_UP].includes(a.type)
  );
  if (!agentActions.length) return { state: 'NONE' };

  const touchesSent = agentActions.filter((a: any) => a.status === 'COMPLETED').length;
  if (agentActions.some((a: any) => ACTIVE_ACTION_STATUSES.includes(a.status))) {
    return { state: 'ACTIVE', actions: agentActions, touchesSent };
  }
  if (touchesSent > 0) {
    return {
      state: 'STOPPED',
      actions: agentActions,
      touchesSent,
      reason: 'Agent touches were already sent for this lead; the chain does not restart.',
    };
  }
  const allSuperseded = agentActions.every(
    (a: any) =>
      a.status === 'CANCELLED' &&
      String(a.cancellationReason || '').startsWith('Superseded')
  );
  if (allSuperseded) return { state: 'RESTARTABLE', actions: agentActions, touchesSent: 0 };
  const last = agentActions[agentActions.length - 1];
  return {
    state: 'STOPPED',
    actions: agentActions,
    touchesSent,
    reason: last.cancellationReason || last.result || 'Chain stopped.',
  };
}

export interface AgentChannelSelection {
  channel: 'WHATSAPP' | 'EMAIL' | null;
  /** Present only for an out-of-24h WhatsApp template touch. */
  whatsappTemplate: NonNullable<AgentActionPayload['whatsappTemplate']> | null;
  /** Rendered template body — exactly what the prospect receives. */
  renderedTemplateText: string | null;
}

/**
 * Channel selection at draft time (§5.2.5). WhatsApp free-form is
 * viable only when the lead has a phone, the workspace has its own
 * WhatsApp number connected, and the 24-hour service window is open
 * (mirroring the sender's own check). Outside the window the touch
 * may still go by WhatsApp — but ONLY as a registry template that is
 * APPROVED for the workspace's WABA, marked LEAD_RECOVERY, and whose
 * body parameters the agent can fill from its own records. No such
 * template → email fallback; a synthetic WhatsApp-only email address
 * is not a real inbox; no email either → no channel, visibly.
 */
export async function selectAgentChannelDetailed(
  db: LeadRecoveryDb,
  deps: LeadRecoveryDeps,
  lead: any,
  org: any
): Promise<AgentChannelSelection> {
  const digits = String(lead.phone || '').replace(/[^0-9]/g, '');
  const hasPhone = digits.length >= 10;
  const whatsappConnected = !!(org?.whatsappPhoneNumberId || org?.whatsappNumber);

  if (hasPhone && whatsappConnected) {
    const { conversations, messages } = await loadLeadMessages(db, lead.id);
    const whatsappConvIds = new Set(
      conversations.filter((c: any) => c.channel === 'WHATSAPP').map((c: any) => c.id)
    );
    const lastProspect = [...messages]
      .reverse()
      .find((m: any) => m.senderType === 'PROSPECT' && whatsappConvIds.has(m.conversationId));
    const windowOpen =
      !!lastProspect &&
      deps.now().getTime() - new Date(lastProspect.createdAt).getTime() < 24 * 60 * 60 * 1000;
    if (windowOpen) {
      return { channel: 'WHATSAPP', whatsappTemplate: null, renderedTemplateText: null };
    }

    // Window closed: an APPROVED registry template for this
    // workspace's WABA is the only policy-compliant WhatsApp route.
    const wabaId = org?.whatsappBusinessAccountId ? String(org.whatsappBusinessAccountId) : null;
    if (wabaId && deps.findApprovedWhatsAppTemplates) {
      const candidates = await deps
        .findApprovedWhatsAppTemplates(lead.organizationId, wabaId)
        .catch(() => [] as WhatsAppTemplateRecord[]);
      for (const candidate of candidates) {
        // Defence in depth: never trust the lookup alone — the row
        // itself must say APPROVED, for this WABA, for this purpose.
        if (
          candidate.status !== 'APPROVED' ||
          candidate.purpose !== 'LEAD_RECOVERY' ||
          String(candidate.wabaId) !== wabaId ||
          candidate.organizationId !== lead.organizationId
        ) {
          continue;
        }
        const resolved = resolveTemplateForLead(candidate, {
          leadName: lead.name,
          businessName: org?.name || 'our team',
        });
        if (!resolved) continue;
        return {
          channel: 'WHATSAPP',
          whatsappTemplate: {
            id: candidate.id,
            name: candidate.name,
            language: candidate.language,
            category: candidate.category,
            wabaId,
            paramKeys: resolved.paramKeys,
            paramValues: resolved.paramValues,
          },
          renderedTemplateText: resolved.renderedText,
        };
      }
    }
    // No usable approved template → free-form WhatsApp would violate
    // policy. Fall back to email.
  }

  const email = String(lead.email || '').trim();
  if (email && !email.endsWith(SYNTHETIC_EMAIL_SUFFIX) && /.+@.+\..+/.test(email)) {
    return { channel: 'EMAIL', whatsappTemplate: null, renderedTemplateText: null };
  }
  return { channel: null, whatsappTemplate: null, renderedTemplateText: null };
}

export async function selectAgentChannel(
  db: LeadRecoveryDb,
  deps: LeadRecoveryDeps,
  lead: any,
  org: any
): Promise<'WHATSAPP' | 'EMAIL' | null> {
  const selection = await selectAgentChannelDetailed(db, deps, lead, org);
  return selection.channel;
}

/** Stop conditions that depend on what happened since a reference time
 *  (usually the previous touch's creation). Returns a stop code or null. */
async function evaluateEngagementStops(
  db: LeadRecoveryDb,
  lead: any,
  since: Date | null
): Promise<'OPTED_OUT' | 'LEAD_TERMINAL' | 'PROSPECT_REPLIED' | 'HUMAN_ALREADY_RESPONDED' | null> {
  if (lead.optedOutOfMarketing) return 'OPTED_OUT';
  if (isTerminalLead(lead)) return 'LEAD_TERMINAL';
  if (since) {
    const { messages } = await loadLeadMessages(db, lead.id);
    const after = messages.filter((m: any) => new Date(m.createdAt).getTime() > since.getTime());
    if (after.some((m: any) => m.senderType === 'PROSPECT')) return 'PROSPECT_REPLIED';
    if (after.some((m: any) => m.senderType === 'HUMAN')) return 'HUMAN_ALREADY_RESPONDED';
  }
  return null;
}

const STOP_TEXT: Record<string, string> = {
  OPTED_OUT: 'Prospect opted out of marketing communications.',
  LEAD_TERMINAL: 'Lead reached a terminal state (won, lost, archived or merged).',
  PROSPECT_REPLIED: 'Prospect replied — handed off to a human.',
  HUMAN_ALREADY_RESPONDED: 'A human has already responded to this lead.',
  AGENT_DISABLED: 'Lead Recovery Agent is turned off for this workspace.',
  REJECTED: 'Rejected by a human reviewer.',
  APPROVAL_EXPIRED: 'Approval expired after 24 hours with no human decision.',
};

/** Cancel every live agent action + cadence timer for a lead. */
export async function cancelLeadRecoveryChain(
  db: LeadRecoveryDb,
  params: { leadId: string; stopCode: string; cancellationReason?: string }
): Promise<number> {
  const reason =
    params.cancellationReason || STOP_TEXT[params.stopCode] || params.stopCode;
  const live = await db.revenueAction.findMany({
    where: {
      leadId: params.leadId,
      source: LEAD_RECOVERY_SOURCE,
      status: { in: ACTIVE_ACTION_STATUSES },
    },
  });
  let cancelled = 0;
  for (const action of live) {
    if (
      ![LEAD_RECOVERY_ACTION_TYPES.FIRST_RESPONSE, LEAD_RECOVERY_ACTION_TYPES.FOLLOW_UP].includes(action.type)
    ) {
      continue;
    }
    const res = await db.revenueAction.updateMany({
      where: { id: action.id, status: { in: ACTIVE_ACTION_STATUSES } },
      data: {
        status: 'CANCELLED',
        cancellationReason: reason,
        result: `Lead Recovery Agent stopped: ${reason}`,
        payload: { ...payloadOf(action), state: 'STOPPED', stopReason: params.stopCode },
      },
    });
    cancelled += res.count;
  }
  await db.followUpTask.updateMany({
    where: { leadId: params.leadId, actionType: AGENT_TOUCH_TASK_TYPE, status: 'PENDING' },
    data: { status: 'CANCELLED', reason },
  });
  return cancelled;
}

/** Ensure the human hand-off action exists (exactly one pending). */
async function ensureHumanRespondAction(
  db: LeadRecoveryDb,
  organizationId: string,
  leadId: string,
  reason: string
): Promise<void> {
  const existing = await db.revenueAction.count({
    where: {
      leadId,
      type: 'RESPOND',
      recommendedActor: 'HUMAN',
      status: 'PENDING',
    },
  });
  if (existing > 0) return;
  await db.revenueAction.create({
    data: {
      organizationId,
      leadId,
      type: 'RESPOND',
      reason,
      priority: 95,
      recommendedActor: 'HUMAN',
      status: 'PENDING',
      source: LEAD_RECOVERY_SOURCE,
    },
  });
}

// ---------------------------------------------------------------------------
// Drafting (template-led, AI-personalised only when it adds real context,
// hard fact check on whatever the agent produces)
// ---------------------------------------------------------------------------

async function draftAgentMessage(
  db: LeadRecoveryDb,
  deps: LeadRecoveryDeps,
  params: {
    organizationId: string;
    lead: any;
    org: any;
    purpose: 'REPLY' | 'FOLLOW_UP';
    touchIndex: number;
  }
): Promise<{ text: string; source: 'AI' | 'FALLBACK' | 'TEMPLATE'; factCheck: 'PASS' | 'BLOCKED_INVENTED_FACT' }> {
  const { lead, org } = params;
  const template =
    params.purpose === 'REPLY'
      ? buildFirstResponseTemplate({
          businessName: org?.name || 'our team',
          leadName: lead.name,
          enquiryText: lead.message,
        })
      : buildFollowUpTemplate({
          businessName: org?.name || 'our team',
          leadName: lead.name,
          touchIndex: params.touchIndex,
        });

  const { messages } = await loadLeadMessages(db, lead.id);
  const corpus = [
    lead.message || '',
    lead.aiAssessment || '',
    lead.nextStepsRecommendation || '',
    org?.qualificationPolicy || '',
    ...messages.map((m: any) => m.content || ''),
  ];

  // Tailored to this tenant's offer/catalogue/criteria/tone/
  // knowledge/guardrails; catalogue facts join the fact-check corpus
  // so a true catalogue price is never flagged as invented.
  let tenantProfile: any = null;
  try {
    const { loadTenantResponseProfile, formatCataloguePrice } = await import('@/lib/ai/tenantProfile');
    tenantProfile = await loadTenantResponseProfile(db as any, params.organizationId);
    corpus.push(
      tenantProfile.offer || '',
      ...tenantProfile.knowledgeBase,
      ...tenantProfile.catalogue.map(
        (i: any) => `${i.name} ${formatCataloguePrice(i) || ''} ${i.description || ''}`
      )
    );
  } catch {
    tenantProfile = null;
  }

  let drafted: { draft: string; source: 'AI' | 'FALLBACK' } | null = null;
  try {
    drafted = await deps.draftReply({
      businessName: org?.name || 'our team',
      leadName: lead.name,
      leadSource: lead.source,
      aiAssessment: lead.aiAssessment,
      nextStepsRecommendation: lead.nextStepsRecommendation,
      nextAction: lead.nextAction,
      purpose: params.purpose,
      messages: messages.slice(-10).map((m: any) => ({
        senderType: m.senderType,
        content: m.content,
      })),
      tenantProfile,
    });
  } catch {
    drafted = null;
  }

  if (drafted?.draft?.trim()) {
    const invented = findInventedFacts(drafted.draft, corpus);
    if (invented.length === 0) {
      if (drafted.source === 'AI') {
        // Meter the real LLM call (§5.4). Best-effort, like the engine.
        await deps
          .recordUsage({
            organizationId: params.organizationId,
            type: 'AI_REQUEST',
            units: 1,
            estimatedProviderCostUsd: 0.002,
          })
          .catch(() => {});
      }
      return { text: drafted.draft.trim(), source: drafted.source, factCheck: 'PASS' };
    }
    // The model invented a commercial fact that exists nowhere in the
    // tenant's own data. Block it and fall back to the safe template.
    return { text: template, source: 'TEMPLATE', factCheck: 'BLOCKED_INVENTED_FACT' };
  }

  return { text: template, source: 'TEMPLATE', factCheck: 'PASS' };
}

// ---------------------------------------------------------------------------
// Chain start — called at the end of RevenueEngine.processNewLead, i.e.
// in the same Inngest run as qualification (§5.2.1)
// ---------------------------------------------------------------------------

export async function maybeStartLeadRecoveryChain(
  db: LeadRecoveryDb,
  deps: LeadRecoveryDeps,
  leadId: string
): Promise<{ started: boolean; reason: string; actionId?: string }> {
  const lead = await loadLead(db, leadId);
  if (!lead) return { started: false, reason: 'LEAD_NOT_FOUND' };
  if (!lead.organizationId) return { started: false, reason: 'NO_ORGANIZATION' };
  const organizationId: string = lead.organizationId;

  if (lead.optedOutOfMarketing) return { started: false, reason: 'OPTED_OUT' };
  if (isTerminalLead(lead)) return { started: false, reason: 'LEAD_TERMINAL' };

  const settings = await deps.getAiSettings(organizationId).catch(() => ({ leadRecoveryAgent: false }));
  if (!settings.leadRecoveryAgent) return { started: false, reason: 'AGENT_DISABLED' };

  // Engagement guard: if the prospect has already replied beyond the
  // initial enquiry, or a human is already working the lead, the agent
  // does not start — engagement is the human's moment (§5.2.4).
  const { messages } = await loadLeadMessages(db, leadId);
  const prospectMessages = messages.filter((m: any) => m.senderType === 'PROSPECT');
  if (prospectMessages.length > 1) return { started: false, reason: 'PROSPECT_ALREADY_REPLIED' };
  if (messages.some((m: any) => m.senderType === 'HUMAN')) {
    return { started: false, reason: 'HUMAN_ALREADY_RESPONDED' };
  }

  const chain = await getLeadRecoveryChainState(db, leadId);
  if (chain.state === 'ACTIVE') return { started: false, reason: 'CHAIN_ACTIVE' };
  if (chain.state === 'STOPPED') return { started: false, reason: 'CHAIN_STOPPED' };

  // Entitlement gate: no AI allowance → the agent queues nothing, and
  // the reason is written to the audit trail (visible, never silent).
  try {
    await deps.assertEntitlement(organizationId, 'AI_REQUESTS');
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'AI entitlement check failed.';
    await audit(db, {
      organizationId,
      leadId,
      actorType: 'SYSTEM',
      action: 'LEAD_RECOVERY_BLOCKED_ENTITLEMENT',
      resourceId: leadId,
      reason,
    });
    return { started: false, reason: 'ENTITLEMENT_EXHAUSTED' };
  }

  const org = await loadOrg(db, organizationId);
  const selection = await selectAgentChannelDetailed(db, deps, lead, org);
  const channel = selection.channel;
  const now = deps.now();

  let payload: AgentActionPayload = {
    agent: 'LEAD_RECOVERY',
    version: 1,
    touchIndex: 0,
    channel,
    state: 'AWAITING_APPROVAL',
    draftText: null,
    draftSource: null,
    sendKey: `lra:${leadId}:0`,
    expiresAt: new Date(now.getTime() + APPROVAL_EXPIRY_MS).toISOString(),
    factCheck: 'PASS',
  };

  let status = 'PENDING';
  let result: string | undefined;

  if (!channel) {
    status = 'FAILED';
    result =
      'Lead Recovery Agent: no viable channel for this lead (WhatsApp window closed with no approved template registered, and no real email address). Nothing was drafted or sent.';
    payload = { ...payload, state: 'STOPPED', stopReason: 'NO_VIABLE_CHANNEL' };
  } else if (selection.whatsappTemplate && selection.renderedTemplateText) {
    // Out-of-24h template touch: the draft IS the approved template
    // body with its parameters filled — no AI drafting, nothing to
    // invent. The human approves exactly what Meta will send.
    payload = {
      ...payload,
      draftText: selection.renderedTemplateText,
      draftSource: 'TEMPLATE',
      factCheck: 'PASS',
      whatsappTemplate: selection.whatsappTemplate,
    };
  } else {
    const drafted = await draftAgentMessage(db, deps, {
      organizationId,
      lead,
      org,
      purpose: 'REPLY',
      touchIndex: 0,
    });
    payload = { ...payload, draftText: drafted.text, draftSource: drafted.source, factCheck: drafted.factCheck };
  }

  const action = await db.revenueAction.create({
    data: {
      organizationId,
      leadId,
      type: LEAD_RECOVERY_ACTION_TYPES.FIRST_RESPONSE,
      reason:
        'Lead Recovery Agent: first response to a new enquiry, drafted from the lead\u2019s own message. Awaiting human approval — nothing sends without it.',
      priority: Math.min(100, Math.max(1, Math.round(lead.buyingIntent ?? 50))),
      recommendedActor: 'AI',
      status,
      source: LEAD_RECOVERY_SOURCE,
      result,
      payload,
    },
  });

  await audit(db, {
    organizationId,
    leadId,
    actorType: 'AI',
    action: channel ? 'LEAD_RECOVERY_FIRST_RESPONSE_QUEUED' : 'LEAD_RECOVERY_NO_CHANNEL',
    resourceId: action.id,
    metadata: {
      channel,
      draftSource: payload.draftSource,
      factCheck: payload.factCheck,
      whatsappTemplate: payload.whatsappTemplate?.name ?? null,
    },
  });

  return { started: true, reason: channel ? 'QUEUED' : 'NO_VIABLE_CHANNEL', actionId: action.id };
}

// ---------------------------------------------------------------------------
// Cadence scheduling — next touch as FollowUpTask timer + QUEUED action
// ---------------------------------------------------------------------------

async function scheduleNextTouch(
  db: LeadRecoveryDb,
  deps: LeadRecoveryDeps,
  params: { organizationId: string; leadId: string; sentAction: any }
): Promise<void> {
  const sentPayload = payloadOf(params.sentAction);
  const nextTouch = (sentPayload.touchIndex ?? 0) + 1;
  const isExhaustionCheck = nextTouch >= LEAD_RECOVERY_CADENCE.maxTouches;
  const offsetDays = isExhaustionCheck
    ? LEAD_RECOVERY_CADENCE.exhaustionGraceDays
    : LEAD_RECOVERY_CADENCE.followUpOffsetsDays[nextTouch - 1];
  if (offsetDays === undefined && !isExhaustionCheck) return;

  const dueAt = new Date(deps.now().getTime() + (offsetDays ?? 7) * 24 * 60 * 60 * 1000);

  const task = await db.followUpTask.create({
    data: {
      organizationId: params.organizationId,
      leadId: params.leadId,
      actionType: AGENT_TOUCH_TASK_TYPE,
      scheduledFor: dueAt,
      status: 'PENDING',
      reason: isExhaustionCheck
        ? 'Lead Recovery Agent: cadence exhaustion check'
        : `Lead Recovery Agent: follow-up touch ${nextTouch} of ${LEAD_RECOVERY_CADENCE.maxTouches - 1}`,
    },
  });

  const payload: AgentActionPayload = {
    agent: 'LEAD_RECOVERY',
    version: 1,
    touchIndex: nextTouch,
    channel: null,
    state: 'SCHEDULED',
    draftText: null,
    draftSource: null,
    sendKey: `lra:${params.leadId}:${nextTouch}`,
    followUpTaskId: task.id,
    scheduledByActionId: params.sentAction.id,
    exhaustionCheck: isExhaustionCheck,
  };

  await db.revenueAction.create({
    data: {
      organizationId: params.organizationId,
      leadId: params.leadId,
      type: LEAD_RECOVERY_ACTION_TYPES.FOLLOW_UP,
      reason: isExhaustionCheck
        ? 'Lead Recovery Agent: final cadence check — if the prospect still has not replied, hand the lead to a human for recovery-campaign consideration.'
        : `Lead Recovery Agent: follow-up touch ${nextTouch}, to be drafted fresh when due and queued for human approval.`,
      priority: Math.max(10, (params.sentAction.priority ?? 50) - 5),
      recommendedActor: 'AI',
      status: 'QUEUED',
      scheduledAt: dueAt,
      source: LEAD_RECOVERY_SOURCE,
      payload,
    },
  });
}

// ---------------------------------------------------------------------------
// Send execution — shared by immediate approval and the executor's
// waiting-window pass. The action must already be claimed (EXECUTING).
// ---------------------------------------------------------------------------

async function executeApprovedSend(
  db: LeadRecoveryDb,
  deps: LeadRecoveryDeps,
  action: any
): Promise<{ sent: boolean; reason: string }> {
  const payload = payloadOf(action);
  const organizationId: string = action.organizationId;
  const lead = await loadLead(db, action.leadId);
  const org = await loadOrg(db, organizationId);
  if (!lead) {
    await db.revenueAction.update({
      where: { id: action.id },
      data: { status: 'FAILED', result: 'Lead Recovery Agent: lead no longer exists. Nothing was sent.' },
    });
    return { sent: false, reason: 'LEAD_NOT_FOUND' };
  }

  // Idempotency: a completed action with the same send key means this
  // touch has already gone out — a retry must never contact the
  // prospect twice (repo rule).
  const alreadySent = await db.revenueAction.findFirst({
    where: {
      leadId: action.leadId,
      source: LEAD_RECOVERY_SOURCE,
      status: 'COMPLETED',
      id: { not: action.id },
    },
  });
  if (alreadySent && payloadOf(alreadySent).sendKey === payload.sendKey) {
    await db.revenueAction.update({
      where: { id: action.id },
      data: {
        status: 'CANCELLED',
        cancellationReason: 'Duplicate send prevented: this touch was already sent.',
        result: 'Lead Recovery Agent: duplicate execution blocked by send key.',
        payload: { ...payload, state: 'STOPPED', stopReason: 'DUPLICATE_PREVENTED' },
      },
    });
    return { sent: false, reason: 'DUPLICATE_PREVENTED' };
  }

  // Pre-send stop conditions, re-verified at the last moment (§5.3).
  const stop = await evaluateEngagementStops(db, lead, new Date(action.createdAt));
  if (stop) {
    await cancelLeadRecoveryChain(db, { leadId: action.leadId, stopCode: stop });
    if (stop === 'PROSPECT_REPLIED') {
      await ensureHumanRespondAction(
        db,
        organizationId,
        action.leadId,
        'Prospect replied before the approved agent message was sent — the Lead Recovery Agent has stopped. A human should respond now.'
      );
    }
    await audit(db, {
      organizationId,
      leadId: action.leadId,
      actorType: 'SYSTEM',
      action: 'LEAD_RECOVERY_SEND_BLOCKED',
      resourceId: action.id,
      reason: STOP_TEXT[stop],
      metadata: { stopCode: stop },
    });
    return { sent: false, reason: stop };
  }

  const finalText = (payload.finalText || payload.draftText || '').trim();
  if (!finalText) {
    await db.revenueAction.update({
      where: { id: action.id },
      data: { status: 'FAILED', result: 'Lead Recovery Agent: no message text to send.' },
    });
    return { sent: false, reason: 'NO_TEXT' };
  }

  // Template touches: the human approved a specific registry template
  // with specific parameter values. Re-verify at the last moment that
  // it is STILL APPROVED for this workspace + WABA, and that the text
  // was not altered after approval. Anything else blocks the send —
  // the agent never substitutes free-form WhatsApp out of window.
  if (payload.channel === 'WHATSAPP' && payload.whatsappTemplate) {
    const tpl = payload.whatsappTemplate;
    const altered = finalText !== (payload.draftText || '').trim();
    const stillApproved =
      !altered &&
      !!deps.verifyApprovedWhatsAppTemplate &&
      (await deps
        .verifyApprovedWhatsAppTemplate({
          organizationId,
          templateId: tpl.id,
          wabaId: tpl.wabaId,
        })
        .catch(() => false));
    if (!stillApproved) {
      const detail = altered
        ? 'the approved template text was altered after approval'
        : `template "${tpl.name}" is no longer APPROVED in the registry for this WhatsApp Business Account`;
      await db.revenueAction.update({
        where: { id: action.id },
        data: {
          status: 'FAILED',
          result: `Lead Recovery Agent: WhatsApp template send blocked — ${detail}. Nothing was sent.`,
          payload: { ...payload, state: 'STOPPED', stopReason: 'TEMPLATE_NOT_APPROVED' },
        },
      });
      await audit(db, {
        organizationId,
        leadId: action.leadId,
        actorType: 'SYSTEM',
        action: 'LEAD_RECOVERY_SEND_BLOCKED',
        resourceId: action.id,
        reason: detail,
        metadata: { stopCode: 'TEMPLATE_NOT_APPROVED', whatsappTemplate: tpl.name },
      });
      return { sent: false, reason: 'TEMPLATE_NOT_APPROVED' };
    }
  }

  let sendResult: { success: boolean; detail: string };
  if (payload.channel === 'WHATSAPP') {
    const tpl = payload.whatsappTemplate;
    const res = await deps.sendWhatsApp({
      organizationId,
      leadId: lead.id,
      recipientPhone: String(lead.phone || ''),
      text: finalText,
      senderType: 'AI',
      ...(tpl
        ? {
            messageType: 'template' as const,
            templateName: tpl.name,
            templateLanguage: tpl.language,
            templateComponents: buildTemplateComponents(tpl.paramValues),
          }
        : {}),
    });
    sendResult = {
      success: res.success === true,
      detail: res.success
        ? `WhatsApp ${tpl ? `template "${tpl.name}" ` : ''}${res.deliveryStatus}${res.dryRun ? ' (pilot dry-run: logged, not dispatched)' : ''}`
        : res.error || `WhatsApp send failed (${res.deliveryStatus})`,
    };
  } else if (payload.channel === 'EMAIL') {
    const res = await deps.sendEmail({
      to: String(lead.email || ''),
      subject: `Following up on your enquiry with ${org?.name || 'us'}`,
      html: textToEmailHtml(finalText),
      text: finalText,
    });
    sendResult = {
      success: res?.success === true,
      detail: res?.success ? 'Email sent' : 'Email send failed',
    };
  } else {
    sendResult = { success: false, detail: 'No channel was selected for this action.' };
  }

  if (!sendResult.success) {
    // Sender rejected (window, template, disconnected number…): the
    // action fails with the reason surfaced, and the cadence does NOT
    // advance on a failed send (§5.6).
    await db.revenueAction.update({
      where: { id: action.id },
      data: {
        status: 'FAILED',
        result: `Lead Recovery Agent send failed: ${sendResult.detail}`,
        payload: { ...payload, state: 'STOPPED', stopReason: 'SEND_FAILED' },
      },
    });
    await audit(db, {
      organizationId,
      leadId: action.leadId,
      actorType: 'SYSTEM',
      action: 'LEAD_RECOVERY_SEND_FAILED',
      resourceId: action.id,
      reason: sendResult.detail,
    });
    return { sent: false, reason: 'SEND_FAILED' };
  }

  const sentAction = await db.revenueAction.update({
    where: { id: action.id },
    data: {
      status: 'COMPLETED',
      executedAt: deps.now(),
      result: `Lead Recovery Agent: ${sendResult.detail}. Approved by a human before sending (Tier 3).`,
      payload: { ...payload, state: 'SENT' },
    },
  });

  // Template-only touches meter as FOLLOW_UP on execution (§5.4); AI
  // drafts were already metered as AI_REQUEST at draft time.
  if (payload.draftSource !== 'AI') {
    await deps
      .recordUsage({ organizationId, type: 'FOLLOW_UP', units: 1 })
      .catch(() => {});
  }

  await audit(db, {
    organizationId,
    leadId: action.leadId,
    actorType: 'AI',
    actorId: payload.decidedByUserId ?? undefined,
    action: 'LEAD_RECOVERY_SENT',
    resourceId: action.id,
    metadata: {
      channel: payload.channel,
      touchIndex: payload.touchIndex,
      edited: payload.edited === true,
      decidedByUserId: payload.decidedByUserId ?? null,
      detail: sendResult.detail,
    },
  });

  // Cadence advances only on a successful send (§5.2.3).
  await scheduleNextTouch(db, deps, {
    organizationId,
    leadId: action.leadId,
    sentAction,
  });

  return { sent: true, reason: 'SENT' };
}

// ---------------------------------------------------------------------------
// Human decision — approve (§5.2.2)
// ---------------------------------------------------------------------------

export async function approveAgentAction(
  db: LeadRecoveryDb,
  deps: LeadRecoveryDeps,
  params: { organizationId: string; userId: string; actionId: string; editedText?: string }
): Promise<
  | { success: true; sent: boolean; queuedForWindow?: boolean; sendAt?: string }
  | { success: false; error: string }
> {
  const action = await db.revenueAction.findUnique({ where: { id: params.actionId } });
  if (!action || action.organizationId !== params.organizationId) {
    return { success: false, error: 'Action not found.' };
  }
  if (action.source !== LEAD_RECOVERY_SOURCE) {
    return { success: false, error: 'This is not a Lead Recovery Agent action.' };
  }
  if (action.status !== 'PENDING') {
    return { success: false, error: 'This action is no longer awaiting approval.' };
  }
  const payload = payloadOf(action);
  if (payload.state !== 'AWAITING_APPROVAL') {
    return { success: false, error: 'This action is not awaiting approval.' };
  }

  const now = deps.now();
  if (payload.expiresAt && new Date(payload.expiresAt).getTime() <= now.getTime()) {
    await db.revenueAction.update({
      where: { id: action.id },
      data: {
        status: 'CANCELLED',
        cancellationReason: STOP_TEXT.APPROVAL_EXPIRED,
        result: 'Lead Recovery Agent: approval expired — nothing was sent.',
        payload: { ...payload, state: 'STOPPED', stopReason: 'APPROVAL_EXPIRED' },
      },
    });
    return { success: false, error: 'This approval has expired. Nothing was sent.' };
  }

  // A template touch cannot be edited at approval: Meta sends the
  // approved body + parameters, so an edited text would either be
  // silently dropped or become an unapproved free-form message.
  // Refuse plainly; the human can approve as-is or reject.
  if (
    payload.whatsappTemplate &&
    params.editedText !== undefined &&
    params.editedText.trim() !== (payload.draftText || '').trim()
  ) {
    return {
      success: false,
      error:
        `This is a WhatsApp template message ("${payload.whatsappTemplate.name}") — its wording is the ` +
        'Meta-approved template and cannot be edited here. Approve it as shown, or reject it and ' +
        'change the template in Settings → WhatsApp.',
    };
  }

  // Claim by status transition — only one decision can win.
  const claim = await db.revenueAction.updateMany({
    where: { id: action.id, status: 'PENDING' },
    data: { status: 'EXECUTING' },
  });
  if (claim.count === 0) {
    return { success: false, error: 'This action is no longer awaiting approval.' };
  }

  const editedText = params.editedText?.trim();
  const finalText = editedText || payload.draftText || '';
  const decidedPayload: AgentActionPayload = {
    ...payload,
    finalText,
    edited: finalText !== (payload.draftText || ''),
    decidedByUserId: params.userId,
    decidedAt: now.toISOString(),
  };

  await audit(db, {
    organizationId: params.organizationId,
    leadId: action.leadId,
    actorType: 'USER',
    actorId: params.userId,
    action: 'LEAD_RECOVERY_APPROVED',
    resourceId: action.id,
    metadata: { edited: decidedPayload.edited, channel: payload.channel, touchIndex: payload.touchIndex },
  });

  // Business-hours guard (§5.3): the approval stands; the send waits
  // for the next window opening.
  const org = await loadOrg(db, params.organizationId);
  const timeZone = getWorkspaceTimezone(org);
  if (!isWithinSendHours(now, timeZone)) {
    const sendAt = nextSendWindowStart(now, timeZone);
    await db.revenueAction.update({
      where: { id: action.id },
      data: {
        status: 'QUEUED',
        scheduledAt: sendAt,
        result: `Approved by a human. Outside send hours (08:00–20:00 ${timeZone}) — queued to send when the next window opens.`,
        payload: { ...decidedPayload, state: 'APPROVED_WAITING_WINDOW' },
      },
    });
    return { success: true, sent: false, queuedForWindow: true, sendAt: sendAt.toISOString() };
  }

  const claimed = await db.revenueAction.update({
    where: { id: action.id },
    data: { payload: decidedPayload },
  });
  const outcome = await executeApprovedSend(db, deps, claimed);
  return { success: true, sent: outcome.sent };
}

// ---------------------------------------------------------------------------
// Human decision — reject (§5.2.2): cancels the action AND the cadence,
// reason recorded, original draft preserved.
// ---------------------------------------------------------------------------

export async function rejectAgentAction(
  db: LeadRecoveryDb,
  deps: LeadRecoveryDeps,
  params: { organizationId: string; userId: string; actionId: string; reason?: string }
): Promise<{ success: boolean; error?: string }> {
  const action = await db.revenueAction.findUnique({ where: { id: params.actionId } });
  if (!action || action.organizationId !== params.organizationId) {
    return { success: false, error: 'Action not found.' };
  }
  if (action.source !== LEAD_RECOVERY_SOURCE) {
    return { success: false, error: 'This is not a Lead Recovery Agent action.' };
  }
  if (!['PENDING', 'QUEUED'].includes(action.status)) {
    return { success: false, error: 'This action can no longer be rejected.' };
  }

  const reason = params.reason?.trim() || 'No reason given';
  const payload = payloadOf(action);
  await db.revenueAction.update({
    where: { id: action.id },
    data: {
      status: 'CANCELLED',
      cancellationReason: `Rejected by a human reviewer: ${reason}`,
      result:
        'Lead Recovery Agent: rejected by a human reviewer. Nothing was sent. The agent\u2019s original draft is preserved on this record.',
      payload: {
        ...payload,
        state: 'STOPPED',
        stopReason: 'REJECTED',
        decidedByUserId: params.userId,
        decidedAt: deps.now().toISOString(),
        edited: false,
      },
    },
  });

  // Rejecting cancels the cadence for this lead (§5.2.2).
  await cancelLeadRecoveryChain(db, {
    leadId: action.leadId,
    stopCode: 'REJECTED',
    cancellationReason: 'Cadence cancelled: a touch was rejected by a human reviewer.',
  });

  await audit(db, {
    organizationId: params.organizationId,
    leadId: action.leadId,
    actorType: 'USER',
    actorId: params.userId,
    action: 'LEAD_RECOVERY_REJECTED',
    resourceId: action.id,
    reason,
    metadata: { touchIndex: payload.touchIndex, channel: payload.channel },
  });

  return { success: true };
}

// ---------------------------------------------------------------------------
// Hand-off — any inbound prospect reply stops the agent (§5.2.4)
// ---------------------------------------------------------------------------

export async function handleInboundReply(
  db: LeadRecoveryDb,
  _deps: LeadRecoveryDeps,
  params: { organizationId: string; leadId: string }
): Promise<{ handedOff: boolean; cancelled: number }> {
  const chain = await getLeadRecoveryChainState(db, params.leadId);
  if (chain.state === 'NONE') return { handedOff: false, cancelled: 0 };

  const cancelled = await cancelLeadRecoveryChain(db, {
    leadId: params.leadId,
    stopCode: 'PROSPECT_REPLIED',
  });

  await ensureHumanRespondAction(
    db,
    params.organizationId,
    params.leadId,
    'Prospect replied — the Lead Recovery Agent has stopped for this lead. A human should respond now.'
  );

  await audit(db, {
    organizationId: params.organizationId,
    leadId: params.leadId,
    actorType: 'SYSTEM',
    action: 'LEAD_RECOVERY_HANDOFF',
    resourceId: params.leadId,
    reason: STOP_TEXT.PROSPECT_REPLIED,
    metadata: { cancelled },
  });

  return { handedOff: true, cancelled };
}

// ---------------------------------------------------------------------------
// Kill switch (§5.4) — turning the agent off cancels everything pending
// for the workspace, visibly, with the reason recorded.
// ---------------------------------------------------------------------------

export async function applyLeadRecoveryKillSwitch(
  db: LeadRecoveryDb,
  organizationId: string
): Promise<{ cancelled: number }> {
  const live = await db.revenueAction.findMany({
    where: {
      organizationId,
      source: LEAD_RECOVERY_SOURCE,
      status: { in: ACTIVE_ACTION_STATUSES },
    },
  });
  let cancelled = 0;
  const leadIds = new Set<string>();
  for (const action of live) {
    if (
      ![LEAD_RECOVERY_ACTION_TYPES.FIRST_RESPONSE, LEAD_RECOVERY_ACTION_TYPES.FOLLOW_UP].includes(action.type)
    ) {
      continue;
    }
    const res = await db.revenueAction.updateMany({
      where: { id: action.id, status: { in: ACTIVE_ACTION_STATUSES } },
      data: {
        status: 'CANCELLED',
        cancellationReason: STOP_TEXT.AGENT_DISABLED,
        result: 'Lead Recovery Agent: cancelled because the agent was turned off for this workspace.',
        payload: { ...payloadOf(action), state: 'STOPPED', stopReason: 'AGENT_DISABLED' },
      },
    });
    cancelled += res.count;
    leadIds.add(action.leadId);
  }
  for (const leadId of leadIds) {
    await db.followUpTask.updateMany({
      where: { leadId, actionType: AGENT_TOUCH_TASK_TYPE, status: 'PENDING' },
      data: { status: 'CANCELLED', reason: STOP_TEXT.AGENT_DISABLED },
    });
  }
  if (cancelled > 0) {
    await audit(db, {
      organizationId,
      actorType: 'SYSTEM',
      action: 'LEAD_RECOVERY_KILL_SWITCH',
      resourceId: organizationId,
      reason: STOP_TEXT.AGENT_DISABLED,
      metadata: { cancelled },
    });
  }
  return { cancelled };
}

// ---------------------------------------------------------------------------
// Executor tick — run by the engine cron every 5 minutes (§5.4).
// Materialises due follow-ups into approval actions, expires stale
// approvals, sends approved actions whose send window has opened, and
// resumes paused actions when a workspace becomes operational again.
// ---------------------------------------------------------------------------

export interface ExecutorTickResult {
  materialized: number;
  expired: number;
  sentFromWindow: number;
  paused: number;
  resumed: number;
  stopped: number;
  /** Approved sends held back because the tick ran outside send hours. */
  deferredOutsideWindow: number;
}

async function pauseAction(db: LeadRecoveryDb, action: any): Promise<void> {
  await db.revenueAction.update({
    where: { id: action.id },
    data: {
      status: 'PAUSED',
      result: 'Lead Recovery Agent paused: workspace subscription is not operational. Choose a plan in Billing to resume.',
    },
  });
}

async function materializeFollowUp(
  db: LeadRecoveryDb,
  deps: LeadRecoveryDeps,
  action: any
): Promise<'materialized' | 'paused' | 'stopped' | 'failed'> {
  const payload = payloadOf(action);
  const organizationId: string = action.organizationId;
  const lead = await loadLead(db, action.leadId);
  if (!lead) {
    await db.revenueAction.update({
      where: { id: action.id },
      data: { status: 'FAILED', result: 'Lead Recovery Agent: lead no longer exists.' },
    });
    return 'failed';
  }

  // Kill switch re-check: if the agent was turned off after this touch
  // was scheduled, the whole chain stops here, visibly.
  const settings = await deps.getAiSettings(organizationId).catch(() => ({ leadRecoveryAgent: false }));
  if (!settings.leadRecoveryAgent) {
    await cancelLeadRecoveryChain(db, { leadId: action.leadId, stopCode: 'AGENT_DISABLED' });
    return 'stopped';
  }

  // Stop conditions based on what happened since the previous touch.
  const previous = payload.scheduledByActionId
    ? await db.revenueAction.findUnique({ where: { id: payload.scheduledByActionId } })
    : null;
  const stop = await evaluateEngagementStops(
    db,
    lead,
    previous ? new Date(previous.createdAt) : new Date(action.createdAt)
  );
  if (stop) {
    await cancelLeadRecoveryChain(db, { leadId: action.leadId, stopCode: stop });
    if (stop === 'PROSPECT_REPLIED') {
      await ensureHumanRespondAction(
        db,
        organizationId,
        action.leadId,
        'Prospect replied during the Lead Recovery Agent cadence — the agent has stopped. A human should respond now.'
      );
    }
    return 'stopped';
  }

  const operational = await deps.getSubscriptionOperational(organizationId).catch(() => true);
  if (!operational) {
    await pauseAction(db, action);
    return 'paused';
  }

  const org = await loadOrg(db, organizationId);

  // Cadence exhaustion check: the final touch went unanswered for the
  // full grace interval → hand the lead to a human with the recovery
  // context. The agent NEVER auto-enrols a lead into a campaign (§5.3).
  if (payload.exhaustionCheck) {
    await ensureHumanRespondAction(
      db,
      organizationId,
      action.leadId,
      'Lead Recovery Agent cadence exhausted (4 touches, no reply). Consider this lead for the recovery-campaign flow — no automatic enrolment has been made.'
    );
    if (payload.followUpTaskId) {
      await db.followUpTask.update({
        where: { id: payload.followUpTaskId },
        data: { status: 'EXECUTED', reason: 'Cadence exhausted — handed to a human.' },
      }).catch(() => {});
    }
    await db.revenueAction.update({
      where: { id: action.id },
      data: {
        status: 'COMPLETED',
        executedAt: deps.now(),
        result: 'Lead Recovery Agent: cadence exhausted with no reply. Lead handed to a human for recovery-campaign consideration.',
        payload: { ...payload, state: 'STOPPED', stopReason: 'CADENCE_EXHAUSTED' },
      },
    });
    await audit(db, {
      organizationId,
      leadId: action.leadId,
      actorType: 'SYSTEM',
      action: 'LEAD_RECOVERY_CADENCE_EXHAUSTED',
      resourceId: action.id,
    });
    return 'materialized';
  }

  // Entitlement gate before any AI drafting (§5.6 / acceptance 8):
  // drafting stops with the entitlement message — no silent AI spend.
  try {
    await deps.assertEntitlement(organizationId, 'AI_REQUESTS');
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'AI entitlement check failed.';
    await db.revenueAction.update({
      where: { id: action.id },
      data: {
        status: 'FAILED',
        result: `Lead Recovery Agent: drafting stopped — ${reason}`,
        payload: { ...payload, state: 'STOPPED', stopReason: 'ENTITLEMENT_EXHAUSTED' },
      },
    });
    await audit(db, {
      organizationId,
      leadId: action.leadId,
      actorType: 'SYSTEM',
      action: 'LEAD_RECOVERY_BLOCKED_ENTITLEMENT',
      resourceId: action.id,
      reason,
    });
    return 'failed';
  }

  const selection = await selectAgentChannelDetailed(db, deps, lead, org);
  const channel = selection.channel;
  if (!channel) {
    await db.revenueAction.update({
      where: { id: action.id },
      data: {
        status: 'FAILED',
        result:
          'Lead Recovery Agent: no viable channel for this follow-up (WhatsApp window closed with no approved template, and no real email address). Nothing was sent.',
        payload: { ...payload, state: 'STOPPED', stopReason: 'NO_VIABLE_CHANNEL' },
      },
    });
    return 'failed';
  }

  // Draft fresh from the conversation's current state (§5.2.3) — never
  // re-send a previous touch's text. An out-of-24h template touch is
  // the exception by design: its text is the Meta-approved body with
  // parameters filled, chosen fresh from the registry at due time.
  const drafted =
    selection.whatsappTemplate && selection.renderedTemplateText
      ? { text: selection.renderedTemplateText, source: 'TEMPLATE' as const, factCheck: 'PASS' as const }
      : await draftAgentMessage(db, deps, {
          organizationId,
          lead,
          org,
          purpose: 'FOLLOW_UP',
          touchIndex: payload.touchIndex,
        });

  const now = deps.now();
  await db.revenueAction.update({
    where: { id: action.id },
    data: {
      status: 'PENDING',
      result: undefined,
      payload: {
        ...payload,
        channel,
        state: 'AWAITING_APPROVAL',
        draftText: drafted.text,
        draftSource: drafted.source,
        factCheck: drafted.factCheck,
        whatsappTemplate: selection.whatsappTemplate,
        expiresAt: new Date(now.getTime() + APPROVAL_EXPIRY_MS).toISOString(),
      },
    },
  });
  if (payload.followUpTaskId) {
    await db.followUpTask.update({
      where: { id: payload.followUpTaskId },
      data: { status: 'EXECUTED', reason: 'Touch drafted and queued for human approval.' },
    }).catch(() => {});
  }
  await audit(db, {
    organizationId,
    leadId: action.leadId,
    actorType: 'AI',
    action: 'LEAD_RECOVERY_FOLLOW_UP_QUEUED',
    resourceId: action.id,
    metadata: {
      channel,
      touchIndex: payload.touchIndex,
      draftSource: drafted.source,
      whatsappTemplate: selection.whatsappTemplate?.name ?? null,
    },
  });
  return 'materialized';
}

export async function runLeadRecoveryExecutor(
  db: LeadRecoveryDb,
  deps: LeadRecoveryDeps,
  opts: { limit?: number } = {}
): Promise<ExecutorTickResult> {
  const limit = opts.limit ?? 25;
  const now = deps.now();
  const result: ExecutorTickResult = {
    materialized: 0,
    expired: 0,
    sentFromWindow: 0,
    paused: 0,
    resumed: 0,
    stopped: 0,
    deferredOutsideWindow: 0,
  };

  // 1) Resume paused actions for workspaces that are operational again.
  //    A paused follow-up is regenerated fresh (§5.3): only the next
  //    scheduled touch is re-drafted, never a backlog blast.
  const pausedActions = await db.revenueAction.findMany({
    where: { source: LEAD_RECOVERY_SOURCE, status: 'PAUSED' },
    take: limit,
  });
  for (const action of pausedActions) {
    const operational = await deps
      .getSubscriptionOperational(action.organizationId)
      .catch(() => false);
    if (!operational) continue;
    const payload = payloadOf(action);
    if (payload.state === 'AWAITING_APPROVAL') {
      // Stale draft → send it back through materialisation for a fresh one.
      await db.revenueAction.update({
        where: { id: action.id },
        data: {
          status: 'QUEUED',
          scheduledAt: now,
          result: 'Lead Recovery Agent: workspace operational again — touch will be re-drafted fresh.',
          payload: { ...payload, state: 'SCHEDULED', draftText: null, draftSource: null },
        },
      });
    } else {
      await db.revenueAction.update({
        where: { id: action.id },
        data: { status: 'QUEUED', result: 'Lead Recovery Agent: resumed.' },
      });
    }
    result.resumed++;
  }

  // 2) Expire stale approvals — expiry is silence, never a send (§5.6).
  const pendingApprovals = await db.revenueAction.findMany({
    where: { source: LEAD_RECOVERY_SOURCE, status: 'PENDING' },
    take: limit,
  });
  for (const action of pendingApprovals) {
    const payload = payloadOf(action);
    if (payload.state !== 'AWAITING_APPROVAL') continue;
    if (payload.expiresAt && new Date(payload.expiresAt).getTime() <= now.getTime()) {
      await db.revenueAction.update({
        where: { id: action.id },
        data: {
          status: 'CANCELLED',
          cancellationReason: STOP_TEXT.APPROVAL_EXPIRED,
          result: 'Lead Recovery Agent: approval expired — nothing was sent.',
          payload: { ...payload, state: 'STOPPED', stopReason: 'APPROVAL_EXPIRED' },
        },
      });
      await audit(db, {
        organizationId: action.organizationId,
        leadId: action.leadId,
        actorType: 'SYSTEM',
        action: 'LEAD_RECOVERY_APPROVAL_EXPIRED',
        resourceId: action.id,
      });
      result.expired++;
    }
  }

  // 3) Due scheduled touches → draft + queue for approval; approved
  //    actions whose send window has opened → send.
  const dueActions = await db.revenueAction.findMany({
    where: {
      source: LEAD_RECOVERY_SOURCE,
      status: 'QUEUED',
      scheduledAt: { lte: now },
    },
    orderBy: { scheduledAt: 'asc' },
    take: limit,
  });
  for (const action of dueActions) {
    const payload = payloadOf(action);
    // Claim by status transition so overlapping ticks cannot double-work.
    const claim = await db.revenueAction.updateMany({
      where: { id: action.id, status: 'QUEUED' },
      data: { status: 'EXECUTING' },
    });
    if (claim.count === 0) continue;

    if (payload.state === 'APPROVED_WAITING_WINDOW') {
      // Send-hours guard, re-checked at dispatch time (§5.3): a tick can
      // run after the scheduled window opening has passed (the engine
      // cron ticks at 01:00 Lagos), and an approved message must never
      // leave outside 08:00–20:00 workspace time. Hold it for the next
      // window opening instead of sending late at night.
      const org = await loadOrg(db, action.organizationId);
      const timeZone = getWorkspaceTimezone(org);
      if (!isWithinSendHours(now, timeZone)) {
        const sendAt = nextSendWindowStart(now, timeZone);
        await db.revenueAction.update({
          where: { id: action.id },
          data: {
            status: 'QUEUED',
            scheduledAt: sendAt,
            result: `Approved by a human. Held for send hours (08:00–20:00 ${timeZone}) — queued to send when the next window opens.`,
          },
        });
        result.deferredOutsideWindow++;
        continue;
      }
      const operational = await deps
        .getSubscriptionOperational(action.organizationId)
        .catch(() => true);
      if (!operational) {
        await pauseAction(db, { ...action, payload });
        result.paused++;
        continue;
      }
      const claimed = await db.revenueAction.findUnique({ where: { id: action.id } });
      const outcome = await executeApprovedSend(db, deps, claimed);
      if (outcome.sent) result.sentFromWindow++;
      else result.stopped++;
      continue;
    }

    // SCHEDULED touch: materialise, then release the claim back to the
    // state materialisation set (PENDING / PAUSED / FAILED / CANCELLED).
    const fresh = await db.revenueAction.findUnique({ where: { id: action.id } });
    const outcome = await materializeFollowUp(db, deps, { ...fresh, status: 'QUEUED' });
    if (outcome === 'materialized') result.materialized++;
    else if (outcome === 'paused') result.paused++;
    else if (outcome === 'stopped') result.stopped++;
  }

  return result;
}

// ---------------------------------------------------------------------------
// Graduation instrumentation (§5.7) — the T3→T4 counters, derived from
// the action records and audit trail. Nothing here grants autonomy; it
// only reports whether a workspace meets the evidence bar.
// ---------------------------------------------------------------------------

export interface LeadRecoveryGraduationStats {
  windowDays: 30;
  decided: number;
  approved: number;
  approvedUnedited: number;
  approvedUneditedPct: number | null;
  rejected: number;
  expired: number;
  sent: number;
  breaches: number;
  criteria: {
    minDecided100: boolean;
    minApprovedUnedited85: boolean;
    zeroBreaches: boolean;
    /** Reply rate vs the pre-agent human baseline cannot be computed
     *  until a baseline is recorded for the workspace; reported as
     *  null (unknown), never fabricated. */
    replyRateVsBaseline: boolean | null;
  };
}

export async function getLeadRecoveryGraduationStats(
  db: LeadRecoveryDb,
  organizationId: string,
  now: Date = new Date()
): Promise<LeadRecoveryGraduationStats> {
  const windowStart = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const actions = await db.revenueAction.findMany({
    where: { organizationId, source: LEAD_RECOVERY_SOURCE },
    orderBy: { createdAt: 'desc' },
  });

  let decided = 0;
  let approved = 0;
  let approvedUnedited = 0;
  let rejected = 0;
  let expired = 0;
  let sent = 0;

  for (const action of actions) {
    const payload = payloadOf(action);
    const decidedAt = payload.decidedAt ? new Date(payload.decidedAt) : null;
    if (action.status === 'COMPLETED') sent++;
    if (decidedAt && decidedAt >= windowStart && payload.decidedByUserId) {
      decided++;
      if (action.status === 'COMPLETED' || payload.state === 'SENT' || payload.state === 'APPROVED_WAITING_WINDOW') {
        approved++;
        if (payload.edited === false) approvedUnedited++;
      }
    }
    if (payload.stopReason === 'REJECTED' && decidedAt && decidedAt >= windowStart) rejected++;
    if (payload.stopReason === 'APPROVAL_EXPIRED') expired++;
  }

  // A breach = a send that actually violated a guardrail. Pre-send
  // checks cancel blocked sends before dispatch, so a breach is only
  // recorded if a sender reports a policy failure after approval.
  const breaches = await db.auditLog.count({
    where: {
      organizationId,
      action: 'LEAD_RECOVERY_SEND_FAILED',
      createdAt: { gte: windowStart },
    },
  }).catch(() => 0);

  const pct = approved > 0 ? Math.round((approvedUnedited / approved) * 1000) / 10 : null;

  return {
    windowDays: 30,
    decided,
    approved,
    approvedUnedited,
    approvedUneditedPct: pct,
    rejected,
    expired,
    sent,
    breaches,
    criteria: {
      minDecided100: decided >= 100,
      minApprovedUnedited85: pct !== null && pct >= 85,
      zeroBreaches: breaches === 0,
      replyRateVsBaseline: null,
    },
  };
}
