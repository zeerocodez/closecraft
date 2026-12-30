import { generateObject } from 'ai';
import { openai } from '@ai-sdk/openai';
import { AI_MODELS, hasOpenAiKey } from '@/lib/ai/config';
import { z } from 'zod';
import { policyToEditableText } from '@/lib/capture/scoring';

export interface LeadQualificationResult {
  intentScore: number;
  fitScore: number;
  urgencyScore: number;
  estimatedValue: number;
  budget?: string;
  authority?: string;
  need?: string;
  timeline?: string;
  priority: number;
  nextActionType: 'RESPOND' | 'SEND_NURTURE_SEQUENCE' | 'ASSIGN_HUMAN' | 'SEND_BOOKING_LINK';
  recommendedActor: 'HUMAN' | 'AUTOMATION' | 'AI';
  actionReason: string;
  intentEvidence: string;
  fitEvidence: string;
  urgencyEvidence: string;
  targetRole: 'CLOSER' | 'SETTER';
  aiAssessment: string;
  nextStepsRecommendation: string;
}

/**
 * Parses a numerical amount from a string (handles 500k, 500000, ₦12M, etc.)
 */
function parseAmount(text: string): number | null {
  const mMatch = text.match(/(?:₦|NGN|\$|€|£)?\s*(\d+[\d,.]*)\s*(?:m|million)\b/i);
  if (mMatch) {
    const val = parseFloat(mMatch[1].replace(/,/g, ''));
    if (!isNaN(val)) return val * 1000000;
  }
  const kMatch = text.match(/(?:₦|NGN|\$|€|£)?\s*(\d+[\d,.]*)\s*(?:k|thousand)\b/i);
  if (kMatch) {
    const val = parseFloat(kMatch[1].replace(/,/g, ''));
    if (!isNaN(val)) return val * 1000;
  }
  // Explicit currency symbol match: ₦500,000 or NGN 500,000 or $5,000
  const currencyMatch = text.match(/(?:₦|NGN|\$|€|£)\s*(\d+[\d,.]*)/i);
  if (currencyMatch) {
    const val = parseFloat(currencyMatch[1].replace(/,/g, ''));
    if (!isNaN(val)) return val;
  }
  // Explicit budget keyword: budget: 500000 or budget is 500000
  const budgetKeywordMatch = text.match(/(?:budget|amount|worth|cost|spend|paying)(?:\s*(?:is|of|:|-)?\s*)(?:₦|NGN|\$)?\s*(\d+[\d,.]*)/i);
  if (budgetKeywordMatch) {
    const val = parseFloat(budgetKeywordMatch[1].replace(/,/g, ''));
    if (!isNaN(val)) return val;
  }
  return null;
}

/**
 * Intelligent deterministic qualification analyzer
 * Strictly evaluates incoming leads against tenant-specific ICP and qualification policy.
 */
export function deterministicAnalyze(
  message: string, 
  customData?: string | null, 
  explicitIntent?: number,
  qualificationPolicy?: string | null
): LeadQualificationResult {
  const text = (message + ' ' + (customData || '')).toLowerCase();
  // Slice A: structured qualification config lives in the same column as
  // JSON — evaluate against its human-readable offer/KB text, never raw JSON.
  const policyText = policyToEditableText(qualificationPolicy).toLowerCase();
  
  // 1. Calculate Intent
  let intentScore = typeof explicitIntent === 'number' && !isNaN(explicitIntent) && explicitIntent > 0 
    ? explicitIntent 
    : 55;

  const highIntentKeywords = [
    'pricing', 'contract', 'proposal', 'enterprise', 'urgent', 'asap', 'immediately', 
    'closers', 'hire', 'ready to buy', 'budget', 'demo', 'call me', 'reps', 'schedule', 
    'cost', 'implement', 'purchase', 'quote'
  ];
  const lowIntentKeywords = [
    'browsing', 'student', 'just looking', 'free', 'not sure', 'later', 'someday', 'curious'
  ];

  let highMatches = 0;
  for (const kw of highIntentKeywords) {
    if (text.includes(kw)) highMatches++;
  }
  let lowMatches = 0;
  for (const kw of lowIntentKeywords) {
    if (text.includes(kw)) lowMatches++;
  }

  if (explicitIntent === undefined || explicitIntent === 50) {
    intentScore = Math.min(98, Math.max(20, 50 + (highMatches * 12) - (lowMatches * 20)));
  }

  // 2. Calculate Urgency
  let urgencyScore = 50;
  if (text.includes('urgent') || text.includes('asap') || text.includes('immediately') || text.includes('this week') || text.includes('today') || text.includes('30 days')) {
    urgencyScore = 95;
  } else if (text.includes('next month') || text.includes('60 days') || text.includes('q4') || text.includes('soon')) {
    urgencyScore = 75;
  } else if (text.includes('next year') || text.includes('90 days') || text.includes('future') || lowMatches > 0) {
    urgencyScore = 35;
  }

  // 3. Calculate ICP Fit & Extract Financials
  let fitScore = 70;
  const leadAmount = parseAmount(text);
  // Do not inflate pipeline with unconfirmed default estimates; represent unknown value as 0 (Pending Discovery)
  const estimatedValue = leadAmount ?? 0;

  // 4. Evaluate against Organization Qualification Policy (if configured)
  let policyEvaluated = false;
  let policyPassed = true;
  let policyFailureReason = '';

  if (policyText.trim().length > 0) {
    policyEvaluated = true;

    // Check minimum budget threshold in policy
    if (policyText.includes('budget') || policyText.includes('₦') || policyText.includes('$') || policyText.includes('minimum')) {
      const minPolicyBudget = parseAmount(policyText);
      if (minPolicyBudget && leadAmount !== null) {
        if (leadAmount < minPolicyBudget) {
          policyPassed = false;
          policyFailureReason = `Stated budget (₦${leadAmount.toLocaleString()}) is below organization minimum threshold (₦${minPolicyBudget.toLocaleString()}).`;
        }
      }
    }

    // Check authority requirements in policy
    if (policyText.includes('founder') || policyText.includes('director') || policyText.includes('ceo') || policyText.includes('c-level')) {
      const hasExec = text.includes('founder') || text.includes('director') || text.includes('ceo') || text.includes('co-founder') || text.includes('partner') || text.includes('manager');
      if (!hasExec && (text.includes('job seeker') || text.includes('student') || text.includes('graduate'))) {
        policyPassed = false;
        policyFailureReason = policyFailureReason || `Lead role does not meet required executive decision-maker authority specified in tenant policy.`;
      }
    }

    // Check exclusion/disqualification rules in policy
    if (policyText.includes('disqualify') || policyText.includes('b2b only')) {
      if (policyText.includes('b2b only') && (text.includes('individual') || text.includes('job seeker'))) {
        policyPassed = false;
        policyFailureReason = policyFailureReason || `Tenant qualification policy requires B2B commercial entities only.`;
      }
    }
  }

  // Calculate Fit & Priority based on Policy evaluation
  let actionReason = '';
  let nextActionType: LeadQualificationResult['nextActionType'] = 'RESPOND';
  let recommendedActor: LeadQualificationResult['recommendedActor'] = 'AI';

  if (policyEvaluated && !policyPassed) {
    // Fails organization custom criteria
    fitScore = 25;
    intentScore = Math.min(intentScore, 40);
    const priority = Math.min(30, Math.round((intentScore * 0.4) + (fitScore * 0.4) + (urgencyScore * 0.2)));
    nextActionType = 'SEND_NURTURE_SEQUENCE';
    recommendedActor = 'AUTOMATION';
    actionReason = `Disqualified by Organization ICP Policy: ${policyFailureReason} Enrolled in automated nurture.`;

    return {
      intentScore,
      fitScore,
      urgencyScore,
      estimatedValue,
      budget: leadAmount ? `₦${leadAmount.toLocaleString()}` : undefined,
      authority: /founder|director|ceo|owner/.test(text) ? 'Executive' : undefined,
      need: message?.trim() ? message.slice(0, 150) : undefined,
      timeline: urgencyScore >= 80 ? 'Immediate (< 14 days)' : undefined,
      priority,
      nextActionType,
      recommendedActor,
      actionReason,
      intentEvidence: `Score ${intentScore}/100 adjusted because lead did not satisfy tenant qualification rules.`,
      fitEvidence: `Evaluated against Tenant ICP Policy: Disqualified (${policyFailureReason})`,
      urgencyEvidence: `Urgency scored at ${urgencyScore}/100 based on prospect timeline.`,
      targetRole: 'SETTER',
      aiAssessment: `Disqualified by Organization ICP Policy: ${policyFailureReason}`,
      nextStepsRecommendation: 'Do not assign to closer. Send automated nurture campaign or request additional qualification details.'
    };
  }

  // Meets criteria or standard evaluation
  if (text.includes('enterprise') || text.includes('team') || text.includes('reps') || text.includes('company') || text.includes('logistics') || text.includes('consulting') || text.includes('founder')) {
    fitScore = 92;
  } else if (lowMatches > 0) {
    fitScore = 40;
  }

  const priority = Math.min(100, Math.round((intentScore * 0.5) + (urgencyScore * 0.3) + (fitScore * 0.2)));

  if (intentScore >= 80 || (fitScore >= 85 && urgencyScore >= 75)) {
    nextActionType = 'ASSIGN_HUMAN';
    recommendedActor = 'HUMAN';
    actionReason = policyEvaluated 
      ? `High intent (${intentScore}/100) & verified match with Organization ICP Policy. Fast-track human discovery call within 15m SLA.`
      : `High intent (${intentScore}/100) & urgent buying signals. Fast-track human discovery call within 15m SLA.`;
  } else if (intentScore >= 55) {
    nextActionType = 'SEND_BOOKING_LINK';
    recommendedActor = 'AI';
    actionReason = `Qualified prospect (${intentScore}/100). Auto-dispatch interactive demo and calendar booking invitation.`;
  } else {
    nextActionType = 'SEND_NURTURE_SEQUENCE';
    recommendedActor = 'AUTOMATION';
    actionReason = `Low intent exploration (${intentScore}/100). Enroll in automated nurture sequence to warm up deal.`;
  }

  const isCloserTier = intentScore >= 75 || fitScore >= 80 || (leadAmount && leadAmount >= 250000);
  const targetRole: 'CLOSER' | 'SETTER' = isCloserTier ? 'CLOSER' : 'SETTER';

  const statedBudget = leadAmount ? `₦${leadAmount.toLocaleString()} (Prospect-Stated)` : 'Not yet established (Pending Discovery)';
  const authorityRole = text.includes('founder') || text.includes('ceo') || text.includes('director') || text.includes('owner') || text.includes('managing partner')
    ? 'Executive Decision Maker (Stated/Inferred)' 
    : (text.includes('manager') || text.includes('lead') ? 'Evaluator / Manager (Inferred)' : 'Contact / Pending Discovery');

  const statedTimeline = urgencyScore >= 80 
    ? 'Immediate (< 30 days) (Stated Urgency)' 
    : (urgencyScore <= 35 ? 'Longer-term (> 90 days) (Inferred)' : '1-3 months (Pending Discovery)');

  const aiAssessment = `[Analysis Mode: Deterministic Policy Fallback Engine]\n` +
    `• ICP Fit: ${fitScore}/100 • Intent: ${intentScore}/100 • Urgency: ${urgencyScore}/100 • Priority: ${priority}/100\n` +
    `• Decision Authority: ${authorityRole}\n` +
    `• Stated Budget: ${statedBudget}\n` +
    `• Commercial Need: ${(message || 'Commercial requirements inquiry').slice(0, 120)}\n` +
    `• Purchase Timeline: ${statedTimeline}\n` +
    `• Deal Health: ${fitScore >= 75 && intentScore >= 70 ? '🟢 High Conversion Probability' : '🟡 Discovery & Human Qualification Required'}`;

  const needSummary = message ? message.slice(0, 80) : 'your inquiry';

  const nextStepsRecommendation = isCloserTier
    ? `🎯 HIGH-INTENT CLOSING PROTOCOL (HUMAN REVIEW REQUIRED):\n` +
      `• Prescribed WhatsApp Opener: "Hi! Thanks for reaching out regarding ${needSummary}. I'm reviewing your requirements with our team—do you have 10 minutes today or tomorrow for a quick call?"\n` +
      `• Channel: WhatsApp Direct Message / Quick Call\n` +
      `• Objective: Validate scope, confirm timeline, and schedule a formal proposal discussion.\n` +
      `• SLA: Reach out within 15 minutes while intent is high.`
    : `📋 DISCOVERY & QUALIFICATION PROTOCOL (HUMAN REVIEW REQUIRED):\n` +
      `• Prescribed WhatsApp Opener: "Hello! Thanks for connecting. We received your note regarding ${needSummary}. Could you share a bit more about what you're looking to achieve so we can prepare the right solution for you?"\n` +
      `• Channel: WhatsApp Message or Discovery Call\n` +
      `• Objective: Gather project details, confirm budget, and qualify readiness for proposal.`;

  return {
    intentScore,
    fitScore,
    urgencyScore,
    estimatedValue,
    budget: leadAmount ? `₦${leadAmount.toLocaleString()}` : undefined,
    authority: /founder|ceo|director|owner|managing partner/.test(text)
      ? 'Executive Decision Maker'
      : text.includes('manager') ? 'Manager' : undefined,
    need: message?.trim() ? message.slice(0, 150) : undefined,
    timeline: urgencyScore >= 80 ? 'Immediate (< 30 days)' : urgencyScore === 75 ? 'Soon / next month' : undefined,
    priority,
    nextActionType,
    recommendedActor,
    actionReason,
    intentEvidence: `Derived from prospect request and buying intent signals: "${(message || 'Inbound inquiry').slice(0, 80)}"`,
    fitEvidence: policyEvaluated 
      ? `ICP Fit assessed at ${fitScore}/100. Lead verified against Tenant Qualification Policy.`
      : `ICP Fit assessed at ${fitScore}/100 based on B2B profile and team requirements.`,
    urgencyEvidence: `Urgency scored at ${urgencyScore}/100 based on deployment timeline.`,
    targetRole,
    aiAssessment,
    nextStepsRecommendation
  };
}

export async function extractLeadQualificationData(
  message: string, 
  customData?: string | null,
  explicitIntent?: number,
  qualificationPolicy?: string | null
): Promise<LeadQualificationResult> {
  const hasKey = hasOpenAiKey();

  if (!hasKey) {
    return deterministicAnalyze(message, customData, explicitIntent, qualificationPolicy);
  }

  try {
    const result = await generateObject({
      model: openai(AI_MODELS.fast),
      schema: z.object({
        intentScore: z.number().min(1).max(100).describe('Estimated buying intent from 1 to 100 based on the message urgency and specifics.'),
        fitScore: z.number().min(1).max(100).describe('ICP Fit score 1-100 based on tenant policy and company profile.'),
        urgencyScore: z.number().min(1).max(100).describe('Urgency score 1-100.'),
        estimatedValue: z.number().describe('Estimated deal value in NGN.'),
        budget: z.string().optional().describe('Extracted budget if mentioned.'),
        authority: z.string().optional().describe('Extracted authority/role if mentioned.'),
        need: z.string().optional().describe('The core problem or need the lead is trying to solve.'),
        timeline: z.string().optional().describe('When they need the solution by.'),
        priority: z.number().min(1).max(100).describe('Priority score for sales team follow up (1-100).'),
        nextActionType: z.enum(['RESPOND', 'SEND_NURTURE_SEQUENCE', 'ASSIGN_HUMAN', 'SEND_BOOKING_LINK']).describe('The recommended next best action type.'),
        recommendedActor: z.enum(['HUMAN', 'AUTOMATION', 'AI']).describe('Who should take the next action.'),
        actionReason: z.string().describe('Reason for the recommended next action referencing the qualification policy.'),
        intentEvidence: z.string().describe('Explainable evidence for intent.'),
        fitEvidence: z.string().describe('Explainable evidence for ICP fit evaluated against the tenant policy.'),
        urgencyEvidence: z.string().describe('Explainable evidence for urgency.'),
        targetRole: z.enum(['CLOSER', 'SETTER']).describe('Whether lead should be assigned to a CLOSER or SETTER.'),
        aiAssessment: z.string().describe('AI summary assessment of qualification and buyer intent.'),
        nextStepsRecommendation: z.string().describe('Prescribed next steps and recommended opener for sales team.')
      }),
      prompt: `Analyze the following lead information for the Closecraft Revenue Engine according to the Tenant's Specific Qualification Policy.

TENANT QUALIFICATION POLICY (MANDATORY - YOU MUST SCORE AND QUALIFY STRICTLY ACCORDING TO THIS POLICY):
${policyToEditableText(qualificationPolicy) || 'Default: Score leads on intent, budget, authority, need, and urgency.'}

CRITICAL ACCURACY GUIDELINES:
1. Do NOT fabricate or assume budget figures. If the prospect did not mention a numerical budget or currency amount, set estimatedValue to 0 and leave budget undefined.
2. Distinguish information explicitly stated by the prospect from facts inferred by context.
3. If decision-making authority or purchase timeline cannot be determined from the message, state "Pending Discovery".
4. Label your assessment with [Analysis Mode: AI Model Assessment (GPT-4o)].

Lead Message / Inquiry:
${message}

Additional Data:
${customData || 'None'}

Explicit Intent Score:
${explicitIntent ?? 'None'}
`
    });

    const obj = result.object as Record<string, unknown>;
    for (const k of ['budget', 'authority', 'need', 'timeline']) {
      const v = obj[k];
      if (typeof v === 'string' && /pending discovery|^flexible$|^individual$|stated in notes|general inquiry/i.test(v.trim())) obj[k] = undefined;
    }
    return result.object;
  } catch (error) {
    console.warn('[AI Extractor] OpenAI call failed, falling back to policy-aware deterministic engine:', error);
    return deterministicAnalyze(message, customData, explicitIntent, qualificationPolicy);
  }
}
