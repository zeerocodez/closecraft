/**
 * Guided next step for one Inbox conversation (30 Dec 2026 UX refactor).
 *
 * Emmanuel's trial run: a client landing in the Inbox must never wonder
 * "what do I do next?" The answer is always one of four plain steps —
 * Reply → Qualify → Book — preceded by Claim when nobody owns the
 * conversation, and followed by a calm "booked / waiting / closed"
 * state that still names a productive next action. Never a dead end.
 *
 * Pure (no I/O, no React) so the Inbox UI, tests and any future surface
 * share one definition. Every state is derived from real record state:
 * assignment, message direction, lead status, qualification data and
 * appointments. Nothing is guessed from defaults.
 */

export type GuidedStepId =
  | 'claim'
  | 'reply'
  | 'qualify'
  | 'book'
  | 'booked'
  | 'waiting'
  | 'teammate'
  | 'viewer'
  | 'closed';

export interface GuidedMessage {
  senderType?: string | null;
  createdAt?: string | Date | null;
}

export interface GuidedAppointment {
  status?: string | null;
  scheduledAt?: string | Date | null;
}

export interface GuidedLead {
  status?: string | null;
  assignedUserId?: string | null;
  optedOutOfMarketing?: boolean | null;
  qualificationData?: {
    budget?: string | null;
    need?: string | null;
    timeline?: string | null;
    authority?: string | null;
  } | null;
  appointments?: GuidedAppointment[] | null;
  conversations?: Array<{ messages?: GuidedMessage[] | null }> | null;
}

export interface GuidedContext {
  currentUserId?: string | null;
  /** Workspace role of the signed-in user. */
  role?: string | null;
  /** Name of the teammate who owns the conversation, when not the viewer. */
  assignedName?: string | null;
  now?: Date;
}

export interface RailStep {
  id: 'reply' | 'qualify' | 'book';
  label: string;
  state: 'done' | 'current' | 'upcoming';
}

export interface GuidedNextStep {
  id: GuidedStepId;
  /** Short plain title, e.g. "Reply now". */
  title: string;
  /** One sentence: what to do and why, in the client's words. */
  detail: string;
  /** Label for the one dominant button, when there is an action. */
  ctaLabel?: string;
  /** Whose move it is, stated plainly. */
  whoseMove: string;
  rail: RailStep[];
}

const QUALIFIED_STATUSES = new Set(['QUALIFIED', 'OPPORTUNITY', 'PROPOSAL_SENT']);
const CLOSED_STATUSES = new Set(['WON', 'LOST', 'DISQUALIFIED', 'CLOSED']);
const TAKEOVER_ROLES = new Set(['OWNER', 'ADMIN', 'MANAGER', 'SALES_MANAGER']);

function allMessages(lead: GuidedLead): GuidedMessage[] {
  const messages: GuidedMessage[] = [];
  for (const conv of lead.conversations || []) {
    for (const msg of conv.messages || []) messages.push(msg);
  }
  return messages.sort((a, b) => {
    const at = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const bt = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return at - bt;
  });
}

function isOutbound(msg: GuidedMessage): boolean {
  return msg.senderType === 'HUMAN' || msg.senderType === 'AI';
}

export function isQualified(lead: GuidedLead): boolean {
  if (QUALIFIED_STATUSES.has(String(lead.status || '').toUpperCase())) return true;
  const q = lead.qualificationData;
  if (!q) return false;
  // Two of the four classic answers recorded = qualified enough to book.
  const answered = [q.budget, q.need, q.timeline, q.authority].filter(
    (v) => typeof v === 'string' && v.trim().length > 0
  ).length;
  return answered >= 2;
}

export function nextAppointment(lead: GuidedLead, now: Date): GuidedAppointment | null {
  const upcoming = (lead.appointments || [])
    .filter((a) => {
      const status = String(a.status || '').toUpperCase();
      if (status === 'CANCELLED' || status === 'NO_SHOW' || status === 'COMPLETED') return false;
      if (!a.scheduledAt) return true;
      return new Date(a.scheduledAt).getTime() >= now.getTime() - 60 * 60 * 1000;
    })
    .sort((a, b) => {
      const at = a.scheduledAt ? new Date(a.scheduledAt).getTime() : 0;
      const bt = b.scheduledAt ? new Date(b.scheduledAt).getTime() : 0;
      return at - bt;
    });
  return upcoming[0] || null;
}

function rail(current: RailStep['id'] | 'done'): RailStep[] {
  const order: Array<{ id: RailStep['id']; label: string }> = [
    { id: 'reply', label: 'Reply' },
    { id: 'qualify', label: 'Qualify' },
    { id: 'book', label: 'Book' },
  ];
  const currentIndex = current === 'done' ? order.length : order.findIndex((s) => s.id === current);
  return order.map((step, i) => ({
    ...step,
    state: i < currentIndex ? 'done' : i === currentIndex ? 'current' : 'upcoming',
  }));
}

export function guidedNextStep(lead: GuidedLead, ctx: GuidedContext = {}): GuidedNextStep {
  const now = ctx.now || new Date();
  const status = String(lead.status || '').toUpperCase();
  const role = String(ctx.role || '').toUpperCase();
  const messages = allMessages(lead);
  const prospectMessages = messages.filter((m) => m.senderType === 'PROSPECT');
  const outboundMessages = messages.filter(isOutbound);
  const last = messages[messages.length - 1];
  const qualified = isQualified(lead);
  const appointment = nextAppointment(lead, now);
  const replied = outboundMessages.length > 0;

  const railFor = (): RailStep[] => {
    if (appointment || CLOSED_STATUSES.has(status)) return rail('done');
    if (qualified) return rail('book');
    if (replied && prospectMessages.length >= 2) return rail('qualify');
    if (replied) return rail('qualify');
    return rail('reply');
  };

  if (lead.optedOutOfMarketing) {
    return {
      id: 'closed',
      title: 'They asked us to stop',
      detail: 'This person opted out, so no more follow-ups go to them. Nothing for you to do here.',
      whoseMove: "Nobody's move — closed",
      rail: rail('done'),
    };
  }

  if (CLOSED_STATUSES.has(status)) {
    return {
      id: 'closed',
      title: status === 'WON' ? 'Won — well done' : 'Closed',
      detail:
        status === 'WON'
          ? 'This enquiry became a customer. Keep the relationship warm from Close & Retain.'
          : 'This enquiry is closed. If they come back, a new conversation will reopen the steps.',
      whoseMove: "Nobody's move — closed",
      rail: rail('done'),
    };
  }

  if (role === 'VIEWER' || role === 'READ_ONLY_REVIEWER') {
    return {
      id: 'viewer',
      title: 'Viewer — read-only',
      detail: 'You can follow this conversation but cannot send. The assigned teammate replies, qualifies and books.',
      whoseMove: "Your teammate's move",
      rail: railFor(),
    };
  }

  if (!lead.assignedUserId) {
    return {
      id: 'claim',
      title: 'Step 1 of 3 — Claim this conversation',
      detail:
        'Nobody owns this enquiry yet. Claim it so no teammate replies at the same time, then send the first reply below.',
      ctaLabel: 'Claim conversation',
      whoseMove: 'Your move',
      rail: rail('reply'),
    };
  }

  if (ctx.currentUserId && lead.assignedUserId !== ctx.currentUserId) {
    const canTakeover = TAKEOVER_ROLES.has(role);
    return {
      id: 'teammate',
      title: `Assigned to ${ctx.assignedName || 'a teammate'}`,
      detail: canTakeover
        ? 'It is their move to reply, qualify and book. Take over only if they are unavailable.'
        : 'It is their move to reply, qualify and book. Add an internal note below if you can help.',
      ctaLabel: canTakeover ? 'Take over' : undefined,
      whoseMove: "Your teammate's move",
      rail: railFor(),
    };
  }

  if (appointment) {
    const when = appointment.scheduledAt
      ? new Date(appointment.scheduledAt).toLocaleString('en-NG', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          hour: 'numeric',
          minute: '2-digit',
        })
      : 'soon';
    return {
      id: 'booked',
      title: `Booked — call on ${when}`,
      detail: 'Reminders go out automatically. Before the call, skim the conversation so you open with what they asked for.',
      ctaLabel: 'View appointment',
      whoseMove: 'Your move — prepare for the call',
      rail: rail('done'),
    };
  }

  if (qualified) {
    return {
      id: 'book',
      title: 'Step 3 of 3 — Book the call',
      detail: 'They look like a fit. Offer a time now while interest is warm — pick a slot and reminders handle the rest.',
      ctaLabel: 'Book call',
      whoseMove: 'Your move',
      rail: rail('book'),
    };
  }

  if (!replied || last?.senderType === 'PROSPECT') {
    return {
      id: 'reply',
      title: replied ? 'They replied — answer now' : 'Step 1 of 3 — Reply now',
      detail:
        'A fast first reply keeps an enquiry warm. Tap Draft with AI, edit it in your own words, then send. You always send — nothing goes out automatically.',
      ctaLabel: 'Draft my reply with AI',
      whoseMove: 'Your move',
      rail: rail('reply'),
    };
  }

  if (prospectMessages.length >= 2) {
    return {
      id: 'qualify',
      title: 'Step 2 of 3 — Qualify them',
      detail:
        'Learn three things before booking: what they need, their budget range, and when they want to start. Ask one friendly question at a time.',
      ctaLabel: 'Insert a qualifying question',
      whoseMove: 'Your move',
      rail: rail('qualify'),
    };
  }

  return {
    id: 'waiting',
    title: 'Waiting for their reply',
    detail:
      'Your reply is with them. If they stay silent, send one gentle follow-up tomorrow — then qualify and book when they answer.',
    ctaLabel: 'Insert a gentle follow-up',
    whoseMove: 'Their move — follow up if silent',
    rail: rail('qualify'),
  };
}

/** Plain status label for the header — raw enum values never reach the UI. */
export const LEAD_STATUS_LABEL: Record<string, string> = {
  NEW: 'New enquiry',
  CONTACTED: 'Contacted',
  ENGAGED: 'In conversation',
  QUALIFYING: 'Qualifying',
  QUALIFIED: 'Qualified',
  OPPORTUNITY: 'Qualified',
  PROPOSAL_SENT: 'Proposal sent',
  WON: 'Won',
  LOST: 'Lost',
  DISQUALIFIED: 'Not a fit',
};

export function leadStatusLabel(status: string | null | undefined): string {
  if (!status) return 'New enquiry';
  return LEAD_STATUS_LABEL[String(status).toUpperCase()] || 'In conversation';
}
