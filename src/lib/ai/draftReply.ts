import { generateText } from 'ai';
import { openai } from '@ai-sdk/openai';
import { AI_MODELS, hasOpenAiKey } from '@/lib/ai/config';
import {
  formatCataloguePrice,
  matchCatalogueItem,
  nextQualificationQuestion,
  type TenantResponseProfile,
} from '@/lib/ai/tenantProfile';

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
 *
 * Tailored per tenant (30 Dec 2026): when a TenantResponseProfile is
 * supplied, both the AI prompt and the deterministic fallback speak
 * from that business's own offer, catalogue prices, qualification
 * criteria/questions, tone, knowledge base and guardrails. A clinic
 * and a school never get the same generic draft, and the only prices
 * a draft may state are the tenant's own catalogue prices.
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
  /** This tenant's offer/catalogue/criteria/tone/knowledge/guardrails. */
  tenantProfile?: TenantResponseProfile | null;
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

function prospectText(input: DraftReplyInput): string {
  return input.messages
    .filter((m) => m.senderType === 'PROSPECT')
    .map((m) => m.content)
    .join('\n');
}

export function deterministicDraft(input: DraftReplyInput): string {
  const first = firstNameOf(input.leadName);
  const greeting = first ? `Hello ${first},` : 'Hello,';
  const profile = input.tenantProfile;

  if (profile?.tailored) {
    // Tailored fallback: this business's offer, the catalogue item
    // they asked about (their own price only), and the one
    // qualification question still unanswered.
    const item = matchCatalogueItem(profile, prospectText(input));
    const price = item ? formatCataloguePrice(item) : null;
    const question = nextQualificationQuestion(profile, prospectText(input));
    const offerLine = item
      ? ` On ${item.name}${price ? ` (${price})` : ''}, I can help you with that.`
      : profile.offer
        ? ` We help with ${profile.offer.charAt(0).toLowerCase()}${profile.offer.slice(1)}${/[.!?]$/.test(profile.offer.trim()) ? '' : '.'}`
        : '';
    if (input.purpose === 'FOLLOW_UP') {
      return `${greeting} following up from ${profile.businessName}.${offerLine}${question ? ` ${question}` : ' Would you like us to proceed?'}`;
    }
    return `${greeting} thank you for reaching out to ${profile.businessName}.${offerLine}${question ? ` ${question}` : ' Would you be available for a quick call today so we can move this forward?'}`;
  }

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

export function buildPrompts(input: DraftReplyInput): { system: string; user: string } {
  const profile = input.tenantProfile;
  const systemParts = [
    `You are an expert sales assistant drafting WhatsApp messages on behalf of ${input.businessName}, a Nigerian business.`,
    profile?.tone
      ? `Tone for this business: ${profile.tone} Keep it short — two to four sentences, WhatsApp length.`
      : 'Write in warm, professional Nigerian business English. Keep it short — two to four sentences, WhatsApp length.',
    'Address the lead by first name when it reads naturally.',
    'Never invent prices, discounts, timelines or commitments the business has not stated in the conversation or notes provided.',
    'Never mention that you are an AI or that this is a draft.',
    'End with one clear question or next step that moves the sale forward.',
    'Output only the message text — no quotes, no preamble, no sign-off name.',
  ];
  if (profile) {
    // Guardrails are hard rules from the tenant themselves.
    for (const rule of profile.guardrails) systemParts.push(`Guardrail: ${rule}`);
    if (profile.catalogue.length) {
      systemParts.push(
        'The only prices you may state are these catalogue prices, exactly as written. If asked about anything not listed, say you will confirm and get back — never guess a price.'
      );
    }
    if (profile.disqualifiers.length) {
      systemParts.push(
        `If the enquiry is clearly one of these, close politely and do not sell: ${profile.disqualifiers.map((d) => `${d.label} (${d.reason})`).join('; ')}.`
      );
    }
  }
  const system = systemParts.join(' ');

  const lines: string[] = [];
  lines.push(
    input.purpose === 'FOLLOW_UP'
      ? `Draft a follow-up message to re-engage this lead. The follow-up was scheduled as: ${input.nextAction || 'a general check-in'}.`
      : "Draft a reply to the lead's latest message."
  );
  lines.push(`Lead: ${input.leadName}${input.leadSource ? ` (came in via ${input.leadSource})` : ''}`);
  if (profile?.offer) lines.push(`This business's offer: ${profile.offer}`);
  if (profile?.catalogue.length) {
    lines.push('Catalogue (only prices you may state):');
    for (const item of profile.catalogue) {
      const price = formatCataloguePrice(item);
      lines.push(`- ${item.name}${price ? ` — ${price}` : ''}${item.description ? `: ${item.description}` : ''}`);
    }
  }
  if (profile?.knowledgeBase.length) {
    lines.push('Knowledge base facts you may rely on (nothing beyond these):');
    for (const fact of profile.knowledgeBase) lines.push(`- ${fact}`);
  }
  if (profile) {
    const question = nextQualificationQuestion(profile, prospectText(input));
    if (question) {
      lines.push(`Qualification still missing — end by asking this, in your own words: ${question}`);
    }
  }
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
  const hasKey = hasOpenAiKey();
  if (!hasKey) {
    return { draft: deterministicDraft(input), source: 'FALLBACK' };
  }

  try {
    const { system, user } = buildPrompts(input);
    const result = await generateText({
      model: openai(AI_MODELS.fast),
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
