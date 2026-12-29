/**
 * Opt-out detection for inbound prospect messages (Phase 0, 29 Dec 2026).
 *
 * The old check was exact-match only (/^(stop|unsubscribe|cancel|opt out)$/),
 * so "please stop messaging me" — the way a real person writes it — was
 * missed and follow-up continued. This detector recognises the natural
 * variants while guarding the common false positives:
 *
 *   NOT opt-outs: "don't stop", "bus stop", "stop by our office",
 *                 "please stop by tomorrow", "cancel my appointment",
 *                 "remove me from the meeting", "can we stop at 5pm?"
 *
 * Bias: when a message clearly asks us to stop contacting them, honour
 * it. A false positive costs one lead's marketing consent (recoverable
 * if they write again and re-consent through the normal flow); a missed
 * opt-out costs trust, number quality, and compliance.
 */

const STRONG_PHRASES: RegExp[] = [
  /\bunsubscribe\b/, // "unsubscribe", "unsubscribe me", "please unsubscribe me"
  /\bopt\s*-?\s*out\b/, // "opt out", "opt-out", "I want to opt out"
  /\boptout\b/,
  /\bremove me from (your|the|this|all)? ?(list|mailing|messages?|marketing|database|system)\b/,
  /\b(take|get) me off (your|the|this)? ?(list|mailing list)\b/,
  /\bdelete my (number|details|data|contact)\b/,
  /\b(please|kindly) remove me\b/,
  /\bremove me please\b/,
  /\bleave me alone\b/,
  /\bno more (messages?|texts?|calls?|marketing)\b/,
  /\bstop (messaging|texting|contacting|calling|sending|writing to) (me|us)\b/,
  /\bstop sending( me)?\b/,
  /\bstop (all|the|these|this) (messages?|texts?|marketing|promotions?)\b/,
  /\b(don'?t|do not|never|stop) (message|text|contact|call|whatsapp) me( again)?\b/,
  /\bplease stop\b(?! by\b)/, // "please stop" but not "please stop by"
  /\bstop please\b/,
  /\bstop it\b/,
  /\bstop now\b/,
  /\bkindly stop\b/,
  /\bi (want|wish) to (stop|unsubscribe|opt out)\b/,
];

// Whole-message (or near-whole-message) commands.
const EXACT_COMMANDS = new Set([
  'stop',
  'unsubscribe',
  'cancel',
  'opt out',
  'optout',
  'remove me',
  'end',
  'quit',
  'stop please',
  'please stop',
  'no more',
]);

// Messages that contain a keyword but plainly mean something else.
// Checked before the strong phrases, except that an unambiguous
// unsubscribe/opt-out/remove-me-from-list still wins.
const FALSE_POSITIVE_GUARDS: RegExp[] = [
  /\b(don'?t|do not|never) stop\b/, // "don't stop", "please don't stop sending offers"
  /\b(bus|train|next|last|first) stop\b/,
  /\bstop by\b/, // "stop by our office", "please stop by tomorrow"
  /\bstop over\b/,
  /\bone stop\b/,
  /\bstop sign\b/,
  /\bcancel (my|the|our) (appointment|meeting|booking|order|call|demo|session)\b/,
  /\bremove me from (the|this|that) (meeting|call|appointment|group|chat)\b/,
  /\bstop at\b/, // "can we stop at 5pm?"
];

const UNAMBIGUOUS = /\b(unsubscribe|opt\s*-?\s*out|optout)\b|\bremove me from (your|the|this|all)? ?(list|mailing|messages?|marketing)\b/;

export function isOptOutMessage(raw: string | null | undefined): boolean {
  if (!raw || typeof raw !== 'string') return false;

  const normalized = raw
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[!.,;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) return false;
  if (EXACT_COMMANDS.has(normalized)) return true;

  const guarded = FALSE_POSITIVE_GUARDS.some((re) => re.test(normalized));
  if (guarded && !UNAMBIGUOUS.test(normalized)) return false;

  return STRONG_PHRASES.some((re) => re.test(normalized));
}
