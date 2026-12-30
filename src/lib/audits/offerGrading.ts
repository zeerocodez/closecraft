/**
 * Client Offer Check — grade + redo (30 Dec 2026).
 *
 * Every teardown/audit grades the client's OFFER before any Sprint
 * guarantee is quoted: ads cannot fix a weak offer, they only expose
 * it faster. Eight criteria, weighted to 100, each scored
 * 0 absent / 1 partial / 2 strong against evidence — never vibes.
 *
 * Grades: A ≥80 sprint-ready offer · B 60–79 fixable, tighten then
 * run · C 40–59 redo the offer before ads · D <40 do not run ads.
 * A C/D offer blocks the Sprint guarantee in the audit verdict.
 *
 * The redo is deterministic and honest: it rebuilds the offer
 * statement only from facts the operator entered (buyer, pain,
 * outcome, proof, price). Missing facts are named as gaps to fill,
 * never invented — no fabricated proof, results or guarantees.
 */

export interface OfferCriterion {
  key: string;
  name: string;
  weight: number;
  strong: string;
  fix: string;
}

export const OFFER_CRITERIA: OfferCriterion[] = [
  { key: 'buyer', name: 'Buyer clarity', weight: 15,
    strong: 'One named buyer with money and urgency, in one sentence',
    fix: 'Name ONE buyer (who, where, what trigger makes them buy now). "Everybody" is not a buyer — pick the segment already paying.' },
  { key: 'outcome', name: 'Outcome promise', weight: 15,
    strong: 'Specific, measurable outcome with a timeframe the business can deliver',
    fix: 'State the measurable outcome + timeframe ("X in Y days"). Remove vague promises ("quality service") and any outcome you cannot prove you deliver.' },
  { key: 'proof', name: 'Proof it sells', weight: 15,
    strong: 'Already selling: recent paying customers, reviews, results on record',
    fix: 'Get proof before ads: sell to 3–5 buyers manually, collect reviews/results with permission. An unproven idea does not get a booked-call guarantee.' },
  { key: 'price', name: 'Price & value maths', weight: 15,
    strong: 'Ticket ≥₦150,000 (or bundle/first-year value), margin ≥60%, price justified vs outcome',
    fix: 'Bundle up to a ₦150,000+ ticket (core + add-ons / package / first-year value) or raise price with added value. Show the maths: outcome value vs price.' },
  { key: 'difference', name: 'Differentiation', weight: 10,
    strong: 'Clear reason to choose this over the next WhatsApp number',
    fix: 'Name the mechanism/edge competitors do not offer (speed, guarantee, specialisation, done-for-you element). "Best quality" is not a difference.' },
  { key: 'risk', name: 'Risk reversal', weight: 10,
    strong: 'Honest guarantee / deposit / pay-in-parts that removes buyer fear',
    fix: 'Add risk reversal you can honour: deposit to start, pay balance on milestone, or a defined redo/refund condition. Never guarantee what you cannot control.' },
  { key: 'urgency', name: 'Honest urgency', weight: 5,
    strong: 'Real capacity/deadline reason to act now',
    fix: 'Use real scarcity only: limited slots per month, cohort date, price review date. Fake countdowns destroy trust and ad accounts.' },
  { key: 'nextstep', name: 'Next step & objections', weight: 15,
    strong: 'One clear next step; top 3 objections answered in writing',
    fix: 'One next step (book a call / WhatsApp keyword / deposit link) and written answers to the top 3 objections (price, trust, timing) ready for the inbox.' },
];

export interface OfferInput {
  buyer: string;
  pain: string;
  outcome: string;
  timeframe: string;
  proof: string;
  difference: string;
  riskReversal: string;
  priceNgn: number | null;
  marginPct: number | null;
  scores: Record<string, number>; // criterion key -> 0|1|2
  evidence: Record<string, string>;
}

export const EMPTY_OFFER: OfferInput = {
  buyer: '', pain: '', outcome: '', timeframe: '', proof: '',
  difference: '', riskReversal: '', priceNgn: null, marginPct: null,
  scores: {}, evidence: {},
};

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
function text(v: unknown, max = 400): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

export function sanitizeOffer(input: unknown): OfferInput {
  const raw = isRecord(input) ? input : {};
  const scores: Record<string, number> = {};
  const rawScores = isRecord(raw.scores) ? raw.scores : {};
  for (const c of OFFER_CRITERIA) {
    const v = rawScores[c.key];
    if (v === 0 || v === 1 || v === 2) scores[c.key] = v;
  }
  const evidence: Record<string, string> = {};
  const rawEv = isRecord(raw.evidence) ? raw.evidence : {};
  for (const c of OFFER_CRITERIA) {
    const t = text(rawEv[c.key], 1000);
    if (t) evidence[c.key] = t;
  }
  const price = Number(raw.priceNgn);
  const margin = Number(raw.marginPct);
  return {
    buyer: text(raw.buyer), pain: text(raw.pain), outcome: text(raw.outcome),
    timeframe: text(raw.timeframe, 120), proof: text(raw.proof),
    difference: text(raw.difference), riskReversal: text(raw.riskReversal),
    priceNgn: Number.isFinite(price) && price > 0 ? Math.round(price) : null,
    marginPct: Number.isFinite(margin) && margin > 0 && margin <= 100 ? Math.round(margin) : null,
    scores, evidence,
  };
}

/** Weighted score /100 over scored criteria, null when unscored. */
export function offerScore(offer: OfferInput): number | null {
  let total = 0; let weight = 0;
  for (const c of OFFER_CRITERIA) {
    const v = offer.scores[c.key];
    if (v === undefined) continue;
    total += (v / 2) * c.weight;
    weight += c.weight;
  }
  return weight ? Math.round((total / weight) * 100) : null;
}

export type OfferGrade = 'A' | 'B' | 'C' | 'D' | 'UNSCORED';

export function offerGrade(offer: OfferInput): { grade: OfferGrade; score: number | null; label: string } {
  const score = offerScore(offer);
  if (score === null) return { grade: 'UNSCORED', score, label: 'Score the 8 criteria to grade this offer.' };
  if (score >= 80) return { grade: 'A', score, label: 'A — sprint-ready offer. Ads can amplify this.' };
  if (score >= 60) return { grade: 'B', score, label: 'B — fixable offer. Tighten the weak criteria, then run.' };
  if (score >= 40) return { grade: 'C', score, label: 'C — redo the offer before ads. No Sprint guarantee until re-graded B or better.' };
  return { grade: 'D', score, label: 'D — do not run ads on this offer. Redo first; ads would only burn money faster.' };
}

/** Weak criteria (0/1), heaviest first, with the concrete fix. */
export function offerFixes(offer: OfferInput) {
  return OFFER_CRITERIA
    .filter((c) => offer.scores[c.key] !== undefined && offer.scores[c.key] < 2)
    .sort((a, b) => b.weight - a.weight)
    .map((c) => ({ key: c.key, name: c.name, score: offer.scores[c.key], weight: c.weight, fix: c.fix, evidence: offer.evidence[c.key] ?? '' }));
}

/**
 * Offer economics vs the Sprint: client cash ₦300,000 (fee ₦150,000
 * + ads ≥₦150,000), guarantee floor 20 booked calls. Sales needed to
 * recover cash from contribution; bundle units to reach the ticket.
 */
export function offerEconomics(offer: OfferInput, ticketFloorNgn = 150000) {
  const price = offer.priceNgn;
  const margin = offer.marginPct ?? 60;
  if (!price) return null;
  const contributionPerSale = Math.round(price * (margin / 100));
  const salesToRecover = contributionPerSale > 0 ? Math.ceil(300000 / contributionPerSale) : null;
  const bundleUnits = price < ticketFloorNgn ? Math.ceil(ticketFloorNgn / price) : 1;
  return {
    priceNgn: price, marginPct: margin, contributionPerSale,
    clientCashNgn: 300000, salesToRecover,
    closeRateNeededPct: salesToRecover ? Math.round((salesToRecover / 20) * 100) : null,
    bundleUnits, bundledTicketNgn: price * bundleUnits,
    meetsTicketFloor: price >= ticketFloorNgn,
  };
}

/**
 * Deterministic offer redo from entered facts only. Missing facts
 * become [GAP: ...] so the operator/client fills them — the system
 * never invents proof, outcomes or guarantees.
 */
export function redoOffer(offer: OfferInput, business = ''): { statement: string; gaps: string[]; fixes: ReturnType<typeof offerFixes> } {
  const gaps: string[] = [];
  const need = (value: string, gap: string) => {
    if (value) return value;
    gaps.push(gap);
    return `[GAP: ${gap}]`;
  };
  const buyer = need(offer.buyer, 'name the one buyer');
  const pain = need(offer.pain, 'name the painful problem');
  const outcome = need(offer.outcome, 'state the measurable outcome');
  const timeframe = offer.timeframe ? ` in ${offer.timeframe}` : '';
  const who = business || 'We';
  let statement = `For ${buyer} struggling with ${pain}: ${who} delivers ${outcome}${timeframe}.`;
  if (offer.difference) statement += ` Unlike the usual option, ${offer.difference}.`;
  else gaps.push('name the differentiation');
  if (offer.proof) statement += ` Proof: ${offer.proof}.`;
  else gaps.push('add real proof (paying customers / reviews / results)');
  if (offer.priceNgn) {
    const econ = offerEconomics(offer);
    statement += econ && !econ.meetsTicketFloor
      ? ` Price today ₦${offer.priceNgn.toLocaleString('en-NG')} — bundle ${econ.bundleUnits} units / package to ₦${econ.bundledTicketNgn.toLocaleString('en-NG')} so the maths can carry ads.`
      : ` Price: ₦${offer.priceNgn.toLocaleString('en-NG')}.`;
  } else gaps.push('set the price / bundle to a ₦150,000+ ticket');
  if (offer.riskReversal) statement += ` Risk reversal: ${offer.riskReversal}.`;
  else gaps.push('add honest risk reversal (deposit / milestone / defined redo)');
  statement += ' Next step: book a call on WhatsApp — one step, no long form.';
  return { statement, gaps, fixes: offerFixes(offer) };
}

export function offerReportLines(offer: OfferInput, business = ''): string[] {
  const g = offerGrade(offer);
  if (g.grade === 'UNSCORED' && !offer.buyer && !offer.outcome) return [];
  const lines: string[] = ['', 'OFFER CHECK — GRADE & REDO'];
  lines.push(`Offer grade: ${g.grade}${g.score === null ? '' : ` (${g.score}/100)`} — ${g.label}`);
  for (const c of OFFER_CRITERIA) {
    const v = offer.scores[c.key];
    lines.push(`- ${c.name} (weight ${c.weight}): ${v === undefined ? 'unscored' : `${v}/2`}${offer.evidence[c.key] ? ` · Evidence: ${offer.evidence[c.key]}` : ''}`);
  }
  const econ = offerEconomics(offer);
  if (econ) {
    lines.push(`Offer maths: ticket ₦${econ.priceNgn.toLocaleString('en-NG')} at ${econ.marginPct}% margin = ₦${econ.contributionPerSale.toLocaleString('en-NG')} contribution/sale; ${econ.salesToRecover} sale(s) recover the ₦300,000 Sprint cash (${econ.closeRateNeededPct}% close rate on 20 booked calls).${econ.meetsTicketFloor ? '' : ` Below the ₦150,000 ticket floor — bundle ${econ.bundleUnits} units to ₦${econ.bundledTicketNgn.toLocaleString('en-NG')}.`}`);
  }
  const redo = redoOffer(offer, business);
  lines.push('', 'REDONE OFFER (from your facts — gaps named, nothing invented):', redo.statement);
  if (redo.gaps.length) lines.push(`Gaps to fill before ads: ${redo.gaps.join('; ')}.`);
  if (redo.fixes.length) {
    lines.push('Fix order:');
    redo.fixes.forEach((f, i) => lines.push(`${i + 1}) ${f.name} (${f.score}/2) — ${f.fix}`));
  }
  return lines;
}
