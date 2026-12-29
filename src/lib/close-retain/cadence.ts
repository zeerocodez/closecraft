// Follow-up / proposal nudge cadence — approval-gated and STOP-safe.
//
// Every step is a DRAFT for a human to approve and send. Nothing here
// sends. A lead who has opted out (optedOutOfMarketing), replied STOP,
// or opted out of a reactivation campaign gets NO plan at all.

export interface CadenceLead {
  name: string;
  status: string;
  optedOutOfMarketing: boolean;
  /** Latest prospect-authored message text, if any. */
  lastProspectMessage?: string | null;
  reactivationOutcomes: (string | null)[];
}

export interface CadenceStep {
  dayOffset: number;
  kind: 'FOLLOW_UP' | 'PROPOSAL_NUDGE';
  draft: string;
  /** Always true: a human approves and sends each step. */
  requiresApproval: true;
  autoSend: false;
}

export type CadencePlan =
  | { suppressed: true; reason: string; steps: [] }
  | { suppressed: false; reason: null; steps: CadenceStep[] };

const STOP_PATTERN = /^\s*(stop|unsubscribe|opt[\s-]?out|remove me)\b/i;

export function isStopMessage(text: string | null | undefined): boolean {
  return !!text && STOP_PATTERN.test(text);
}

export function suppressionReason(lead: CadenceLead): string | null {
  if (lead.optedOutOfMarketing) return 'Lead has opted out of marketing (STOP). No follow-up drafts.';
  if (isStopMessage(lead.lastProspectMessage)) return 'Lead replied STOP. No follow-up drafts.';
  if (lead.reactivationOutcomes.includes('OPTED_OUT')) return 'Lead opted out of reactivation. No follow-up drafts.';
  if (lead.status === 'WON') return 'Deal already won — use Retain, not follow-up nudges.';
  if (lead.status === 'LOST') return 'Lead marked lost — reactivation requires a separate approved campaign.';
  return null;
}

const firstName = (name: string) => (name || '').trim().split(/\s+/)[0] || 'there';

/**
 * Deterministic cadence. Proposal-stage leads get proposal nudges;
 * earlier leads get plain follow-ups. Drafts carry an explicit STOP line
 * so the recipient can always end the sequence.
 */
export function planCadence(lead: CadenceLead): CadencePlan {
  const reason = suppressionReason(lead);
  if (reason) return { suppressed: true, reason, steps: [] };

  const name = firstName(lead.name);
  const stopLine = 'Reply STOP to end these messages.';
  const proposal = lead.status === 'PROPOSAL_SENT';

  const steps: CadenceStep[] = proposal
    ? [
        { dayOffset: 1, kind: 'PROPOSAL_NUDGE', requiresApproval: true, autoSend: false,
          draft: `Hi ${name}, checking the proposal landed well. Any question I can answer before you decide? ${stopLine}` },
        { dayOffset: 3, kind: 'PROPOSAL_NUDGE', requiresApproval: true, autoSend: false,
          draft: `Hi ${name}, happy to walk through the proposal on a short call if that helps. What time suits you? ${stopLine}` },
        { dayOffset: 7, kind: 'PROPOSAL_NUDGE', requiresApproval: true, autoSend: false,
          draft: `Hi ${name}, I will close the loop on this proposal after today unless you would like more time — just say the word. ${stopLine}` },
      ]
    : [
        { dayOffset: 1, kind: 'FOLLOW_UP', requiresApproval: true, autoSend: false,
          draft: `Hi ${name}, following up on your enquiry. Is now a good time for a short call? ${stopLine}` },
        { dayOffset: 3, kind: 'FOLLOW_UP', requiresApproval: true, autoSend: false,
          draft: `Hi ${name}, still happy to help with what you asked about. Want me to send the details here? ${stopLine}` },
        { dayOffset: 7, kind: 'FOLLOW_UP', requiresApproval: true, autoSend: false,
          draft: `Hi ${name}, last check-in from me on this — reply if you would like to pick it up again. ${stopLine}` },
      ];

  return { suppressed: false, reason: null, steps };
}
