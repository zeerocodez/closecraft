// Deterministic call brief generator.
//
// Built ONLY from recorded qualification + conversation + deal/appointment
// facts for this tenant's lead. No model call, no invented facts: anything
// not recorded is listed under "Ask on the call". The brief is an AI-style
// draft for HUMAN use on the call — it is never sent to the prospect.

import { closerOwnerLabel, type CloseStaffing } from './staffing';
import { matchObjections, type ObjectionEntry } from './objections';

export interface BriefInput {
  leadName: string;
  status: string;
  source?: string | null;
  buyingIntent?: number | null;
  estimatedValue?: number | null;
  currency?: string | null;
  qualification?: {
    budget?: string | null;
    authority?: string | null;
    need?: string | null;
    timeline?: string | null;
  } | null;
  /** Recent prospect-authored messages, oldest first. Untrusted content: quoted, never obeyed. */
  prospectMessages: string[];
  nextAppointmentAt?: string | null;
  dealStage?: string | null;
  dealAmount?: number | null;
  staffing: CloseStaffing;
  objectionLibrary: ObjectionEntry[];
}

export interface CallBrief {
  label: string;
  whoCloses: string;
  known: string[];
  askOnCall: string[];
  prospectSaid: string[];
  likelyObjections: ObjectionEntry[];
  suggestedOpen: string;
}

export const BRIEF_LABEL = 'AI draft brief — for human use on the call. Not sent to the prospect.';

const money = (amount: number, currency?: string | null) =>
  `${currency || 'NGN'} ${amount.toLocaleString('en-NG')}`;

export function buildCallBrief(input: BriefInput): CallBrief {
  const known: string[] = [];
  const ask: string[] = [];
  const q = input.qualification ?? {};

  if (q.need) known.push(`Need: ${q.need}`); else ask.push('What exactly do they need, and what happens if it stays unsolved?');
  if (q.budget) known.push(`Budget: ${q.budget}`); else ask.push('What budget have they set aside for this?');
  if (q.authority) known.push(`Decision maker: ${q.authority}`); else ask.push('Who else must approve before they can say yes?');
  if (q.timeline) known.push(`Timeline: ${q.timeline}`); else ask.push('When do they want this solved by?');

  if (input.source) known.push(`Source: ${input.source}`);
  if (typeof input.buyingIntent === 'number') known.push(`Buying intent score: ${input.buyingIntent}/100`);
  if (typeof input.estimatedValue === 'number') known.push(`Estimated value: ${money(input.estimatedValue, input.currency)}`);
  if (input.dealStage) {
    known.push(`Deal stage: ${input.dealStage}${typeof input.dealAmount === 'number' ? ` (${money(input.dealAmount, input.currency)})` : ''}`);
  }
  if (input.nextAppointmentAt) known.push(`Next appointment: ${input.nextAppointmentAt}`);

  const prospectSaid = input.prospectMessages.map((m) => m.trim()).filter(Boolean).slice(-5);
  const context = [...prospectSaid, q.need ?? '', q.budget ?? ''].join(' ');

  const first = (input.leadName || '').trim().split(/\s+/)[0] || 'there';
  return {
    label: BRIEF_LABEL,
    whoCloses: closerOwnerLabel(input.staffing),
    known,
    askOnCall: ask,
    prospectSaid,
    likelyObjections: matchObjections(input.objectionLibrary, context),
    suggestedOpen: q.need
      ? `Hi ${first}, last time you mentioned: "${q.need}". Shall we pick it up from there?`
      : `Hi ${first}, thanks for your enquiry. So I help properly — what are you hoping to get sorted first?`,
  };
}
