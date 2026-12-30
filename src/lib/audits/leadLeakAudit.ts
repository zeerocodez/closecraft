/**
 * Lead Leak Teardown / Audit — pure domain logic (30 Dec 2026).
 *
 * Mirrors the standalone checklist tool + SOP in
 * workspace/closecraft-fixes/audit-platform/ so an audit scored on a
 * phone exports/imports losslessly, and the admin workspace, the
 * report and the tests all share one definition of zones, weights,
 * the Sprint fit gate and the ₦50,000 credit.
 *
 * Rules that must never drift:
 * - One pathway, one price for everybody: Sprint ₦150,000
 *   (50% start / 50% ads-live). No founding tier.
 * - The 20-qualified-booked-calls guarantee is quoted ONLY when every
 *   fit-gate item passes, with its conditions in writing.
 * - Ticket floor ₦150,000. Sprint fee ₦150,000
 *   + ads ≥₦150,000/30 days = ₦300,000 client cash; guarantee floor
 *   20 booked calls. Ticket under ₦150,000, or margin/close-rate
 *   maths that cannot cover that cash at the floor: bundle/LTV, or
 *   Ads-Only / Audit route — do not quote the guarantee.
 * - Audit fee ₦50,000 credited ONCE toward Sprint/Pilot/Setup
 *   starting within 30 days of delivery; not cash-refundable,
 *   does not stack.
 * - Unmeasured funnel stages are named unmeasured, never guessed.
 *   Every rate carries its denominator.
 */

import { sanitizeOffer, offerGrade, offerReportLines, EMPTY_OFFER, type OfferInput } from './offerGrading';
export type { OfferInput };

export const AUDIT_FEE_NGN = 50000;
export const SPRINT_PRICE_NGN = 150000;
export const TICKET_FLOOR_NGN = 150000;
export const AD_SPEND_FLOOR_NGN = 150000;
export const GUARANTEED_BOOKED_CALLS = 20;
export const SPRINT_DAYS = 30;
export const CREDIT_WINDOW_DAYS = 30;
/** International (USD via Grey Business invoice) equivalents. */
export const AUDIT_FEE_USD = 149;
export const SPRINT_PRICE_USD = 599;
export const TICKET_FLOOR_USD = 750;
export const AD_SPEND_FLOOR_USD = 500;
export type AuditCurrency = 'NGN' | 'USD';

export type AuditMode = 'TEARDOWN' | 'AUDIT';
export type AuditStatus =
  | 'DRAFT'
  | 'IN_PROGRESS'
  | 'DELIVERED'
  | 'CONVERTED'
  | 'CLOSED_NO_FIT';

export interface AuditZone {
  name: string;
  weight: number;
  items: string[];
}

/** 8 leak zones, weights sum to 100. Item keys are `${zoneIndex}-${itemIndex}`. */
export const AUDIT_ZONES: AuditZone[] = [
  { name: 'Offer & ticket', weight: 15, items: [
    'Proven offer already selling (not an idea)',
    'Ticket ≥₦150,000 or clear bundle/first-year-value path to it',
    'One clear buyer + outcome in one sentence',
    'Price & top objections defined in writing',
  ] },
  { name: 'Ads & creative', weight: 15, items: [
    'Ads live now, one offer / one audience',
    'Hook lands in first 3 seconds / first line',
    'Creative promise matches landing promise',
    'Spend enough to learn; no policy-risk claims',
  ] },
  { name: 'Landing / funnel', weight: 15, items: [
    'One page, one offer, one CTA',
    'Value + next step clear in 10 seconds',
    'Mobile-first, fast, CTA above the fold',
    'Real proof only — nothing invented',
  ] },
  { name: 'Capture & tracking', weight: 10, items: [
    'Every enquiry lands in one place',
    'Source tagged (UTM / ref) per lead',
    'Pixel/CAPI or lead events firing',
    'No lead living only in a personal phone',
  ] },
  { name: 'Speed to lead', weight: 15, items: [
    'Median first response under 5 minutes',
    'Nights & weekends covered or honestly set',
    'Auto-acknowledgement sets expectation',
    'Speed measured, not guessed',
  ] },
  { name: 'WhatsApp qualification', weight: 15, items: [
    'Approved qualifying questions used',
    'Prices/facts only from approved sheet',
    'Disqualifiers clear; STOP honoured',
    'Named human sends/books; escalation owner',
  ] },
  { name: 'Booking & show', weight: 10, items: [
    'Real calendar, capacity for 20 calls / 30 days',
    'Confirmation + reminders sent',
    'Bounded no-show recovery',
    'Named closer; showed/closed recorded',
  ] },
  { name: 'Follow-up & CRM', weight: 5, items: [
    'Non-repliers chased (bounded touches)',
    'Zero-follow-up share known',
    'Pipeline stages kept current',
    'Weekly scorecard with denominators',
  ] },
];

/** Sprint fit gate — ALL must hold before the guarantee is quoted. */
export const FIT_GATE: string[] = [
  'Proven offer already selling',
  'Ticket ≥₦150,000 (or written bundle/first-year-value equivalent), margin ≥60%, and show/close maths covering ₦300,000 cash at 20 booked calls',
  '≥₦150,000 ad spend direct to Meta (₦5,000/day × 30); projected cost/qualified booked call ≤₦7,500 (else raise ad floor to 20 × projected CPQB, or no guarantee)',
  '1 offer / 1 location / 150-lead cap accepted',
  'Calendar capacity + named closer + escalation owner',
  'Approvals within 48 hours',
  'Decision-maker on the call',
  'Documents + authorised admin + client payment method',
  'Client funds ads at agreed daily rate during any free extension',
];

export const FUNNEL_STAGES = [
  'Received', 'Contacted', 'Delivered', 'Replied',
  'Qualified', 'Booked', 'Showed', 'Closed',
] as const;

export type ScoreMap = Record<string, number>; // 0 absent, 1 partial, 2 strong, -1 N/A
export type EvidenceMap = Record<string, string>;
export type FitGateMap = Record<string, boolean>;
export type FunnelMap = Record<string, number | null>;

export interface AuditPayload {
  mode: AuditMode;
  business: string;
  contact: string;
  windowLabel: string;
  ticketNgn: number | null;
  adSpendNgn: number | null;
  scores: ScoreMap;
  evidence: EvidenceMap;
  fitGate: FitGateMap;
  funnel: FunnelMap;
  nextStep: string;
  offer: OfferInput;
}

export const TOTAL_ITEMS = AUDIT_ZONES.reduce((a, z) => a + z.items.length, 0);

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function cleanText(v: unknown, max = 300): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

function cleanMoney(v: unknown): number | null {
  const n = typeof v === 'string' ? Number(v.replace(/[^\d.]/g, '')) : Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

/**
 * Validate + normalise anything arriving from the browser or from the
 * standalone tool's JSON export. Unknown keys are dropped, scores are
 * clamped to the 0/1/2/-1 scale, evidence is length-capped. The
 * server never trusts a client-computed overall/verdict — those are
 * always recomputed here from the raw scores.
 */
export function sanitizeAuditPayload(input: unknown): AuditPayload {
  const raw = isRecord(input) ? input : {};
  // Standalone tool export shape: { meta:{mode,biz,contact,window,ticket,spend}, scores, ev, fit, funnel }
  const meta = isRecord(raw.meta) ? raw.meta : raw;
  const mode: AuditMode = meta.mode === 'AUDIT' ? 'AUDIT' : 'TEARDOWN';

  const scores: ScoreMap = {};
  const rawScores = isRecord(raw.scores) ? raw.scores : {};
  AUDIT_ZONES.forEach((zone, zi) => {
    zone.items.forEach((_, qi) => {
      const key = `${zi}-${qi}`;
      const v = rawScores[key];
      if (v === 0 || v === 1 || v === 2 || v === -1) scores[key] = v;
    });
  });

  const evidence: EvidenceMap = {};
  const rawEvidence = isRecord(raw.evidence) ? raw.evidence : isRecord(raw.ev) ? raw.ev : {};
  for (const key of Object.keys(scores).concat(
    AUDIT_ZONES.flatMap((z, zi) => z.items.map((_, qi) => `${zi}-${qi}`)),
  )) {
    const text = cleanText(rawEvidence[key], 1000);
    if (text) evidence[key] = text;
  }

  const fitGate: FitGateMap = {};
  const rawFit = isRecord(raw.fitGate) ? raw.fitGate : isRecord(raw.fit) ? raw.fit : {};
  FIT_GATE.forEach((_, i) => {
    if (rawFit[String(i)] === true) fitGate[String(i)] = true;
  });

  const funnel: FunnelMap = {};
  const rawFunnel = isRecord(raw.funnel) ? raw.funnel : {};
  for (const stage of FUNNEL_STAGES) {
    const v = rawFunnel[stage];
    const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : typeof v === 'number' ? v : NaN;
    funnel[stage] = Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
  }

  return {
    mode,
    business: cleanText(meta.business ?? meta.biz, 200),
    contact: cleanText(meta.contact, 200),
    windowLabel: cleanText(meta.windowLabel ?? meta.window, 200),
    ticketNgn: cleanMoney(meta.ticketNgn ?? meta.ticket),
    adSpendNgn: cleanMoney(meta.adSpendNgn ?? meta.spend),
    scores,
    evidence,
    fitGate,
    funnel,
    nextStep: cleanText(raw.nextStep, 500),
    offer: sanitizeOffer(raw.offer ?? raw.offerGrade ?? EMPTY_OFFER),
  };
}

/** Zone score 0..1, or null when nothing applicable is scored. N/A excluded. */
export function zoneScore(scores: ScoreMap, zoneIndex: number): number | null {
  let points = 0;
  let max = 0;
  AUDIT_ZONES[zoneIndex].items.forEach((_, qi) => {
    const v = scores[`${zoneIndex}-${qi}`];
    if (v === undefined || v === -1) return;
    points += v;
    max += 2;
  });
  return max ? points / max : null;
}

/** Weighted overall /100 over scored zones only, or null when unscored. */
export function overallScore(scores: ScoreMap): number | null {
  let total = 0;
  let weight = 0;
  AUDIT_ZONES.forEach((zone, zi) => {
    const s = zoneScore(scores, zi);
    if (s === null) return;
    total += s * zone.weight;
    weight += zone.weight;
  });
  return weight ? Math.round((total / weight) * 100) : null;
}

export function completion(scores: ScoreMap, evidence: EvidenceMap) {
  const scored = Object.keys(scores).length;
  const withEvidence = Object.values(evidence).filter((x) => x.trim()).length;
  return { scored, total: TOTAL_ITEMS, withEvidence };
}

/** Lowest scored zones first — the top leaks, with evidence attached in the report. */
export function topLeaks(scores: ScoreMap, count = 3) {
  return AUDIT_ZONES
    .map((zone, zi) => ({ zone: zone.name, zoneIndex: zi, score: zoneScore(scores, zi) }))
    .filter((x): x is { zone: string; zoneIndex: number; score: number } => x.score !== null)
    .sort((a, b) => a.score - b.score)
    .slice(0, count);
}

export function fitGatePassed(fitGate: FitGateMap): boolean {
  return FIT_GATE.every((_, i) => fitGate[String(i)] === true);
}

export function fitGateOpenCount(fitGate: FitGateMap): number {
  return FIT_GATE.filter((_, i) => fitGate[String(i)] !== true).length;
}

export type VerdictKind = 'UNSCORED' | 'SPRINT_ELIGIBLE' | 'TICKET_TOO_LOW' | 'NOT_SPRINT_READY';

export function verdict(payload: Pick<AuditPayload, 'scores' | 'fitGate' | 'ticketNgn' | 'adSpendNgn'> & Partial<Pick<AuditPayload, 'offer'>> & { currency?: AuditCurrency }): {
  kind: VerdictKind;
  text: string;
  band: string;
} {
  const overall = overallScore(payload.scores);
  if (overall === null) {
    return { kind: 'UNSCORED', text: 'Score the zones to get a verdict.', band: 'Unscored' };
  }
  const band =
    overall >= 70
      ? 'System mostly works — optimisation / Ads-Only, or Sprint for a volume goal. Say so honestly.'
      : overall >= 45
        ? 'Real leaks, fixable — Audit to Sprint/Pilot if the fit gate passes.'
        : 'Foundation missing — fix order first (assets/offer/tracking); Sprint only if fit gate + build scope agreed.';
  const usd = payload.currency === 'USD';
  const sym = usd ? '$' : '₦';
  const ticketFloor = usd ? TICKET_FLOOR_USD : TICKET_FLOOR_NGN;
  const adFloor = usd ? AD_SPEND_FLOOR_USD : AD_SPEND_FLOOR_NGN;
  const sprintPrice = usd ? SPRINT_PRICE_USD : SPRINT_PRICE_NGN;
  const fmt = (n: number) => `${sym}${n.toLocaleString(usd ? 'en-US' : 'en-NG')}`;
  // Numeric veto first: checkboxes never override the maths.
  if (payload.ticketNgn != null && payload.ticketNgn < ticketFloor) {
    return {
      kind: 'TICKET_TOO_LOW',
      text: `TICKET UNDER ${fmt(ticketFloor)} — Sprint guarantee does not fit: at that ticket even 20 booked calls cannot reliably cover ${fmt(sprintPrice)} fee + ${fmt(adFloor)} ads. Bundle into a ${fmt(ticketFloor)}+ package / first-year value, or foundation/Ads-Only without a booked-call guarantee where the maths still works. Do not quote the guarantee.`,
      band,
    };
  }
  if (payload.adSpendNgn != null && payload.adSpendNgn < adFloor) {
    return {
      kind: 'NOT_SPRINT_READY',
      text: `AD SPEND UNDER ${fmt(adFloor)} — below the Sprint ad floor. Raise the ad budget paid direct to Meta, or sell without the guarantee. Do not quote the guarantee.`,
      band,
    };
  }
  const og = payload.offer ? offerGrade(payload.offer) : null;
  if (og && (og.grade === 'C' || og.grade === 'D')) {
    return {
      kind: 'NOT_SPRINT_READY',
      text: `OFFER GRADE ${og.grade} (${og.score}/100) — redo the offer before ads. Ads cannot fix a weak offer. Work the offer fix order in this report, re-grade to B or better, then quote the Sprint. Do not quote the guarantee yet.`,
      band,
    };
  }
  if (fitGatePassed(payload.fitGate) && payload.ticketNgn != null && payload.adSpendNgn != null) {
    return {
      kind: 'SPRINT_ELIGIBLE',
      text: `SPRINT ELIGIBLE — fit gate fully passed. Quote ${fmt(sprintPrice)} (50% start / 50% ads-live${usd ? ', USD by invoice via Grey Business' : ''}) with guarantee conditions in writing: 20 qualified booked calls in 30 days from ads-live or free work up to +30 days (client keeps funding ads at the agreed rate), then pro-rata fee credit. Ads at least ${fmt(adFloor)} direct to Meta.`,
      band,
    };
  }
  return {
    kind: 'NOT_SPRINT_READY',
    text: `NOT SPRINT-READY — fit gate incomplete (${fitGateOpenCount(payload.fitGate)} item(s) open). Audit/plan or fix-first route; do not quote the guarantee.`,
    band,
  };
}

/** Funnel lines with denominators; unmeasured stages named, never guessed. */
export function funnelLines(funnel: FunnelMap): string[] {
  const measured = FUNNEL_STAGES.filter((s) => funnel[s] !== null && funnel[s] !== undefined);
  if (!measured.length) return [];
  const lines: string[] = [];
  let prev: { stage: string; value: number } | null = null;
  for (const stage of FUNNEL_STAGES) {
    const value = funnel[stage];
    if (value === null || value === undefined) continue;
    let line = `- ${stage}: ${value}`;
    if (prev && prev.value > 0) {
      line += ` (${Math.round((value / prev.value) * 100)}% of ${prev.stage.toLowerCase()} ${prev.value})`;
    }
    lines.push(line);
    prev = { stage, value };
  }
  const missing = FUNNEL_STAGES.filter((s) => funnel[s] === null || funnel[s] === undefined);
  if (missing.length) lines.push(`Unmeasured: ${missing.join(', ')} — marked, not guessed.`);
  return lines;
}

export function buildReport(payload: AuditPayload): string {
  const overall = overallScore(payload.scores);
  const v = verdict(payload);
  const lines: string[] = [];
  lines.push(`${payload.mode === 'AUDIT' ? 'LEAD LEAK AUDIT' : 'FREE LEAD LEAK TEARDOWN'} — ${payload.business || '[Business]'}`);
  if (payload.contact) lines.push(`Contact / decision-maker: ${payload.contact}`);
  if (payload.windowLabel) lines.push(`Window/sample: ${payload.windowLabel}`);
  if (payload.ticketNgn) lines.push(`Ticket: ₦${payload.ticketNgn.toLocaleString('en-NG')}`);
  if (payload.adSpendNgn) lines.push(`Ad spend (window): ₦${payload.adSpendNgn.toLocaleString('en-NG')}`);
  lines.push(`Overall score: ${overall === null ? 'unscored' : `${overall}/100`}  (0 absent · 1 partial · 2 strong, evidence-based)`);
  lines.push(`Reading: ${v.band}`);
  lines.push('');
  lines.push('ZONE SCORES');
  AUDIT_ZONES.forEach((zone, zi) => {
    const s = zoneScore(payload.scores, zi);
    lines.push(`- ${zone.name} (weight ${zone.weight}): ${s === null ? 'unscored' : `${Math.round(s * 100)}%`}`);
  });
  const funnel = funnelLines(payload.funnel);
  if (funnel.length) {
    lines.push('');
    lines.push('FUNNEL (with denominators)');
    lines.push(...funnel);
  }
  const leaks = topLeaks(payload.scores);
  if (leaks.length) {
    lines.push('');
    lines.push('TOP 3 LEAKS');
    leaks.forEach((leak, i) => {
      lines.push(`${i + 1}) ${leak.zone} (${Math.round(leak.score * 100)}%)`);
      AUDIT_ZONES[leak.zoneIndex].items.forEach((item, qi) => {
        const key = `${leak.zoneIndex}-${qi}`;
        const score = payload.scores[key];
        if (score !== undefined && score < 2) {
          lines.push(`   • ${item} — ${score === -1 ? 'N/A' : `${score}/2`}${payload.evidence[key] ? ` · Evidence: ${payload.evidence[key]}` : ''}`);
        }
      });
    });
  }
  lines.push(...offerReportLines(payload.offer ?? EMPTY_OFFER, payload.business));
  lines.push('');
  lines.push('SPRINT FIT GATE');
  FIT_GATE.forEach((item, i) => {
    lines.push(`${payload.fitGate[String(i)] ? '✓' : '✗'} ${item}`);
  });
  lines.push('');
  lines.push(`VERDICT: ${v.text}`);
  if (payload.mode === 'AUDIT') {
    lines.push('');
    lines.push(`Audit fee ₦${AUDIT_FEE_NGN.toLocaleString('en-NG')} credited once toward Sprint/Pilot/Setup starting within ${CREDIT_WINDOW_DAYS} days of delivery. Report is yours either way. No revenue guarantee — we guarantee the process and honest reporting.`);
  }
  lines.push('');
  lines.push(`Next step: ${payload.nextStep || '[decision / dated next step agreed on the call]'}`);
  return lines.join('\n');
}

/**
 * Credit state. The 30-day window runs from delivery, the credit is
 * applied once, and only an AUDIT (paid) carries one — a free
 * teardown never does.
 */
export function creditState(input: {
  mode: AuditMode;
  deliveredAt: Date | string | null;
  creditAppliedAt: Date | string | null;
  now?: Date;
}): {
  hasCredit: boolean;
  amountNgn: number;
  expiresAt: Date | null;
  status: 'NONE' | 'PENDING_DELIVERY' | 'ACTIVE' | 'EXPIRED' | 'APPLIED';
} {
  if (input.mode !== 'AUDIT') {
    return { hasCredit: false, amountNgn: 0, expiresAt: null, status: 'NONE' };
  }
  if (input.creditAppliedAt) {
    return { hasCredit: true, amountNgn: AUDIT_FEE_NGN, expiresAt: null, status: 'APPLIED' };
  }
  if (!input.deliveredAt) {
    return { hasCredit: true, amountNgn: AUDIT_FEE_NGN, expiresAt: null, status: 'PENDING_DELIVERY' };
  }
  const delivered = new Date(input.deliveredAt);
  const expiresAt = new Date(delivered.getTime() + CREDIT_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const now = input.now ?? new Date();
  return {
    hasCredit: true,
    amountNgn: AUDIT_FEE_NGN,
    expiresAt,
    status: now.getTime() <= expiresAt.getTime() ? 'ACTIVE' : 'EXPIRED',
  };
}

/** Gross − credit = net, shown on conversion. Credit never exceeds the fee. */
export function conversionMath(grossNgn: number, creditStatus: string) {
  const credit = creditStatus === 'ACTIVE' ? Math.min(AUDIT_FEE_NGN, Math.max(0, grossNgn)) : 0;
  return { grossNgn, creditNgn: credit, netNgn: Math.max(0, grossNgn - credit) };
}
