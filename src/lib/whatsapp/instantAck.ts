/**
 * Instant acknowledgement (30 Dec 2026).
 *
 * Emmanuel: "Under a minute is not feasible for human." The feasible
 * promise competitors actually run: instant automated first-touch,
 * then a named human. So every new WhatsApp enquiry episode gets ONE
 * pre-approved acknowledgement immediately — receipt confirmed,
 * expectation set, no prices, no promises — and a named human then
 * replies within 15 minutes in coverage (AI drafts, human sends
 * every substantive reply).
 *
 * Guardrails:
 * - Sender type AI_ACK: never clears the human SLA clock or the
 *   escalation sweep (src/lib/inbox/sla.ts counts only HUMAN/AI),
 *   and never counts as the measured first response
 *   (src/app/api/settings/guardrails/route.ts filters HUMAN/AI).
 * - Dispatch goes through sendWhatsAppMessage, so opt-out (STOP),
 *   the tenant automation kill switch, the 24-hour window and
 *   dry-run mode are all enforced at that single gate.
 * - One ack per enquiry episode: first-ever message, or a returning
 *   customer after a long gap. Never an ack per message.
 * - Tenant can switch it off (AiSettings.instantAck, Settings ->
 *   Guardrails). Default ON: it is the published promise.
 */

export const HUMAN_REPLY_SLA_MINUTES = 15;
export const ACK_EPISODE_GAP_MINUTES = 12 * 60;

export interface AckDecisionInput {
  /** Customer opted out (STOP) — never ack. */
  optedOut: boolean;
  /** Tenant toggle (AiSettings.instantAck). */
  enabled: boolean;
  /** Prior outbound messages in this conversation (any sender). */
  priorOutboundCount: number;
  /** Minutes since the customer's previous message; null if none. */
  minutesSincePreviousProspectMessage: number | null;
}

export function shouldSendInstantAck(input: AckDecisionInput): boolean {
  if (input.optedOut || !input.enabled) return false;
  if (input.priorOutboundCount === 0) return true;
  return (
    input.minutesSincePreviousProspectMessage !== null &&
    input.minutesSincePreviousProspectMessage >= ACK_EPISODE_GAP_MINUTES
  );
}

/**
 * Pre-approved wording. Deliberately promise-free beyond receipt and
 * the human-reply expectation in coverage; outside coverage the same
 * text stays true ("during our coverage hours").
 */
export function instantAckText(businessName: string): string {
  const name = (businessName || '').trim() || 'us';
  return (
    `Thanks for messaging ${name} — we've received your enquiry. ` +
    `A member of our team will reply here within ${HUMAN_REPLY_SLA_MINUTES} minutes during our coverage hours. ` +
    `Please share the details of what you need, and we'll pick it up from there.`
  );
}
