import { generateText } from 'ai';
import { openai } from '@ai-sdk/openai';

/**
 * AI Copilot drafting (Phase AI-1): suggested replies for the Unified
 * Inbox and personalised follow-ups for the Follow-ups worklist.
 *
 * Human-in-the-loop by design — this service only ever produces a draft
 * for a person to review, edit and send. It never sends anything, and
 * it is instructed never to invent prices, discounts, timelines or
 * commitments the business has not stated.
 *
 * Like every AI service in this codebase, it degrades honestly: with no
 * OPENAI_API_KEY (or on any model error) it returns a deterministic
 * draft built from the lead's own data, labelled source: 'FALLBACK' so
 * the UI can say plainly which kind of draft it inserted.
 */

export type DraftPurpose = 'REPLY' | 'FOLLOW_UP';

export interface DraftMessage {
  senderType: string; // PROSPECT | HUMAN | AI
  content: string;
}

export interface DraftReplyInput {
  businessName: string;
  leadName: string;
  leadSource?: string | null;
  aiAssessment?: string | null;
  nextStepsRecommendation?: string | null;
  nextAction?: string | null;
  purpose: DraftPurpose;
  /** Chronological — oldest first, most recent last. */
  messages: DraftMessage[];
}

export interface DraftReplyResult {
  draft: string;
  source: 'AI' | 'FALLBACK';
}

function firstNameOf(name: string): string {
  const first = String(name || '').trim().split(/\s+/)[0] || '';
  // Test/dummy lead names ("<test lead: …>") and placeholders are not names.
  return /^[A-Za-z][A-Za-z'-]*$/.test(first) ? first : '';
}

function deterministicDraft(input: DraftReplyInput): string {
  const first = firstNameOf(input.leadName);
  const greeting = first ? `Hello ${first},` : 'Hello,';

  if (input.purpose === 'FOLLOW_UP') {
    const step = input.nextAction
      ? ` The next step we noted is: ${input.nextAction.charAt(0).toLowerCase()}${input.nextAction.slice(1)}`
      : '';
    return `${greeting} following up on your enquiry.${step} I wanted to check in and see if you would like us to proceed — happy to answer any questions you have.`;
  }

  const guidance = input.nextStepsRecommendation
    ? ` ${input.nextStepsRecommendation}`
    : ' I have gone through your enquiry and I can help you take the next step.';
  return `${greeting} thank you for reaching out.${guidance} Would you be available for a quick call today so we can move this forward?`;
}

function buildPrompts(input: DraftReplyInput): { system: string; user: string } {
  const system = [
    `You are an expert sales assistant drafting WhatsApp messages on behalf of ${input.businessName}, a Nigerian business.`,
    'Write in warm, professional Nigerian business English. Keep it short — two to four sentences, WhatsApp length.',
    'Address the lead by first name when it reads naturally.',
    'Never invent prices, discounts, timelines or commitments the business has not stated in the conversation or notes provided.',
    'Never mention that you are an AI or that this is a draft.',
    'End with one clear question or next step that moves the sale forward.',
    'Output only the message text — no quotes, no preamble, no sign-off name.',
  ].join(' ');

  const lines: string[] = [];
  lines.push(
    input.purpose === 'FOLLOW_UP'
      ? `Draft a follow-up message to re-engage this lead. The follow-up was scheduled as: ${input.nextAction || 'a general check-in'}.`
      : "Draft a reply to the lead's latest message."
  );
  lines.push(`Lead: ${input.leadName}${input.leadSource ? ` (came in via ${input.leadSource})` : ''}`);
  if (input.aiAssessment) lines.push(`What we know about this lead: ${input.aiAssessment}`);
  if (input.nextStepsRecommendation) lines.push(`Recommended next steps: ${input.nextStepsRecommendation}`);
  if (input.messages.length > 0) {
    lines.push('Conversation so far:');
    for (const m of input.messages.slice(-10)) {
      const who = m.senderType === 'PROSPECT' ? 'Lead' : m.senderType === 'AI' ? 'Team (AI assistant)' : 'Team';
      lines.push(`${who}: ${m.content}`);
    }
  }
  return { system, user: lines.join('\n') };
}

export async function draftReply(input: DraftReplyInput): Promise<DraftReplyResult> {
  const hasKey = Boolean(process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY.trim().length > 5);
  if (!hasKey) {
    return { draft: deterministicDraft(input), source: 'FALLBACK' };
  }

  try {
    const { system, user } = buildPrompts(input);
    const result = await generateText({
      model: openai('gpt-4o-mini'),
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      temperature: 0.7,
    });
    const text = result.text?.trim();
    if (!text) return { draft: deterministicDraft(input), source: 'FALLBACK' };
    return { draft: text, source: 'AI' };
  } catch (error) {
    console.error('[AI draftReply] generation failed, using fallback draft:', error);
    return { draft: deterministicDraft(input), source: 'FALLBACK' };
  }
}
