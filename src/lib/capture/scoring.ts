/**
 * Tenant knowledge-base / fit / disqualifier scoring (Slice A).
 *
 * Deterministic by design: the same lead evidence against the same tenant
 * config always produces the same verdict, score and reasons. No model
 * call, no opaque AI score. AI may draft a reply elsewhere in the product;
 * a human reviews and sends it — nothing here sends anything.
 *
 * Config persistence needs no schema change: it lives in the existing
 * `Organization.qualificationPolicy` text column. When the column holds
 * JSON with the `closecraftQualification` marker it is the structured
 * config; legacy free-text policies are treated as knowledge-base facts
 * with default fit criteria, so existing tenants keep working untouched.
 *
 * Verdicts persist into `QualificationData.customData.qualification`.
 */

export interface FitCriterion {
  key: string;
  label: string;
  /** Any of these phrases in the lead's words/answers counts as evidence. */
  keywords: string[];
  weight: number;
  /** Required criteria with no evidence push the verdict to NEEDS_INFO. */
  required?: boolean;
}

export interface Disqualifier {
  key: string;
  label: string;
  keywords: string[];
  reason: string;
}

export interface TenantQualificationConfig {
  version: 1;
  /** What the tenant sells, in their words. */
  offer: string;
  /** Knowledge-base facts a human (or a draft) may rely on. Never invented. */
  knowledgeBase: string[];
  fitCriteria: FitCriterion[];
  disqualifiers: Disqualifier[];
  /** Questions a human should ask when evidence is missing. */
  questions: string[];
  /** How this business sounds. Drafts follow it; never generic. */
  tone: string;
  /** Hard rules drafts must never break (no discounts, no medical
   *  advice, never promise admission, ...). One rule per entry. */
  guardrails: string[];
  /** Score at/above which a lead is QUALIFIED (0-100). */
  qualifiedThreshold: number;
  /** Score at/above which a lead is REVIEW rather than NEEDS_INFO. */
  reviewThreshold: number;
}

export type QualificationVerdict = 'QUALIFIED' | 'REVIEW' | 'NEEDS_INFO' | 'DISQUALIFIED';

export interface LeadEvidence {
  message?: string | null;
  /** Form answers / qualification fields, flattened to text by the caller. */
  answersText?: string | null;
  budget?: string | null;
  need?: string | null;
  timeline?: string | null;
  authority?: string | null;
  estimatedValue?: number | null;
  optedOut?: boolean;
}

export interface QualificationResult {
  verdict: QualificationVerdict;
  /** 0-100 deterministic fit score. */
  score: number;
  matched: { key: string; label: string; evidence: string }[];
  missing: { key: string; label: string }[];
  disqualifiedBy: { key: string; label: string; reason: string }[];
  reasons: string[];
  /** The one next step, always owned by a human. */
  nextAction: string;
  scoredAt: string;
  configVersion: number;
}

export const DEFAULT_CONFIG: TenantQualificationConfig = {
  version: 1,
  offer: '',
  knowledgeBase: [],
  fitCriteria: [
    {
      key: 'need', label: 'Has a stated need', weight: 30, required: true,
      keywords: ['need', 'want', 'looking for', 'interested', 'help with', 'problem', 'struggling'],
    },
    {
      key: 'budget', label: 'Budget signal', weight: 25,
      keywords: ['budget', '₦', 'ngn', 'price', 'cost', 'how much', 'pay'],
    },
    {
      key: 'timeline', label: 'Timeline signal', weight: 20,
      keywords: ['urgent', 'asap', 'this week', 'this month', 'soon', 'immediately', 'today'],
    },
    {
      key: 'authority', label: 'Decision-maker signal', weight: 25,
      keywords: ['i own', 'my business', 'my company', 'i run', 'director', 'owner', 'founder', 'manager'],
    },
  ],
  disqualifiers: [
    {
      key: 'opt_out', label: 'Opted out', keywords: ['stop', 'unsubscribe', 'do not contact', 'remove me'],
      reason: 'Prospect asked not to be contacted.',
    },
    {
      key: 'job_seeker', label: 'Job seeker, not a buyer',
      keywords: ['looking for a job', 'i need a job', 'vacancy', 'hiring', 'my cv', 'employment'],
      reason: 'Enquiry is about employment, not buying.',
    },
    {
      key: 'free_only', label: 'Wants it free only',
      keywords: ['free only', 'no budget at all', 'cannot pay anything', "can't pay anything"],
      reason: 'Prospect states they cannot pay.',
    },
  ],
  questions: [
    'What exactly do you need help with?',
    'What budget have you set aside for this?',
    'When do you want to start?',
    'Are you the person who decides on this purchase?',
  ],
  qualifiedThreshold: 60,
  reviewThreshold: 35,
  tone: 'Warm, professional Nigerian business English. Short WhatsApp messages.',
  guardrails: [
    'Never invent prices, discounts, timelines or commitments not stated in the offer, catalogue or knowledge base.',
    'Never promise results, admission, approval or outcomes.',
  ],
};

const MARKER = 'closecraftQualification';

function asStringArray(value: unknown, max = 50): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .map((v) => v.trim().slice(0, 500))
    .slice(0, max);
}

function sanitizeConfig(raw: any): TenantQualificationConfig {
  const fitCriteria: FitCriterion[] = Array.isArray(raw?.fitCriteria)
    ? raw.fitCriteria
        .filter((c: any) => c && typeof c.label === 'string' && c.label.trim())
        .map((c: any, i: number) => ({
          key: typeof c.key === 'string' && c.key.trim() ? c.key.trim().slice(0, 60) : `criterion_${i + 1}`,
          label: c.label.trim().slice(0, 160),
          keywords: asStringArray(c.keywords, 40).map((k) => k.toLowerCase()),
          weight: Math.min(100, Math.max(1, Number(c.weight) || 10)),
          required: Boolean(c.required),
        }))
        .slice(0, 20)
    : DEFAULT_CONFIG.fitCriteria;
  const disqualifiers: Disqualifier[] = Array.isArray(raw?.disqualifiers)
    ? raw.disqualifiers
        .filter((d: any) => d && typeof d.label === 'string' && d.label.trim())
        .map((d: any, i: number) => ({
          key: typeof d.key === 'string' && d.key.trim() ? d.key.trim().slice(0, 60) : `disqualifier_${i + 1}`,
          label: d.label.trim().slice(0, 160),
          keywords: asStringArray(d.keywords, 40).map((k) => k.toLowerCase()),
          reason: typeof d.reason === 'string' && d.reason.trim()
            ? d.reason.trim().slice(0, 300)
            : d.label.trim().slice(0, 300),
        }))
        .slice(0, 20)
    : DEFAULT_CONFIG.disqualifiers;
  const qualifiedThreshold = Math.min(100, Math.max(1, Number(raw?.qualifiedThreshold) || DEFAULT_CONFIG.qualifiedThreshold));
  const reviewThreshold = Math.min(
    qualifiedThreshold,
    Math.max(0, Number(raw?.reviewThreshold) || DEFAULT_CONFIG.reviewThreshold),
  );
  return {
    version: 1,
    offer: typeof raw?.offer === 'string' ? raw.offer.trim().slice(0, 1000) : '',
    knowledgeBase: asStringArray(raw?.knowledgeBase, 100),
    fitCriteria: fitCriteria.length ? fitCriteria : DEFAULT_CONFIG.fitCriteria,
    disqualifiers,
    questions: asStringArray(raw?.questions, 20).length
      ? asStringArray(raw?.questions, 20)
      : DEFAULT_CONFIG.questions,
    tone: typeof raw?.tone === 'string' && raw.tone.trim()
      ? raw.tone.trim().slice(0, 500)
      : DEFAULT_CONFIG.tone,
    guardrails: asStringArray(raw?.guardrails, 30).length
      ? asStringArray(raw?.guardrails, 30)
      : DEFAULT_CONFIG.guardrails,
    qualifiedThreshold,
    reviewThreshold,
  };
}

/** Parse Organization.qualificationPolicy into a config; never throws. */
export function parseQualificationConfig(policy: string | null | undefined): TenantQualificationConfig {
  const text = (policy || '').trim();
  if (!text) return structuredClone(DEFAULT_CONFIG);
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === 'object' && parsed[MARKER]) {
      return sanitizeConfig(parsed[MARKER]);
    }
  } catch {
    // Legacy free-text policy — fall through.
  }
  // Legacy free text is knowledge the tenant wrote; keep it verbatim as a
  // knowledge-base fact and score with the default criteria.
  return { ...structuredClone(DEFAULT_CONFIG), knowledgeBase: [text.slice(0, 4000)] };
}

/** Serialise a config back into the qualificationPolicy column. */
export function serializeQualificationConfig(config: TenantQualificationConfig): string {
  return JSON.stringify({ [MARKER]: sanitizeConfig(config) });
}

export function validateQualificationConfig(input: unknown): {
  ok: boolean;
  config?: TenantQualificationConfig;
  error?: string;
} {
  if (!input || typeof input !== 'object') return { ok: false, error: 'Config object is required.' };
  const config = sanitizeConfig(input);
  if (!config.fitCriteria.some((c) => c.keywords.length > 0)) {
    return { ok: false, error: 'At least one fit criterion needs keywords to match against.' };
  }
  return { ok: true, config };
}

function evidenceText(evidence: LeadEvidence): string {
  return [evidence.message, evidence.answersText, evidence.budget, evidence.need,
    evidence.timeline, evidence.authority]
    .filter(Boolean)
    .join('\n')
    .toLowerCase();
}

/**
 * Score one lead against the tenant config. Deterministic, explainable:
 * every point and every disqualification names its evidence.
 */
export function scoreLead(
  config: TenantQualificationConfig,
  evidence: LeadEvidence,
  now: Date = new Date(),
): QualificationResult {
  const text = evidenceText(evidence);
  const reasons: string[] = [];

  const disqualifiedBy: QualificationResult['disqualifiedBy'] = [];
  if (evidence.optedOut) {
    disqualifiedBy.push({ key: 'opt_out', label: 'Opted out', reason: 'Prospect opted out of marketing.' });
  }
  for (const d of config.disqualifiers) {
    if (d.key === 'opt_out' && evidence.optedOut) continue;
    const hit = d.keywords.find((k) => k && text.includes(k.toLowerCase()));
    if (hit) disqualifiedBy.push({ key: d.key, label: d.label, reason: d.reason });
  }

  const matched: QualificationResult['matched'] = [];
  const missing: QualificationResult['missing'] = [];
  let earned = 0;
  let possible = 0;
  for (const criterion of config.fitCriteria) {
    possible += criterion.weight;
    const hit = criterion.keywords.find((k) => k && text.includes(k.toLowerCase()));
    // A stated estimated value is budget evidence even without keywords.
    const valueHit = criterion.key === 'budget'
      && typeof evidence.estimatedValue === 'number' && evidence.estimatedValue > 0;
    if (hit || valueHit) {
      earned += criterion.weight;
      matched.push({
        key: criterion.key,
        label: criterion.label,
        evidence: hit ? `Matched “${hit}”` : 'Estimated value stated',
      });
    } else {
      missing.push({ key: criterion.key, label: criterion.label });
    }
  }
  const score = possible > 0 ? Math.round((earned / possible) * 100) : 0;
  const missingRequired = config.fitCriteria.filter(
    (c) => c.required && missing.some((m) => m.key === c.key),
  );

  let verdict: QualificationVerdict;
  let nextAction: string;
  if (disqualifiedBy.length > 0) {
    verdict = 'DISQUALIFIED';
    reasons.push(...disqualifiedBy.map((d) => `Disqualified: ${d.reason}`));
    nextAction = 'Human: close politely or archive. Do not keep selling to this lead.';
  } else if (missingRequired.length > 0 && score < config.qualifiedThreshold) {
    verdict = 'NEEDS_INFO';
    reasons.push(`Missing required evidence: ${missingRequired.map((c) => c.label).join(', ')}.`);
    nextAction = `Human: ask — ${config.questions[0] || 'What do you need help with?'}`;
  } else if (score >= config.qualifiedThreshold) {
    verdict = 'QUALIFIED';
    reasons.push(`Fit score ${score}/100 meets the ${config.qualifiedThreshold} threshold.`);
    nextAction = 'Human: reply and offer a booked call. AI may draft; you review and send.';
  } else if (score >= config.reviewThreshold) {
    verdict = 'REVIEW';
    reasons.push(`Fit score ${score}/100 needs a human look before booking.`);
    nextAction = 'Human: review the conversation, then ask the missing questions or book.';
  } else {
    verdict = 'NEEDS_INFO';
    reasons.push(`Fit score ${score}/100 — not enough evidence yet.`);
    nextAction = `Human: ask — ${config.questions[0] || 'What do you need help with?'}`;
  }
  if (matched.length) reasons.push(`Evidence: ${matched.map((m) => m.label).join(', ')}.`);
  if (missing.length && verdict !== 'DISQUALIFIED') {
    reasons.push(`Still unknown: ${missing.map((m) => m.label).join(', ')}.`);
  }

  return {
    verdict,
    score: disqualifiedBy.length > 0 ? Math.min(score, config.reviewThreshold) : score,
    matched,
    missing,
    disqualifiedBy,
    reasons,
    nextAction,
    scoredAt: now.toISOString(),
    configVersion: config.version,
  };
}

/** True when the policy column holds the structured config, not free text. */
export function isStructuredPolicy(policy: string | null | undefined): boolean {
  try {
    const parsed = JSON.parse((policy || '').trim());
    return Boolean(parsed && typeof parsed === 'object' && parsed[MARKER]);
  } catch {
    return false;
  }
}

/**
 * Human-editable text for the legacy Settings textarea: never show raw
 * JSON. Structured configs render as offer + knowledge-base lines.
 */
export function policyToEditableText(policy: string | null | undefined): string {
  if (!isStructuredPolicy(policy)) return policy || '';
  const config = parseQualificationConfig(policy);
  return [config.offer, ...config.knowledgeBase].filter(Boolean).join('\n');
}

/**
 * Apply a Settings free-text save without clobbering a structured
 * config: the text becomes the knowledge base, fit criteria and
 * disqualifiers survive. Legacy tenants keep plain-text storage.
 */
export function applyEditableText(
  existingPolicy: string | null | undefined,
  text: string,
): string {
  if (!isStructuredPolicy(existingPolicy)) return text;
  const config = parseQualificationConfig(existingPolicy);
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  return serializeQualificationConfig({ ...config, knowledgeBase: lines });
}
