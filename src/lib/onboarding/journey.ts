/**
 * The client journey CloseCraft is organised around (Slice E rebuild,
 * 29 Dec 2026): Attract → Capture → Respond → Qualify → Book →
 * Close-support → Retain.
 *
 * This module is the single source of truth for how onboarding and the
 * Today surface describe that journey: which stage the client is in,
 * whose move the next action is, and what the one dominant next action
 * is. It is pure (no I/O, no React) so the copy and the logic can never
 * drift apart between surfaces, and so it can be unit-tested directly.
 *
 * Honesty rules encoded here:
 *  - A stage is only "done" from real state (a connected channel, a
 *    real enquiry, a completed qualification) — never from a default
 *    form value or a hardcoded checklist.
 *  - Every next action names whose move it is: the client ("you"),
 *    CloseCraft (our team), or the system (automatic, nothing to do).
 *  - Close-support means we support the client's own closers (DSS Team
 *    Sprint training, follow-up discipline). CloseCraft does not
 *    supply closers or setters, and no copy here may imply it does.
 */

export type JourneyStageId =
  | 'attract'
  | 'capture'
  | 'respond'
  | 'qualify'
  | 'book'
  | 'close-support'
  | 'retain';

export type MoveOwner = 'you' | 'closecraft' | 'system';

export interface JourneyStage {
  id: JourneyStageId;
  label: string;
  /** One plain sentence: what happens at this stage. */
  summary: string;
  /** Who normally drives this stage once set up. */
  owner: MoveOwner;
}

export const JOURNEY_STAGES: JourneyStage[] = [
  {
    id: 'attract',
    label: 'Attract',
    summary: 'Your ads and offers bring the right people to you.',
    owner: 'you',
  },
  {
    id: 'capture',
    label: 'Capture',
    summary: 'Every enquiry from WhatsApp and Meta Lead Ads lands in one Inbox.',
    owner: 'system',
  },
  {
    id: 'respond',
    label: 'Respond',
    summary: 'A fast, human first reply while the enquiry is still warm.',
    owner: 'you',
  },
  {
    id: 'qualify',
    label: 'Qualify',
    summary: 'You learn who is ready, who needs time, and who is not a fit.',
    owner: 'you',
  },
  {
    id: 'book',
    label: 'Book',
    summary: 'Qualified people get a call or visit in the diary, with reminders.',
    owner: 'you',
  },
  {
    id: 'close-support',
    label: 'Close-support',
    summary:
      'Your own team closes, backed by DSS Team Sprint training and follow-up discipline. CloseCraft does not supply closers or setters.',
    owner: 'you',
  },
  {
    id: 'retain',
    label: 'Retain',
    summary: 'Past customers hear from you again before they drift to a competitor.',
    owner: 'system',
  },
];

export const MOVE_OWNER_LABEL: Record<MoveOwner, string> = {
  you: 'Your move',
  closecraft: "CloseCraft's move",
  system: "System's move — nothing for you to do",
};

/** Human labels for workspace roles. Raw enum values never reach the UI. */
export const ROLE_LABEL: Record<string, string> = {
  OWNER: 'Workspace owner',
  ADMIN: 'Workspace admin',
  MANAGER: 'Manager',
  MEMBER: 'Team member',
  OPERATOR: 'CloseCraft operator',
  SUPER_ADMIN: 'CloseCraft admin',
  EXTERNAL_PROFESSIONAL: 'Partner',
};

export function roleLabel(role: string | null | undefined): string {
  if (!role) return 'Team member';
  return ROLE_LABEL[role] ?? 'Team member';
}

/**
 * Which journey stage each wizard step serves. Step 1 (workspace) and
 * step 2 (intended use) set up Attract/Capture; step 3 qualifies the
 * business itself; step 4 screens fit for managed support; step 5 is
 * the first Respond task (add a real enquiry and follow it up).
 */
export const WIZARD_STEP_STAGE: Record<number, JourneyStageId> = {
  1: 'capture',
  2: 'attract',
  3: 'qualify',
  4: 'close-support',
  5: 'respond',
};

export interface OnboardingState {
  whatsappConnected: boolean;
  metaConnected: boolean;
  leadCount: number;
  /** Current wizard step, 1–5. */
  step: number;
  /** Total wizard steps for this path (3 software-only, 4 with screening, 5 = results). */
  totalSteps: number;
  qualificationComplete: boolean;
}

export interface NextAction {
  owner: MoveOwner;
  title: string;
  detail: string;
  /** Where the dominant button goes, when it is a navigation. */
  href?: string;
  ctaLabel?: string;
}

/**
 * The one dominant next action on /onboarding. Channel connection beats
 * everything: without Capture, no enquiry can arrive and every later
 * stage is theatre. After that, the wizard itself is the action.
 */
export function onboardingNextAction(state: OnboardingState): NextAction {
  if (!state.whatsappConnected) {
    return {
      owner: 'you',
      title: 'Connect your WhatsApp Business number',
      detail:
        'This is the Capture stage: enquiries to your number land in your Inbox automatically. It takes about two minutes in Settings.',
      href: '/settings#whatsapp',
      ctaLabel: 'Connect WhatsApp',
    };
  }
  if (!state.metaConnected) {
    return {
      owner: 'you',
      title: 'Connect Meta Lead Ads',
      detail:
        'Leads from your Facebook and Instagram ads then flow straight into CloseCraft — no spreadsheet exports, no forgotten enquiries.',
      href: '/settings#meta-ads',
      ctaLabel: 'Connect Meta Ads',
    };
  }
  if (state.step >= 5 || state.qualificationComplete) {
    if (state.leadCount === 0) {
      return {
        owner: 'you',
        title: 'Add your first live enquiry',
        detail:
          'Channels are connected. Add one real prospect below and CloseCraft starts the follow-up timer for you.',
        ctaLabel: 'Add first enquiry',
      };
    }
    return {
      owner: 'system',
      title: 'Enquiries are flowing — check Today',
      detail:
        'Capture is live and you have enquiries in the system. Your daily next actions now live on the Today page.',
      href: '/today',
      ctaLabel: 'Go to Today',
    };
  }
  return {
    owner: 'you',
    title: 'Finish these setup questions',
    detail:
      'A few honest answers about your enquiry volume and follow-up today, so guidance matches your business. You can skip and come back.',
    ctaLabel: 'Continue setup',
  };
}

/** Honest onboarding progress: only real state counts. 0–100. */
export function onboardingProgress(state: OnboardingState): number {
  const parts = [
    state.whatsappConnected,
    state.metaConnected,
    state.qualificationComplete,
    state.leadCount > 0,
  ];
  const done = parts.filter(Boolean).length;
  return Math.round((done / parts.length) * 100);
}

export interface TodayState {
  overdueCount: number;
  dueTodayCount: number;
  missingActionCount: number;
  unassignedCount: number;
  blockersCount: number;
  unrespondedCount: number;
  userRole: string;
}

export type TodayTab = 'today' | 'overdue' | 'missing' | 'unassigned' | 'blockers';

export interface TodayNextAction extends NextAction {
  tab?: TodayTab;
}

/**
 * The one dominant next action on /today, in revenue-risk order:
 * unanswered enquiries cool fastest, then overdue, then due today,
 * then work with no owner or no next step, then client blockers.
 * When nothing is pending the action is still productive — never a
 * dead end.
 */
export function todayNextAction(state: TodayState): TodayNextAction {
  const isManager =
    state.userRole === 'OWNER' || state.userRole === 'ADMIN' || state.userRole === 'MANAGER';

  if (state.unrespondedCount > 0) {
    return {
      owner: 'you',
      title: `Reply to ${state.unrespondedCount} waiting ${state.unrespondedCount === 1 ? 'enquiry' : 'enquiries'}`,
      detail:
        'Respond stage: a first reply within minutes keeps an enquiry warm. These have had no response yet.',
      tab: 'unassigned',
      ctaLabel: 'See waiting enquiries',
    };
  }
  if (state.overdueCount > 0) {
    return {
      owner: 'you',
      title: `Clear ${state.overdueCount} overdue ${state.overdueCount === 1 ? 'follow-up' : 'follow-ups'}`,
      detail: 'These promised actions are past due. Each one is a person still waiting to hear from you.',
      tab: 'overdue',
      ctaLabel: 'Open overdue follow-ups',
    };
  }
  if (state.dueTodayCount > 0) {
    return {
      owner: 'you',
      title: `Do today's ${state.dueTodayCount} ${state.dueTodayCount === 1 ? 'follow-up' : 'follow-ups'}`,
      detail: 'Qualify and Book stage: work the list top to bottom, then set the next action before you close each one.',
      tab: 'today',
      ctaLabel: "Open today's follow-ups",
    };
  }
  if (state.missingActionCount > 0) {
    return {
      owner: 'you',
      title: `Give ${state.missingActionCount} ${state.missingActionCount === 1 ? 'opportunity' : 'opportunities'} a next action`,
      detail: 'An opportunity with no next step is how enquiries get forgotten. One dated action each fixes it.',
      tab: 'missing',
      ctaLabel: 'Fix missing next actions',
    };
  }
  if (state.unassignedCount > 0 && isManager) {
    return {
      owner: 'you',
      title: `Assign an owner to ${state.unassignedCount} ${state.unassignedCount === 1 ? 'enquiry' : 'enquiries'}`,
      detail: 'Unowned enquiries wait longest. As a manager, this assignment is your move.',
      tab: 'unassigned',
      ctaLabel: 'Assign owners',
    };
  }
  if (state.blockersCount > 0) {
    return {
      owner: 'closecraft',
      title: `${state.blockersCount} ${state.blockersCount === 1 ? 'item is' : 'items are'} waiting on the client`,
      detail:
        "The ball is in the client's court. Check deadlines and nudge anything close to expiring — nothing else is blocked on you.",
      tab: 'blockers',
      ctaLabel: 'Review waiting items',
    };
  }
  return {
    owner: 'system',
    title: 'All caught up — nothing is waiting on you',
    detail:
      'No overdue, due, unowned or unanswered work. Productive next step: add a new enquiry, or recover older enquiries that never got a follow-up.',
    href: '/recovery',
    ctaLabel: 'Recover older enquiries',
  };
}
