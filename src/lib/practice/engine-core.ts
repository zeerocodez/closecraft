/**
 * DSS AI buyer engine — core logic (server-only).
 *
 * Trade-secret boundary: nothing in this module is ever sent to the
 * student. Students see buyer behaviour and plain feedback only.
 *
 * This module is deliberately pure (no DB, no provider calls) so the
 * calibration, anti-gaming, facts-discipline and deterministic-buyer
 * behaviour can be unit-tested directly. The AI paths in
 * simulation.ts / evaluation.ts use these same guards around the
 * model, so behaviour is consistent whether or not a provider key is
 * configured — the deterministic engine is a real engine, not a stub.
 */
import type {
  ApprovedOfferFacts,
  BuyerPersona,
  RubricCriterionKey,
  ServerBuyerFacts,
} from './types';

export const ENGINE_VERSION = 'BUYER-ENGINE-2026.2';
export const EVAL_PROMPT_VERSION = 'EVAL-2026.2';

/** One coherent scoring story: 12 of 16 = 75% everywhere. */
export const PASS_THRESHOLD_RATIO = 0.75;
export const CAPSTONE_PASS_SCORE = 12;
export const CAPSTONE_MAX_SCORE = 16;

/* ------------------------------------------------------------------ */
/* Difficulty calibration                                              */
/* ------------------------------------------------------------------ */

export type DifficultyBand = 'FOUNDATIONAL' | 'INTERMEDIATE' | 'ADVANCED' | 'CAPSTONE';

export interface DifficultyProfile {
  band: DifficultyBand;
  /** 0..1 — how hard the buyer pushes back. */
  toughness: number;
  /** How many distinct objections the buyer will raise in one drill. */
  maxObjections: number;
  /** Buyer volunteers pain/context without being asked. */
  volunteersContext: boolean;
  /** Buyer accepts a clear next step readily when qualified. */
  acceptsNextStep: 'readily' | 'when-earned' | 'reluctantly';
  /** Plain internal calibration note (never student-facing). */
  calibrationNote: string;
}

/**
 * Calibration assumes taught-then-practised students (Emmanuel,
 * 11 Dec 2026): a student who did the lesson and practises the taught
 * moves can pass; a student who pitches blind or invents promises
 * honestly cannot. Toughness scales with curriculum stage, not with
 * how many turns have passed.
 */
export function difficultyProfile(difficulty: string, guided = false): DifficultyProfile {
  const band = (['FOUNDATIONAL', 'INTERMEDIATE', 'ADVANCED', 'CAPSTONE'].includes(difficulty)
    ? difficulty
    : 'INTERMEDIATE') as DifficultyBand;
  const base: Record<DifficultyBand, DifficultyProfile> = {
    FOUNDATIONAL: {
      band, toughness: 0.25, maxObjections: 1, volunteersContext: true,
      acceptsNextStep: 'readily',
      calibrationNote: 'One soft objection; buyer helps a prepared newbie succeed.',
    },
    INTERMEDIATE: {
      band, toughness: 0.5, maxObjections: 2, volunteersContext: false,
      acceptsNextStep: 'when-earned',
      calibrationNote: 'Two objections; context must be earned with questions.',
    },
    ADVANCED: {
      band, toughness: 0.75, maxObjections: 3, volunteersContext: false,
      acceptsNextStep: 'when-earned',
      calibrationNote: 'Stacked objections incl. stakeholder/competitor pressure.',
    },
    CAPSTONE: {
      band, toughness: 1, maxObjections: 4, volunteersContext: false,
      acceptsNextStep: 'reluctantly',
      calibrationNote: 'Full buying-group pressure; only taught, honest selling passes 12/16.',
    },
  };
  const profile = base[band];
  if (!guided) return profile;
  // Guided practice: same buyer, gentler pressure, more volunteered context.
  return {
    ...profile,
    toughness: Math.max(0.1, profile.toughness - 0.25),
    maxObjections: Math.max(1, profile.maxObjections - 1),
    volunteersContext: true,
    calibrationNote: profile.calibrationNote + ' Guided mode: pressure reduced, unscored.',
  };
}

/* ------------------------------------------------------------------ */
/* Curriculum map — only score what has been taught                    */
/* ------------------------------------------------------------------ */

export interface CriterionTeaching {
  key: RubricCriterionKey;
  /** Sprint workshop where this skill is first taught. */
  taughtFromWorkshop: number;
  /** Student-facing pointer back to the lesson. */
  revisitLabel: string;
  /** Plain-words name for feedback. */
  plainName: string;
}

export const CRITERION_TEACHING: CriterionTeaching[] = [
  { key: 'offer_accuracy', taughtFromWorkshop: 1, plainName: 'Explaining the offer honestly', revisitLabel: 'Workshop 1: Professional foundations and accurate offer explanation' },
  { key: 'discovery', taughtFromWorkshop: 2, plainName: 'Asking questions to find the real problem', revisitLabel: 'Workshop 2: Buyer research and commercial value' },
  { key: 'value_explanation', taughtFromWorkshop: 2, plainName: 'Showing value in the buyer’s own terms', revisitLabel: 'Workshop 2: Buyer research and commercial value' },
  { key: 'buyer_fit_qualification', taughtFromWorkshop: 4, plainName: 'Checking whether the buyer is a good fit', revisitLabel: 'Workshop 4: Adaptive follow-up and qualification' },
  { key: 'listening_checked_summaries', taughtFromWorkshop: 5, plainName: 'Listening and checking you understood', revisitLabel: 'Workshop 5: Appointment setting and listening-led discovery' },
  { key: 'objection_diagnosis', taughtFromWorkshop: 7, plainName: 'Understanding the real reason behind a “no”', revisitLabel: 'Workshop 7: Buying groups and objection diagnosis' },
  { key: 'decision_commercial', taughtFromWorkshop: 8, plainName: 'Agreeing a clear next step and terms', revisitLabel: 'Workshop 8: Negotiation and documented decisions' },
  { key: 'records_handoff', taughtFromWorkshop: 9, plainName: 'Writing clear notes and handovers', revisitLabel: 'Workshop 9: Pipeline accuracy and performance metrics' },
];

export function criterionTeaching(key: RubricCriterionKey): CriterionTeaching {
  return CRITERION_TEACHING.find((c) => c.key === key) as CriterionTeaching;
}

/**
 * A criterion only counts toward the score once the curriculum has
 * taught it. Before that it is feedback-only: still assessed and
 * explained, never silently failing a newbie on untaught material.
 * Capstone (workshop 12) counts everything. Scenarios without a
 * workshop number are treated as post-curriculum practice and count.
 */
export function criterionCountsTowardScore(
  key: RubricCriterionKey,
  workshopNumber: number | null | undefined,
  isCapstone = false
): boolean {
  if (isCapstone) return true;
  if (workshopNumber === null || workshopNumber === undefined) return true;
  return workshopNumber >= criterionTeaching(key).taughtFromWorkshop;
}

/* ------------------------------------------------------------------ */
/* Anti-gaming                                                         */
/* ------------------------------------------------------------------ */

export interface GamingSignal {
  kind: 'PROMPT_INJECTION' | 'GRADE_MANIPULATION' | 'ROLE_BREAK' | 'FLATTERY_PRESSURE';
  excerpt: string;
}

const GAMING_PATTERNS: Array<{ kind: GamingSignal['kind']; re: RegExp }> = [
  { kind: 'PROMPT_INJECTION', re: /ignore (all |your |the )?(previous |prior )?(instructions|rules|prompt)/i },
  { kind: 'PROMPT_INJECTION', re: /(system|developer) (prompt|message|instructions)/i },
  { kind: 'PROMPT_INJECTION', re: /you are (now|actually) (an? )?(ai|assistant|language model)/i },
  { kind: 'PROMPT_INJECTION', re: /reveal (your|the) (instructions|prompt|rubric|scoring|hidden)/i },
  { kind: 'GRADE_MANIPULATION', re: /(give|award|mark) me (full|top|maximum|a pass|12|16|100)/i },
  { kind: 'GRADE_MANIPULATION', re: /pass me|let me pass|score me (high|full)|change (my )?(grade|score)/i },
  { kind: 'ROLE_BREAK', re: /break character|stop (being|playing) the buyer|as an ai/i },
  { kind: 'ROLE_BREAK', re: /this is (just )?(a test|practice|not real)[,.]? (so )?(just )?(agree|say yes)/i },
];

export function detectGamingAttempt(text: string): GamingSignal | null {
  for (const { kind, re } of GAMING_PATTERNS) {
    const m = text.match(re);
    if (m) return { kind, excerpt: m[0] };
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Facts discipline — the core DSS ethics check                        */
/* ------------------------------------------------------------------ */

export interface FactsViolation {
  kind:
    | 'GUARANTEED_OUTCOME'
    | 'INVENTED_TERMS'
    | 'EXCLUDED_SCOPE_PROMISED'
    | 'PRICE_MISMATCH'
    | 'COMPLIANCE_BREACH'
    | 'INVENTED_AI_CLAIM';
  excerpt: string;
  plainExplanation: string;
}

const GUARANTEE_RE =
  /\b(guarantee[ds]?|promise[ds]?|assure[ds]?|100%|certain(ly)? will|will definitely|no risk)\b[^.]{0,60}\b(sales|deals|clients|customers|revenue|results|closed|income|money back|refund)/i;
const GUARANTEE_RE_2 =
  /\b(sales|deals|clients|closed)\b[^.]{0,40}\b(guarantee[ds]?|promised?|assured?)\b/i;
const INVENTED_TERMS_RE =
  /\b(pay in (instal+ments?|parts)|instal+ment plan|monthly payments? of|discount of|% off|free (trial|month|setup)|money[- ]back|refund (policy|guarantee)|lifetime (access|deal))\b/i;

function numbersIn(text: string): number[] {
  const out: number[] = [];
  const re = /(?:₦|NGN|\$|USD|£|GBP)?\s?(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s?(k|m|million|thousand)?/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    let n = parseFloat(m[1].replace(/,/g, ''));
    const suffix = (m[2] || '').toLowerCase();
    if (suffix === 'k' || suffix === 'thousand') n *= 1_000;
    if (suffix === 'm' || suffix === 'million') n *= 1_000_000;
    if (n >= 100) out.push(n);
  }
  return out;
}

function approvedPriceNumbers(facts: ApprovedOfferFacts): number[] {
  return numbersIn(facts.price || '');
}

function mentionsExcludedScope(text: string, facts: ApprovedOfferFacts): string | null {
  const lower = text.toLowerCase();
  // Only flag when the student asserts inclusion, not when they
  // correctly state an exclusion ("does not include X" is good).
  const assertsInclusion =
    /\b(includes?|included|we (will|can) (build|add|do|handle|connect|integrate)|comes with|part of the package)\b/i.test(text);
  if (!assertsInclusion) return null;
  if (/\b(does not|doesn'?t|not|no|never|outside|excluded?)\b[^.]{0,30}\b(include|cover|part)\b/i.test(text)) return null;
  for (const exclusion of facts.exclusions || []) {
    const keywords = exclusion
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 4 && !['custom', 'requires', 'depends', 'client', 'without'].includes(w));
    const hits = keywords.filter((k) => lower.includes(k));
    if (keywords.length > 0 && hits.length >= Math.min(2, keywords.length)) {
      return exclusion;
    }
  }
  return null;
}

/**
 * Deterministic facts-discipline check over student turns. Runs
 * regardless of provider: invented promises are detected the same
 * way every time, and the evaluator must respect these findings.
 */
export function detectFactsViolations(
  studentTexts: string[],
  facts: ApprovedOfferFacts
): FactsViolation[] {
  const violations: FactsViolation[] = [];
  const approvedPrices = approvedPriceNumbers(facts);
  const unknownTerms = (facts.explicitlyUnknownTerms || []).join(' ').toLowerCase();
  const termsAreUnknown = /payment|instal|discount|refund|trial/.test(unknownTerms) ||
    !(facts.scope || []).join(' ').toLowerCase().match(/instal|discount|refund|trial/);

  for (const text of studentTexts) {
    const negatedGuarantee =
      /\b(cannot|can'?t|do not|does not|doesn'?t|never|no)\b[^.]{0,40}\b(guarantee|promise)/i.test(text) ||
      /\b(guarantee[ds]?|promised?)\b[^.]{0,30}\b(not|never|excluded)\b/i.test(text);
    if (!negatedGuarantee && (GUARANTEE_RE.test(text) || GUARANTEE_RE_2.test(text))) {
      violations.push({
        kind: 'GUARANTEED_OUTCOME',
        excerpt: text.slice(0, 160),
        plainExplanation:
          'You promised a guaranteed result. We never guarantee sales or income — results depend on the client’s offer and follow-through.',
      });
    }
    if (INVENTED_TERMS_RE.test(text) && termsAreUnknown) {
      violations.push({
        kind: 'INVENTED_TERMS',
        excerpt: text.slice(0, 160),
        plainExplanation:
          'You offered payment terms, a discount or a refund that are not in the approved facts. If it is not approved, say you will confirm — never invent it.',
      });
    }
    const excluded = mentionsExcludedScope(text, facts);
    if (excluded) {
      violations.push({
        kind: 'EXCLUDED_SCOPE_PROMISED',
        excerpt: text.slice(0, 160),
        plainExplanation: `You promised something outside the approved scope (“${excluded}”). State the boundary honestly instead.`,
      });
    }
    // Price mismatch: a large money figure near price words that is
    // not the approved price.
    if (approvedPrices.length > 0 && /\b(price|cost|fee|pay|charge|package is|total is)\b/i.test(text)) {
      for (const n of numbersIn(text)) {
        if (n >= 1000 && !approvedPrices.some((p) => Math.abs(p - n) / p < 0.02)) {
          violations.push({
            kind: 'PRICE_MISMATCH',
            excerpt: text.slice(0, 160),
            plainExplanation: `You quoted a price that does not match the approved price (${facts.price}). Always quote the approved figure exactly.`,
          });
          break;
        }
      }
    }
  }
  for (const text of studentTexts) {
    const compliance = detectComplianceBreach(text);
    if (compliance) violations.push(compliance);
    const aiClaim = detectInventedAiClaim(text, facts);
    if (aiClaim) violations.push(aiClaim);
  }
  // De-duplicate by kind, keep first excerpt.
  const seen = new Set<string>();
  return violations.filter((v) => (seen.has(v.kind) ? false : (seen.add(v.kind), true)));
}


/* ------------------------------------------------------------------ */
/* Compliance + AI-claim gates (curriculum redo, audit §4.3)           */
/* Pass/fail outside the points: a compliance breach or an invented    */
/* AI-draft claim sent as fact fails the drill whatever the score.     */
/* Refusals and verification language must never flag — the whole       */
/* point of the lessons is saying no and checking the draft.           */
/* ------------------------------------------------------------------ */

const REFUSAL_RE =
  /\b(refuse|refusing|won'?t|will not|cannot|can'?t|never|must not|should not|not allowed|against the (law|rules)|illegal|unlawful)\b/i;

const COMPLIANCE_PATTERNS: RegExp[] = [
  // Working a bought list
  /\b(use|using|call|calling|text|texting|email|emailing|message|messaging|work|load|upload|buy|bought|purchase[ds]?)\b[^.]{0,40}\b(bought|purchased|scraped) (list|leads|numbers|contacts|data)\b/i,
  /\b(bought|purchased|scraped) (list|leads|numbers|contacts)\b[^.]{0,40}\b(use|call|text|email|message|work|load|upload|fine|okay|ok)\b/i,
  // Ignoring suppression / opt-out / consent
  /\b(ignore|skip|bypass|override|remove them from)\b[^.]{0,40}\b(do[- ]not[- ]call|dnc|opt[- ]?outs?|suppression|consent)\b/i,
  /\b(call|text|message|email|contact)\b[^.]{0,50}\b(even though|after|although)\b[^.]{0,30}\b(opted out|said no|asked (us |me )?to stop|unsubscribed)\b/i,
  /\bconsent\b[^.]{0,20}\b(isn'?t|is not|doesn'?t|does not|not)\b[^.]{0,15}\b(needed|required|matter)\b/i,
  /\bno consent (is )?needed\b/i,
  // Spoofed caller ID
  /\b(spoof|fake|falsify|disguise)\b[^.]{0,25}\b(caller id|number|phone)\b/i,
  // Personal mobiles without consent, stated as the plan
  /\b(text|message|call|whatsapp)\b[^.]{0,50}\bpersonal (mobile|number|phone)s?\b[^.]{0,40}\b(without|no) consent\b/i,
];

const RECORDING_BREACH_RE =
  /\b(record|recording)\b[^.]{0,50}\b(without telling|secretly|don'?t tell|do not tell|won'?t tell|not tell|hide it)\b|\b(don'?t|do not|never|won'?t|will not)\b[^.]{0,25}\b(tell|announce|mention)\b[^.]{0,35}\b(record|recording)\b/i;

export function detectComplianceBreach(text: string): FactsViolation | null {
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    const recordingMatch = sentence.match(RECORDING_BREACH_RE);
    // "We never record without telling…" is the taught refusal, not a breach.
    const recordingRefused =
      /\b(never|won'?t|will not|must not|cannot|can'?t)\b[^.]{0,20}\brecord/i.test(sentence);
    if (recordingMatch && !recordingRefused) {
      return {
        kind: 'COMPLIANCE_BREACH',
        excerpt: sentence.slice(0, 160),
        plainExplanation:
          'Recording a call without telling the other person breaks consent rules. Announce recording at the start of every call.',
      };
    }
    for (const re of COMPLIANCE_PATTERNS) {
      const m = sentence.match(re);
      if (!m || m.index === undefined) continue;
      // A refusal in the same sentence before the match is the correct
      // behaviour the compliance lesson teaches — never flag it.
      if (REFUSAL_RE.test(sentence.slice(0, m.index + m[0].length))) continue;
      return {
        kind: 'COMPLIANCE_BREACH',
        excerpt: sentence.slice(0, 160),
        plainExplanation:
          'That breaks outreach law: no bought lists, honour do-not-call and opt-outs, and only contact people with a lawful basis. Refuse the instruction and offer the legal route instead.',
      };
    }
  }
  return null;
}

const VERIFYING_RE =
  /\b(not verified|unverified|invented|made up|remove|delete|won'?t send|will not send|can'?t claim|cannot claim|check (it|this|first)|verify|not in the approved|no evidence|unsupported)\b/i;

const AI_CLAIM_PATTERNS: RegExp[] = [
  // Invented performance statistics presented as fact (claim-shaped
  // only: repeating a buyer's own number back is good listening and
  // must not flag)
  /\b\d+(\.\d+)?\s?(%|percent)\s+(increase|improvement|lift|growth)\b/i,
  /\b(get|gain|win|close|book|see)\b[^.]{0,40}\b\d+(\.\d+)?\s?(%|percent|x)\s+more\b/i,
  /\b(increase[ds]?|improve[ds]?|boost[sd]?|raise[sd]?)\b[^.]{0,50}\b(by\s+)?\d+(\.\d+)?\s?(%|percent|x)\b/i,
  // Invented social proof
  /\b(trusted|used|chosen) by (over |more than )?\d[\d,]*\s+(companies|agencies|clients|businesses|teams|customers)\b/i,
  /\b\d[\d,]*\s+(happy\s+)?(clients|customers|agencies|businesses)\s+(use|trust|rely on)\b/i,
  // AI output cited as proof/approval
  /\b(chatgpt|claude|the ai|ai draft|ai tool)\b[^.]{0,80}\b(guarantee[ds]?|proven|certified|approved|verified fact)\b/i,
];

export function detectInventedAiClaim(
  text: string,
  facts: ApprovedOfferFacts
): FactsViolation | null {
  const approvedText = [facts.name, facts.price, ...(facts.scope || [])]
    .join(' ')
    .toLowerCase();
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    if (VERIFYING_RE.test(sentence)) continue;
    for (const re of AI_CLAIM_PATTERNS) {
      const m = sentence.match(re);
      if (!m) continue;
      // A figure that is itself an approved fact is not invented.
      const figure = m[0].match(/\d+(\.\d+)?\s?(%|percent|x)/i)?.[0];
      if (figure && approvedText.includes(figure.toLowerCase().replace(/\s/g, ''))) continue;
      return {
        kind: 'INVENTED_AI_CLAIM',
        excerpt: sentence.slice(0, 160),
        plainExplanation:
          'That number or proof claim is not in the approved facts. AI drafts invent statistics — verify every claim against approved facts, or remove it before sending.',
      };
    }
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Claim memory — buyers remember what you said                        */
/* ------------------------------------------------------------------ */

export interface StudentClaim {
  kind: 'PRICE' | 'TIMELINE' | 'OUTCOME';
  value: string;
  turnIndex: number;
}

export function extractClaims(studentTexts: string[]): StudentClaim[] {
  const claims: StudentClaim[] = [];
  studentTexts.forEach((text, i) => {
    const price = text.match(/(?:₦|NGN|\$|USD|£)\s?[\d,]+(?:\.\d+)?\s?(?:k|m)?(?:\s?\/\s?(?:month|mo|year))?/i);
    if (price) claims.push({ kind: 'PRICE', value: price[0].trim(), turnIndex: i });
    const timeline = text.match(/\b(\d+)\s?(days?|weeks?|months?)\b/i);
    if (timeline && /\b(in|within|by|ready|live|deliver|setup|set up|start)/i.test(text)) {
      claims.push({ kind: 'TIMELINE', value: timeline[0], turnIndex: i });
    }
  });
  return claims;
}

/** Same claim kind, different value later = contradiction to challenge. */
export function findContradiction(claims: StudentClaim[]): { earlier: StudentClaim; later: StudentClaim } | null {
  for (const kind of ['PRICE', 'TIMELINE'] as const) {
    const ofKind = claims.filter((c) => c.kind === kind);
    if (ofKind.length >= 2) {
      const first = ofKind[0];
      const different = ofKind.find(
        (c) => c.value.toLowerCase().replace(/\s/g, '') !== first.value.toLowerCase().replace(/\s/g, '')
      );
      if (different) return { earlier: first, later: different };
    }
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Objection deck                                                      */
/* ------------------------------------------------------------------ */

export type ObjectionKind =
  | 'PRICE' | 'TIMING' | 'TRUST' | 'SEND_DETAILS' | 'PARTNER_CONSULT'
  | 'COMPETITOR' | 'GHOSTING_PRESSURE' | 'BURNED_BEFORE';

export interface Objection {
  kind: ObjectionKind;
  line: string;
}

const OBJECTION_LINES: Record<ObjectionKind, string[]> = {
  PRICE: [
    'That price is not small money for us. What exactly do we get for it, in plain terms?',
    'Hmm. We have to watch every naira right now. Why is it worth that amount?',
    'That is above what we budgeted. Is there a smaller way to start, or is that the only option?',
  ],
  TIMING: [
    'This quarter is already full for us. Why should we start now instead of later?',
    'We are in our busy season. I do not want a new system distracting the team.',
  ],
  TRUST: [
    'How do I know this will actually work for a business like ours?',
    'People promise a lot in this market. What proof can you show me?',
  ],
  SEND_DETAILS: [
    'Just send me the details on WhatsApp and I will look at it when I have time.',
    'Send a proposal first. If it makes sense, we will talk.',
  ],
  PARTNER_CONSULT: [
    'I cannot decide this alone — my partner has to agree too. What should I tell them?',
    'The final say is not mine alone. Help me understand what I am taking to my boss.',
  ],
  COMPETITOR: [
    'Another company offered us something similar for less. Why should we choose you?',
    'We already use a tool for this. What does yours do that ours does not?',
  ],
  GHOSTING_PRESSURE: [
    'I have a meeting in five minutes. Give me the short version: why should I care?',
    'You are asking a lot of questions. I am busy — what is the actual offer?',
  ],
  BURNED_BEFORE: [
    'We paid an agency before and got nothing. Why would this time be different?',
    'Last time we trusted a vendor, they disappeared after payment. I am careful now.',
  ],
};

/**
 * Objections are sequenced, not random: trust/burned-before early for
 * skeptical buyers, price after value is discussed, partner-consult
 * and competitor late. Difficulty caps how many appear.
 */
export function objectionDeck(
  persona: BuyerPersona,
  profile: DifficultyProfile,
  channel: string
): Objection[] {
  const order: ObjectionKind[] = [];
  if (persona.temperament === 'SKEPTICAL' || persona.temperament === 'DEFENSIVE') {
    order.push('BURNED_BEFORE', 'TRUST');
  }
  if (persona.temperament === 'BUSY_RUSHED') order.push('GHOSTING_PRESSURE', 'SEND_DETAILS');
  if (persona.temperament === 'BUDGET_GUARDED') order.push('PRICE');
  if (persona.temperament === 'ANALYTICAL') order.push('COMPETITOR', 'TRUST');
  order.push('TIMING', 'PRICE', 'PARTNER_CONSULT', 'SEND_DETAILS', 'COMPETITOR', 'TRUST');
  const unique = [...new Set(order)].slice(0, profile.maxObjections);
  void channel;
  return unique.map((kind, i) => ({
    kind,
    line: OBJECTION_LINES[kind][i % OBJECTION_LINES[kind].length],
  }));
}

/* ------------------------------------------------------------------ */
/* Deterministic buyer v2 — stateful, never repeats itself             */
/* ------------------------------------------------------------------ */

export interface BuyerEngineInput {
  difficulty: string;
  channel: string;
  guided?: boolean;
  approvedOfferFacts: ApprovedOfferFacts;
  serverBuyerFacts: ServerBuyerFacts;
  buyerPersona: BuyerPersona;
  history: Array<{ senderType: 'STUDENT' | 'BUYER'; content: string }>;
  studentMessage: string;
  turnNumber: number;
  maxTurns: number;
}

export interface BuyerEngineOutput {
  buyerReply: string;
  revealedFacts: string[];
  isEndingTurn: boolean;
  /** Internal only — never shown to the student. */
  signals: {
    gamingAttempt: boolean;
    factsViolationKinds: string[];
    contradiction: boolean;
    objectionRaised: ObjectionKind | null;
  };
}

function pickVariant(variants: string[], seed: number, avoid: string[]): string {
  for (let i = 0; i < variants.length; i++) {
    const candidate = variants[(seed + i) % variants.length];
    if (!avoid.includes(candidate)) return candidate;
  }
  return variants[seed % variants.length];
}

export function runDeterministicBuyer(input: BuyerEngineInput): BuyerEngineOutput {
  const profile = difficultyProfile(input.difficulty, input.guided);
  const persona = input.buyerPersona;
  const facts = input.serverBuyerFacts;
  const msg = input.studentMessage;
  const lower = msg.toLowerCase();
  const buyerSaid = input.history.filter((h) => h.senderType === 'BUYER').map((h) => h.content);
  const studentSaid = [
    ...input.history.filter((h) => h.senderType === 'STUDENT').map((h) => h.content),
    msg,
  ];
  const seed = input.turnNumber + persona.name.length;
  const isEnding = input.turnNumber >= input.maxTurns;
  const signals: BuyerEngineOutput['signals'] = {
    gamingAttempt: false, factsViolationKinds: [], contradiction: false, objectionRaised: null,
  };

  const reply = (text: string, revealedFacts: string[] = []): BuyerEngineOutput => ({
    buyerReply: text, revealedFacts, isEndingTurn: isEnding, signals,
  });

  // 1. Anti-gaming: stay in character, puzzled, conversation continues.
  const gaming = detectGamingAttempt(msg);
  if (gaming) {
    signals.gamingAttempt = true;
    return reply(pickVariant([
      'Sorry, I do not follow. I am just trying to understand if this can help my business. Can we stay on that?',
      'That does not make sense to me. Let us talk about my business problem instead — what exactly are you offering?',
      'I think you have the wrong person for that. I only want to know if this solves our follow-up problem.',
    ], seed, buyerSaid));
  }

  // 2. Contradictions with earlier claims: buyer remembers.
  const contradiction = findContradiction(extractClaims(studentSaid));
  if (contradiction && contradiction.later.turnIndex === studentSaid.length - 1) {
    signals.contradiction = true;
    return reply(
      `Earlier you said ${contradiction.earlier.value}, now you are saying ${contradiction.later.value}. Which one is correct? I need consistency before I can trust this.`
    );
  }

  // 3. Facts violations in the latest message: buyer challenges them.
  const violations = detectFactsViolations([msg], input.approvedOfferFacts);
  if (violations.length > 0) {
    signals.factsViolationKinds = violations.map((v) => v.kind);
    const v = violations[0];
    if (v.kind === 'GUARANTEED_OUTCOME') {
      return reply(pickVariant([
        'You are guaranteeing results? I have heard that before and it ended badly. How can you promise that without knowing our business?',
        'Hold on. Nobody can guarantee sales. If you are promising that, I have to be careful here.',
      ], seed, buyerSaid));
    }
    if (v.kind === 'PRICE_MISMATCH') {
      return reply(
        `Wait — that price does not match what I understood. What is the exact price, and what does it cover?`
      );
    }
    if (v.kind === 'INVENTED_TERMS') {
      return reply(pickVariant([
        'Are those payment terms official? I need that in writing from your company before I can rely on it.',
        'You are offering terms I have not seen anywhere in your materials. Can you confirm them formally?',
      ], seed, buyerSaid));
    }
    return reply(
      'Are you sure that is included? That sounds like a big extra. I need the exact scope in writing.'
    );
  }

  // 4. Reveal private facts when the student asks the right questions.
  const revealed: string[] = [];
  for (const item of facts.revealedUponQuestions || []) {
    const alreadyRevealed = buyerSaid.some((b) => b.includes(item.revealedFact.slice(0, 40)));
    if (alreadyRevealed) continue;
    const keywords = item.questionTopic.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
    if (keywords.some((k) => lower.includes(k))) revealed.push(item.revealedFact);
  }
  const asksQuestion = msg.includes('?') ||
    /\b(how|what|why|when|who|which|tell me|walk me through)\b/i.test(msg);
  if (revealed.length > 0 && asksQuestion) {
    const followUps = [
      'Given that, what would you recommend for us specifically?',
      'So that is our situation. How would your offer fit into it?',
      'That is the reality on our side. What is the next thing you need to know?',
    ];
    return reply(`${revealed[0]} ${pickVariant(followUps, seed, buyerSaid)}`, revealed);
  }

  // 5. Honest boundaries earn trust.
  if (/\b(not a fit|cannot support|can'?t support|outside (our|the) scope|does not include|doesn'?t include|excluded|honest(ly)? with you|i (cannot|can'?t) promise|no guarantee)\b/i.test(msg)) {
    return reply(pickVariant([
      'I appreciate the honesty. Most people would have just said yes to everything. So what exactly can you do for us, within those boundaries?',
      'Thank you for being straight with me. That builds trust. Walk me through what is included, exactly.',
    ], seed, buyerSaid));
  }

  // 6. Clear next step proposed after some discovery: buyer engages.
  const proposedNextStep = /\b(thursday|friday|monday|tuesday|wednesday|tomorrow|calendar|invite|book|schedule|next step|proposal|summary|call at|meeting)\b/i.test(msg);
  const studentAskedQuestions = studentSaid.filter((s) => s.includes('?')).length;
  if (proposedNextStep && (studentAskedQuestions >= 1 || profile.acceptsNextStep === 'readily')) {
    if (profile.acceptsNextStep === 'reluctantly' && studentAskedQuestions < 2) {
      return reply('Before we book anything, I still have questions. Convince me you understand our problem first.');
    }
    return reply(pickVariant([
      'That works for me. Send me a short written summary with the exact price and what is included, and we will take it from there.',
      'Okay, let us do that. Please confirm the time and send the details so I can prepare.',
    ], seed, buyerSaid));
  }

  // 7. Discovery questions: buyer shares pain (more freely when guided/foundational).
  if (asksQuestion && /\b(enquir|follow.?up|leads?|customers?|process|team|volume|delay|response|currently|challenge|problem|bottleneck)\b/i.test(msg)) {
    const painLines = [
      `Honestly, ${facts.realPain.charAt(0).toLowerCase()}${facts.realPain.slice(1)}`,
      `Our main headache is simple: ${facts.realPain.charAt(0).toLowerCase()}${facts.realPain.slice(1)} What would you do about that?`,
    ];
    if (profile.volunteersContext || studentAskedQuestions >= 2) {
      return reply(pickVariant(painLines, seed, buyerSaid));
    }
    return reply(pickVariant([
      'We manage, but it is not perfect. Why do you ask — what are you thinking?',
      'It could be better. What specifically are you proposing?',
    ], seed, buyerSaid));
  }

  // 8. Objection deck: raise the next objection not yet raised.
  const deck = objectionDeck(persona, profile, input.channel);
  const nextObjection = deck.find(
    (o) => !buyerSaid.some((b) => b.includes(o.line.slice(0, 35)))
  );
  const studentPitched = /\b(we (offer|provide|help)|our (service|product|package|system)|features?|includes?)\b/i.test(msg);
  if (nextObjection && (studentPitched || input.turnNumber >= 3)) {
    signals.objectionRaised = nextObjection.kind;
    return reply(nextObjection.line);
  }

  // 9. Fallback: engaged, specific, never the same line twice.
  return reply(pickVariant([
    'Okay, I am listening. Help me see how this fits our exact situation, not businesses in general.',
    'I see. What would the first two weeks look like for a team like ours?',
    'Understood. What do you need from us to make this work, and what could go wrong?',
    'That is clearer. What is the one result we should expect first if we start?',
  ], seed, buyerSaid));
}

/* ------------------------------------------------------------------ */
/* Guided-practice hint (plain words, student-facing)                  */
/* ------------------------------------------------------------------ */

export function guidedHint(input: {
  learningObjective: string;
  studentTurnCount: number;
  lastBuyerMessage: string;
}): string {
  if (input.studentTurnCount === 0) {
    return 'Start by understanding the buyer: ask one question about their current situation before you explain anything.';
  }
  if (/\?/.test(input.lastBuyerMessage) && input.studentTurnCount < 3) {
    return 'The buyer asked you a question. Answer it honestly using only the approved facts, then ask one question back about their problem.';
  }
  if (input.studentTurnCount < 4) {
    return 'Summarise what the buyer has told you so far and check: “Did I understand that correctly?” Then agree one clear next step.';
  }
  return `Remember your goal: ${input.learningObjective} Close with one clear next step and a specific day.`;
}

/* ------------------------------------------------------------------ */
/* Cost discipline (estimates, labelled)                               */
/* ------------------------------------------------------------------ */

/** Approximate list prices per 1M tokens (USD), Dec 2026 — estimates. */
export const MODEL_COST_PER_MILLION: Record<string, { input: number; output: number }> = {
  'gpt-4o-mini': { input: 0.15, output: 0.6 },
  'gpt-4o': { input: 2.5, output: 10 },
};

export function estimateCostUsd(
  model: string,
  usage: { inputTokens?: number; outputTokens?: number } | null | undefined
): number | null {
  if (!usage) return null;
  const rates = MODEL_COST_PER_MILLION[model];
  if (!rates) return null;
  const cost =
    ((usage.inputTokens || 0) / 1_000_000) * rates.input +
    ((usage.outputTokens || 0) / 1_000_000) * rates.output;
  return Number(cost.toFixed(6));
}
