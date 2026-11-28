import { generateObject } from 'ai';
import { openai } from '@ai-sdk/openai';
import { z } from 'zod';

/**
 * AI lead briefs (Phase AI-2): an on-demand, structured summary of a
 * lead and their conversation for the person about to work them —
 * where things stand, what the lead wants, what is blocking, and the
 * suggested next step.
 *
 * Read-only by design: it never writes to the lead, never sends, and
 * only ever summarises what is in the thread and the lead's record.
 * Like every AI service in this codebase it degrades honestly — with
 * no OPENAI_API_KEY (or on any model error) it assembles the brief
 * deterministically from the lead's own data, labelled FALLBACK.
 */

export interface BriefMessage {
  senderType: string; // PROSPECT | HUMAN | AI
  content: string;
}

export interface LeadBriefInput {
  businessName: string;
  leadName: string;
  leadSource?: string | null;
  leadStatus?: string | null;
  aiAssessment?: string | null;
  nextStepsRecommendation?: string | null;
  nextAction?: string | null;
  /** Chronological — oldest first, most recent last. */
  messages: BriefMessage[];
}

export interface LeadBrief {
  summary: string;
  leadWants: string;
  blockers: string;
  nextStep: string;
  source: 'AI' | 'FALLBACK';
}

const briefSchema = z.object({
  summary: z.string().describe('Two or three sentences: where this enquiry stands right now, grounded only in the conversation and notes provided.'),
  leadWants: z.string().describe('What the lead is trying to achieve or buy, in one or two sentences. Say "Not stated yet" if the conversation does not say.'),
  blockers: z.string().describe('Objections, unanswered questions, delays or missing information holding this up. Say "None visible yet" if there are none.'),
  nextStep: z.string().describe('The single most useful next action for the sales person, in one sentence.'),
});

function deterministicBrief(input: LeadBriefInput): LeadBrief {
  const lastProspect = [...input.messages].reverse().find((m) => m.senderType === 'PROSPECT');
  const summary =
    input.aiAssessment ||
    (lastProspect
      ? `Latest message from the lead: "${lastProspect.content.slice(0, 220)}"`
      : 'No conversation recorded yet for this lead.');
  return {
    summary,
    leadWants: lastProspect
      ? `Most recently, the lead said: "${lastProspect.content.slice(0, 220)}"`
      : 'Not stated yet',
    blockers: 'None visible yet',
    nextStep:
      input.nextStepsRecommendation ||
      input.nextAction ||
      'Reply to the lead and confirm the next step with them.',
    source: 'FALLBACK',
  };
}

export async function generateLeadBrief(input: LeadBriefInput): Promise<LeadBrief> {
  const hasKey = Boolean(process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY.trim().length > 5);
  if (!hasKey) {
    return deterministicBrief(input);
  }

  try {
    const transcript = input.messages
      .slice(-14)
      .map((m) => `${m.senderType === 'PROSPECT' ? 'Lead' : m.senderType === 'AI' ? 'Team (AI assistant)' : 'Team'}: ${m.content}`)
      .join('\n');

    const result = await generateObject({
      model: openai('gpt-4o-mini'),
      schema: briefSchema,
      messages: [
        {
          role: 'system',
          content:
            `You brief sales people at ${input.businessName} before they work a lead. ` +
            'Summarise only what the conversation and notes actually say — never invent prices, commitments, facts or history. ' +
            'Be concrete and brief. Nigerian business English.',
        },
        {
          role: 'user',
          content: [
            `Lead: ${input.leadName}${input.leadSource ? ` (came in via ${input.leadSource})` : ''}${input.leadStatus ? ` — status: ${input.leadStatus}` : ''}`,
            input.aiAssessment ? `Existing qualification assessment: ${input.aiAssessment}` : '',
            input.nextStepsRecommendation ? `Recommended next steps on file: ${input.nextStepsRecommendation}` : '',
            input.nextAction ? `Scheduled next action: ${input.nextAction}` : '',
            transcript ? `Conversation:\n${transcript}` : 'Conversation: (none recorded yet)',
          ]
            .filter(Boolean)
            .join('\n'),
        },
      ],
    });

    return { ...result.object, source: 'AI' };
  } catch (error) {
    console.error('[AI leadBrief] generation failed, using fallback brief:', error);
    return deterministicBrief(input);
  }
}
