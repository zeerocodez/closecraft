/**
 * Plain-language layer for the DSS student experience (11 Dec 2026).
 *
 * Emmanuel's standing rule: assume every student is a complete newbie —
 * no sales vocabulary, possibly their first online course. Every label
 * a student sees comes through here so jargon ("rubric", "capstone",
 * "handoff", "evidence hash") never reaches the screen unexplained.
 *
 * One coherent scoring story, everywhere:
 * - A practice chat checks a few skills. Each skill is worth 2 points.
 *   A typical practice chat checks 3 skills, so it is scored out of 6.
 * - The final exam checks all 8 skills, so it is scored out of 16.
 * - The pass mark is always the same: at least 75%.
 *   Practice: 5 of 6. Final exam: 12 of 16.
 */

export const PASS_FRACTION = 0.75;

/** Smallest whole score that passes for a given maximum. */
export function passMarkFor(maxPossibleScore: number): number {
  if (!maxPossibleScore || maxPossibleScore <= 0) return 0;
  return Math.ceil(maxPossibleScore * PASS_FRACTION);
}

export function scorePassed(totalScore: number, maxPossibleScore: number): boolean {
  return maxPossibleScore > 0 && totalScore >= passMarkFor(maxPossibleScore);
}

/** "4 of 6 points — pass mark is 5" */
export function scoreSentence(totalScore: number, maxPossibleScore: number): string {
  const max = maxPossibleScore || 0;
  return `${totalScore} of ${max} points — pass mark is ${passMarkFor(max)}`;
}

export const SCORE_STORY =
  'How scoring works: each skill is worth 2 points. A practice chat checks a few skills (usually 3, so it is scored out of 6). The final exam checks all 8 skills (scored out of 16). The pass mark is always 75% — 5 of 6 in practice, 12 of 16 in the final exam.';

export interface PlainCriterion {
  key: string;
  /** Short name a newbie understands. */
  name: string;
  /** One plain sentence: what good looks like. */
  whatGoodLooksLike: string;
}

export const PLAIN_CRITERIA: Record<string, PlainCriterion> = {
  offer_accuracy: {
    key: 'offer_accuracy',
    name: 'Telling the truth about the offer',
    whatGoodLooksLike:
      'You describe only what the product really includes and what it costs. You never invent features, prices or promises.',
  },
  buyer_fit_qualification: {
    key: 'buyer_fit_qualification',
    name: 'Checking the buyer is a good fit',
    whatGoodLooksLike:
      'You ask about their size, budget, timing and who decides, so you can tell whether this offer can actually help them.',
  },
  discovery: {
    key: 'discovery',
    name: 'Asking good questions',
    whatGoodLooksLike:
      'You ask open questions to find the buyer’s real problem and what it is costing them, before you talk about the product.',
  },
  listening_checked_summaries: {
    key: 'listening_checked_summaries',
    name: 'Listening and checking you understood',
    whatGoodLooksLike:
      'You repeat back what the buyer said in your own words and ask “did I get that right?” before moving on.',
  },
  value_explanation: {
    key: 'value_explanation',
    name: 'Explaining why it helps them',
    whatGoodLooksLike:
      'You connect the product to the exact problem the buyer described — not a list of features.',
  },
  objection_diagnosis: {
    key: 'objection_diagnosis',
    name: 'Handling worries calmly',
    whatGoodLooksLike:
      'When the buyer hesitates (price, timing, past bad experience), you ask what is really behind it instead of arguing.',
  },
  decision_commercial: {
    key: 'decision_commercial',
    name: 'Agreeing a clear next step',
    whatGoodLooksLike:
      'You end with one clear next step, a date, and who needs to be there — no pressure, no vague “let me know”.',
  },
  records_handoff: {
    key: 'records_handoff',
    name: 'Writing clear notes',
    whatGoodLooksLike:
      'After the chat you write short, accurate notes: what the buyer needs, what was agreed, and what happens next.',
  },
};

export function plainCriterion(key: string, fallbackLabel?: string | null): PlainCriterion {
  return (
    PLAIN_CRITERIA[key] || {
      key,
      name: fallbackLabel || 'Sales skill',
      whatGoodLooksLike: 'How well you showed this skill in the conversation.',
    }
  );
}

/** 0 / 1 / 2 in plain words. */
export function plainSkillScore(score: number | null | undefined, notAssessed = false): string {
  if (notAssessed || score === null || score === undefined) return 'Not checked this time';
  if (score >= 2) return '2 of 2 — done well';
  if (score === 1) return '1 of 2 — partly there';
  return '0 of 2 — not shown yet';
}

export function plainDifficulty(difficulty?: string | null): string {
  switch ((difficulty || '').toUpperCase()) {
    case 'FOUNDATIONAL':
      return 'Beginner level';
    case 'INTERMEDIATE':
      return 'Building up';
    case 'ADVANCED':
      return 'Harder';
    case 'CAPSTONE':
      return 'Final exam';
    default:
      return 'Practice';
  }
}

export function plainChannel(channel?: string | null): string {
  switch ((channel || '').toUpperCase()) {
    case 'WHATSAPP':
      return 'WhatsApp chat';
    case 'EMAIL':
      return 'Email';
    case 'PHONE':
    case 'CALL':
      return 'Phone call';
    case 'VIDEO':
    case 'ZOOM':
      return 'Video call';
    case 'INSTAGRAM':
      return 'Instagram chat';
    default:
      return channel ? channel.charAt(0) + channel.slice(1).toLowerCase() : 'Chat';
  }
}

export function plainRole(role?: string | null): string {
  const r = (role || '').toUpperCase();
  if (r.includes('SETTER') || r.includes('SDR')) return 'You are the setter — you start the conversation and book the next step';
  if (r.includes('CLOSER')) return 'You are the closer — you help the buyer decide and agree the next step';
  return role ? `Your role: ${role}` : 'You are the sales rep';
}

/** The five journey steps shown on the student home. */
export const JOURNEY_STEPS = [
  { key: 'learn', label: 'Learn', plain: 'Watch and read short lessons' },
  { key: 'practise', label: 'Practise', plain: 'Chat with AI buyers — safe to make mistakes' },
  { key: 'scored', label: 'Get scored', plain: 'See exactly what to improve' },
  { key: 'certified', label: 'Get certified', plain: 'Pass the final exam (12 of 16)' },
  { key: 'work', label: 'Stage 5: real work', plain: 'Live practice with real employers' },
] as const;

export type JourneyStepKey = (typeof JOURNEY_STEPS)[number]['key'];

/**
 * Honest drill counters. A drill counts as completed only when it has a
 * finished score; a started-but-unfinished chat never counts.
 * (11 Dec 2026: the counter showed "1 completed" for a student who had
 * completed none, because it counted every started session.)
 */
export interface DrillSessionLike {
  status?: string | null;
  mode?: string | null;
  evaluations?: Array<{ state?: string | null; passedThreshold?: boolean | null }> | null;
}

export function honestDrillCounters(sessions: DrillSessionLike[]) {
  const list = Array.isArray(sessions) ? sessions : [];
  // Guided practice is rehearsal: it never counts as a completed or
  // passed drill and never counts toward certification.
  const scored = list.filter(
    (s) =>
      s.mode !== 'GUIDED_PRACTICE' &&
      (s.evaluations || []).some((e) => (e.state || 'COMPLETED') === 'COMPLETED'),
  );
  const guided = list.filter(
    (s) =>
      s.mode === 'GUIDED_PRACTICE' &&
      (s.evaluations || []).some((e) => (e.state || 'COMPLETED') === 'COMPLETED'),
  );
  const passed = scored.filter((s) =>
    (s.evaluations || []).some(
      (e) => (e.state || 'COMPLETED') === 'COMPLETED' && e.passedThreshold,
    ),
  );
  const waitingForScore = list.filter(
    (s) =>
      s.status === 'AWAITING_EVALUATION' ||
      (s.status === 'COMPLETED' &&
        !(s.evaluations || []).some((e) => (e.state || 'COMPLETED') === 'COMPLETED')),
  );
  const inProgress = list.filter((s) => s.status === 'IN_PROGRESS' || s.status === 'PAUSED');
  return {
    guided: guided.length,
    completed: scored.length,
    passed: passed.length,
    waitingForScore: waitingForScore.length,
    inProgress: inProgress.length,
  };
}

/** Plain message for any failure a student might meet. Never raw errors. */
export const PLAIN_ERRORS = {
  startDrill:
    'We could not start this practice chat just now. Nothing is lost — tap the button to try again. If it keeps failing, check your internet connection.',
  sendMessage:
    'Your message did not send. It is still in the box below — check your connection and tap Send again.',
  buyerReply:
    'Your message is saved, but the buyer’s reply did not come through. Tap “Get the buyer’s reply” to continue — you will not lose your message.',
  scoring:
    'Your practice chat is saved. We could not finish your score just now — tap “Get my score” to try again. You do not need to redo the chat.',
  hint: 'We could not load a hint just now. You can keep chatting, or tap the hint button again.',
  generic:
    'Something did not load properly. Your work is saved. Tap to try again, or go back to your home page.',
  signIn: 'Please sign in again to continue. Your progress is saved.',
} as const;

/**
 * Turn any thrown value into a safe student-facing message. Raw error
 * text (including masked server errors like "Minified React error
 * #441") must never reach the screen.
 */
export function plainErrorMessage(err: unknown, fallback: string = PLAIN_ERRORS.generic): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  if (/unauthori[sz]ed|sign in|not authenticated/i.test(raw)) return PLAIN_ERRORS.signIn;
  return fallback;
}
