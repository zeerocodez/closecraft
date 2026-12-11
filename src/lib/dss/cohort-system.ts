/**
 * DSS January-cohort readiness system (11 Dec 2026).
 * Emmanuel: "Use your recommendation to run this build." — adopting
 * DSS_WORLD_CLASS_PLAN.md. Pure logic, no DB: cohort cap/waitlist,
 * pods, readiness check, coach feedback SLA, outcomes funnel,
 * sponsored seats, pacing. Decisions: cap 30–45 (2–3 pods of 10–15),
 * readiness not pedigree, 1 coach/pod, 24h feedback SLA, publish
 * funnel with Week-1 starters denominator, sponsored inclusion track.
 */

export const COHORT_CAP_MIN = 30;
export const COHORT_CAP_MAX = 45;
export const POD_MIN = 10;
export const POD_MAX = 15;
export const FEEDBACK_SLA_HOURS = 24;
export const COMPLETION_TARGET_PERCENT = 80;

export function clampCohortCap(cap: number): number {
  if (!Number.isFinite(cap)) return COHORT_CAP_MAX;
  return Math.min(COHORT_CAP_MAX, Math.max(1, Math.floor(cap)));
}

/** Cap enforcement: honest waitlist, never silent overfill. */
export function cohortSeatDecision(activeCount: number, cap: number): {
  status: 'ACTIVE' | 'WAITLISTED';
  seatsLeft: number;
  message: string;
} {
  const limit = clampCohortCap(cap);
  const seatsLeft = Math.max(0, limit - activeCount);
  if (activeCount < limit) {
    return { status: 'ACTIVE', seatsLeft: seatsLeft - 1, message: 'Seat confirmed in this cohort.' };
  }
  return {
    status: 'WAITLISTED',
    seatsLeft: 0,
    message: `This cohort is full (${limit} seats). You are on the waitlist — we will contact you if a seat opens or for the next cohort.`,
  };
}

/** How many pods a cohort of `students` needs at 10–15 per pod. */
export function podsNeeded(students: number): number {
  if (students <= 0) return 0;
  return Math.max(1, Math.ceil(students / POD_MAX));
}

export function podHasRoom(currentSize: number): boolean {
  return currentSize < POD_MAX;
}

/* ---------------- Readiness check (not pedigree) ---------------- */

export interface ReadinessAnswers {
  /** Short comprehension answer, free text. */
  comprehension?: string;
  device?: string; // smartphone | laptop | shared | none
  internet?: string; // reliable | sometimes | rarely
  powerPlan?: string; // yes | partial | no
  weeklyHours?: number;
  goal?: string;
  sponsoredInterest?: boolean;
}

export type ReadinessResult = 'READY' | 'READY_WITH_SUPPORT' | 'NOT_YET';

export function assessReadiness(a: ReadinessAnswers): {
  result: ReadinessResult;
  headline: string;
  nextSteps: string[];
  supportFlags: string[];
} {
  const supportFlags: string[] = [];
  const nextSteps: string[] = [];
  let hardBlock = false;

  const words = (a.comprehension || '').trim().split(/\s+/).filter(Boolean).length;
  if (words < 8) {
    supportFlags.push('english-confidence');
    nextSteps.push('Practise writing short, clear replies — your coach will help you build this in Week 1.');
  }
  if (!a.device || a.device === 'none') {
    hardBlock = true;
    supportFlags.push('no-device');
    nextSteps.push('You need a smartphone or laptop you can use every study day. Tell admissions if this is the only barrier — sponsored support may help.');
  } else if (a.device === 'shared') {
    supportFlags.push('shared-device');
    nextSteps.push('Agree fixed study times on the shared device so lessons are never missed.');
  }
  if (a.internet === 'rarely' || !a.internet) {
    supportFlags.push('internet');
    nextSteps.push('Plan a low-data routine: download the study guide, use text lessons, and tell your coach early when data runs out.');
  }
  if (a.powerPlan === 'no' || !a.powerPlan) {
    supportFlags.push('power');
    nextSteps.push('Make a power plan (charge overnight, know a backup spot) — deadlines are windows, not single hours.');
  }
  const hours = Number(a.weeklyHours || 0);
  if (hours < 4) {
    hardBlock = true;
    supportFlags.push('time');
    nextSteps.push('The Sprint needs about 6–8 focused hours a week. If you cannot protect at least 4, start with the free masterclass and join the next cohort when time opens up.');
  } else if (hours < 6) {
    supportFlags.push('time-tight');
    nextSteps.push('Your hours are tight but workable — use the weekly target on your dashboard and tell your coach your schedule.');
  }
  if (!(a.goal || '').trim()) {
    supportFlags.push('goal-unclear');
    nextSteps.push('Write one clear goal (for example: "book calls for a real estate team") — it keeps you going in hard weeks.');
  }

  if (hardBlock) {
    return {
      result: 'NOT_YET',
      headline: 'Not yet — and here is exactly what to fix first. This is not a rejection of you.',
      nextSteps,
      supportFlags,
    };
  }
  if (supportFlags.length > 0) {
    return {
      result: 'READY_WITH_SUPPORT',
      headline: 'You are ready, with a support plan. Your coach will know what to watch for.',
      nextSteps,
      supportFlags,
    };
  }
  return {
    result: 'READY',
    headline: 'You are ready for the January cohort.',
    nextSteps: ['Watch your email/WhatsApp for your pod, coach and start date.'],
    supportFlags,
  };
}

/* ---------------- Coach feedback SLA ---------------- */

export function feedbackDueAt(submittedAt: Date): Date {
  return new Date(submittedAt.getTime() + FEEDBACK_SLA_HOURS * 3600_000);
}

export function feedbackSlaState(submittedAt: Date, feedbackAt: Date | null, now = new Date()): {
  state: 'DONE_ON_TIME' | 'DONE_LATE' | 'DUE_SOON' | 'OVERDUE' | 'WAITING';
  dueAt: Date;
  hoursLeft: number;
} {
  const dueAt = feedbackDueAt(submittedAt);
  const hoursLeft = Math.round(((dueAt.getTime() - now.getTime()) / 3600_000) * 10) / 10;
  if (feedbackAt) {
    return { state: feedbackAt <= dueAt ? 'DONE_ON_TIME' : 'DONE_LATE', dueAt, hoursLeft };
  }
  if (now > dueAt) return { state: 'OVERDUE', dueAt, hoursLeft };
  if (hoursLeft <= 6) return { state: 'DUE_SOON', dueAt, hoursLeft };
  return { state: 'WAITING', dueAt, hoursLeft };
}

/** At-risk: inactive 3+ days, behind pacing, or low recent scores. */
export function atRiskReasons(input: {
  lastActiveAt: Date | null;
  completionPercent: number;
  expectedPercent: number;
  recentAveragePercent: number | null;
  now?: Date;
}): string[] {
  const now = input.now || new Date();
  const reasons: string[] = [];
  if (!input.lastActiveAt || now.getTime() - input.lastActiveAt.getTime() >= 3 * 86400_000) {
    reasons.push('No learning activity for 3+ days — coach outreach today.');
  }
  if (input.expectedPercent - input.completionPercent >= 25) {
    reasons.push('Behind the cohort pace — agree a catch-up plan.');
  }
  if (input.recentAveragePercent !== null && input.recentAveragePercent < 50) {
    reasons.push('Recent practice scores are low — book a coaching teardown.');
  }
  return reasons;
}

/* ---------------- Outcomes funnel ---------------- */

export interface FunnelStudent {
  enrolled: boolean;
  week1Started: boolean;
  completionPercent: number;
  certified: boolean;
  placed: boolean;
}

export function outcomesFunnel(students: FunnelStudent[], applied = 0, admitted = 0) {
  const enrolled = students.filter((s) => s.enrolled).length;
  const week1 = students.filter((s) => s.week1Started).length;
  const at = (p: number) => students.filter((s) => s.completionPercent >= p).length;
  const finished = at(100);
  const certified = students.filter((s) => s.certified).length;
  const placed = students.filter((s) => s.placed).length;
  const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 1000) / 10 : null);
  return {
    applied,
    admitted,
    enrolled,
    week1Starters: week1,
    reached25: at(25),
    reached50: at(50),
    reached75: at(75),
    finished,
    certified,
    placed,
    // Published completion definition: finished ÷ Week-1 starters.
    completionRatePercent: pct(finished, week1),
    completionTargetPercent: COMPLETION_TARGET_PERCENT,
    certificationRatePercent: pct(certified, week1),
    placementRatePercent: pct(placed, certified),
    definition:
      'Completion = students who finished all lessons ÷ students who submitted Week 1 work. Every stage is published with its number — no hidden denominators.',
  };
}

/* ---------------- Sponsored seats ---------------- */

export function sponsoredAvailability(totalSeats: number, allocated: number): {
  available: number;
  state: 'OPEN' | 'WAITLIST' | 'CLOSED';
  message: string;
} {
  const total = Math.max(0, Math.floor(totalSeats || 0));
  const used = Math.max(0, Math.floor(allocated || 0));
  const available = Math.max(0, total - used);
  if (total === 0) {
    return { available: 0, state: 'CLOSED', message: 'Sponsored seats are not open for this cohort yet. Join the waitlist and we will tell you when they open.' };
  }
  if (available > 0) {
    return { available, state: 'OPEN', message: `${available} sponsored seat${available === 1 ? '' : 's'} open for this cohort. Applying is free and private.` };
  }
  return { available: 0, state: 'WAITLIST', message: 'All sponsored seats for this cohort are taken. Join the waitlist — seats sometimes open.' };
}

/* ---------------- Student pacing / countdown ---------------- */

export function cohortPacing(input: {
  startDate: Date;
  endDate?: Date | null;
  completionPercent: number;
  now?: Date;
}): { phase: 'BEFORE_START' | 'RUNNING' | 'ENDED'; headline: string; expectedPercent: number; state: string } {
  const now = input.now || new Date();
  const start = input.startDate.getTime();
  const end = input.endDate ? input.endDate.getTime() : start + 28 * 86400_000;
  if (now.getTime() < start) {
    const days = Math.ceil((start - now.getTime()) / 86400_000);
    return {
      phase: 'BEFORE_START',
      headline: days <= 1 ? 'Your cohort starts tomorrow.' : `Your cohort starts in ${days} days.`,
      expectedPercent: 0,
      state: 'Before you start: finish the readiness steps, meet your pod, and protect your study hours.',
    };
  }
  if (now.getTime() > end) {
    return {
      phase: 'ENDED',
      headline: 'Your cohort teaching period has ended.',
      expectedPercent: 100,
      state: input.completionPercent >= 100
        ? 'You finished — certification and placement are your next steps.'
        : 'You can still finish your lessons. Your coach can agree a catch-up plan with you.',
    };
  }
  const expectedPercent = Math.min(100, Math.max(0, Math.round(((now.getTime() - start) / (end - start)) * 100)));
  const behind = expectedPercent - input.completionPercent;
  return {
    phase: 'RUNNING',
    headline: behind >= 25 ? 'Catch-up time — small steps today.' : 'You are on track with your cohort.',
    expectedPercent,
    state: behind >= 25
      ? `The cohort is about ${expectedPercent}% through and you are at ${input.completionPercent}%. One 15-minute lesson today closes the gap.`
      : `The cohort is about ${expectedPercent}% through and you are at ${input.completionPercent}%. Keep the weekly rhythm: lessons, live workshop, scored practice chat, coach feedback within 24 hours.`,
  };
}

export const WEEKLY_RHYTHM = [
  'Learn: finish this week’s lessons (short phone sessions count).',
  'Live workshop: bring one real question.',
  'Scored practice chat: practise what you were taught.',
  'Coach feedback: within 24 hours, with one clear thing to improve.',
  'Help Room: ask your pod, help a classmate.',
];

/** Weekend live masterclass join label from link (Meet/Zoom, external). */
export function liveJoinLabel(joinUrl?: string | null): string {
  if (!joinUrl) return 'Join link coming soon';
  if (/meet\.google\.com/i.test(joinUrl)) return 'Join on Google Meet';
  if (/zoom\.us|zoom\.com/i.test(joinUrl)) return 'Join on Zoom';
  return 'Join the live class';
}

export const LIVE_CLASS_GUIDANCE =
  'Live class with your teachers — bring your questions. Low on data? Join with audio only and camera off; the replay is posted here after class.';
