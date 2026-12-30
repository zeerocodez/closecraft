/**
 * Premium-client guidance layer (Slice E add-on, 29 Dec 2026).
 *
 * Assume nothing: a new client may not know what an "enquiry", a
 * "pipeline" or an "SLA" is, and should never have to guess. This
 * module holds the plain-language definitions, the step-by-step
 * walkthrough, the setup checklist, success milestones and the DSS
 * learning path in one place, so every surface explains things the
 * same way.
 *
 * Honesty rules (same as journey.ts):
 *  - Checklist/milestone states come only from real workspace data.
 *  - Definitions describe what CloseCraft actually does today.
 *  - DSS trains the client's own team; CloseCraft does not supply
 *    closers or setters. DFY Sprint ad spend is paid by the client
 *    to Meta directly, never bundled.
 */
import type { MoveOwner } from './journey';

export interface GlossaryTerm {
  term: string;
  plain: string;
}

export const GLOSSARY: GlossaryTerm[] = [
  {
    term: 'Enquiry (lead)',
    plain:
      'A person who has shown interest — they tapped your ad, filled a form, or messaged your WhatsApp. Every enquiry deserves a reply and a next step.',
  },
  {
    term: 'Capture',
    plain:
      'Getting every enquiry into one place automatically, instead of scattered across WhatsApp chats, ad accounts and notebooks.',
  },
  {
    term: 'First response',
    plain:
      'Your first reply to a new enquiry. Minutes matter: people who wait hours usually buy from whoever answered first.',
  },
  {
    term: 'Qualify',
    plain:
      'Finding out if someone is ready and able to buy, needs more time, or is not a fit — so your team spends energy where it counts.',
  },
  {
    term: 'Next action',
    plain:
      'The one dated thing that happens next for an enquiry — "call Tuesday 10am", "send price list Friday". No next action is how enquiries get forgotten.',
  },
  {
    term: 'Pipeline',
    plain:
      'Your enquiries arranged by stage, from first contact to won or lost, so you can see where money is stuck.',
  },
  {
    term: 'Follow-up',
    plain:
      'Contacting someone again at the promised time. Most sales need several follow-ups; CloseCraft makes sure none is missed.',
  },
  {
    term: 'Blocker (waiting on client)',
    plain:
      'Work paused because you need something from the client — a document, a decision, an approval. Logging it keeps the deadline visible.',
  },
  {
    term: 'Meta Lead Ads',
    plain:
      'Facebook and Instagram ads with a built-in form. Connecting them sends each form submission straight into CloseCraft.',
  },
  {
    term: 'WhatsApp Business number',
    plain:
      'Your own business number, connected so enquiries land in your Inbox. CloseCraft never messages from a shared number — it is always yours.',
  },
  {
    term: 'DFY Qualified Pipeline Sprint',
    plain:
      'Done-for-you ads management: CloseCraft builds and runs the campaign, you pay Meta directly for ad spend (never bundled into our fee), and qualified enquiries flow into your workspace.',
  },
  {
    term: 'DSS Team Sprint',
    plain:
      'Digital Sales School training for your own in-house team, so they learn to respond, qualify, book and close properly. CloseCraft trains your team — we do not supply closers or setters.',
  },
];

export interface GuideState {
  whatsappConnected: boolean;
  metaConnected: boolean;
  leadCount: number;
  qualificationComplete: boolean;
  qualificationSkipped: boolean;
  replyCount: number;
  appointmentCount: number;
}

export interface ChecklistItem {
  id: string;
  title: string;
  why: string;
  done: boolean;
  owner: MoveOwner;
  href: string;
  ctaLabel: string;
}

/** Setup checklist — every tick is real workspace state. */
export function setupChecklist(state: GuideState): ChecklistItem[] {
  return [
    {
      id: 'whatsapp',
      title: 'Connect your WhatsApp Business number',
      why: 'Enquiries to your number land in your Inbox automatically (Capture).',
      done: state.whatsappConnected,
      owner: 'you',
      href: '/settings#whatsapp',
      ctaLabel: state.whatsappConnected ? 'Manage' : 'Connect',
    },
    {
      id: 'meta',
      title: 'Connect Meta Lead Ads',
      why: 'Facebook and Instagram ad leads flow in without spreadsheet exports.',
      done: state.metaConnected,
      owner: 'you',
      href: '/settings#meta-ads',
      ctaLabel: state.metaConnected ? 'Manage' : 'Connect',
    },
    {
      id: 'questions',
      title: 'Answer the setup questions',
      why: 'So guidance matches your enquiry volume and how follow-up works today.',
      done: state.qualificationComplete || state.qualificationSkipped,
      owner: 'you',
      href: '/onboarding',
      ctaLabel: state.qualificationComplete ? 'Done' : 'Answer',
    },
    {
      id: 'first-enquiry',
      title: 'See your first enquiry captured',
      why: 'Proof the Capture stage works end to end.',
      done: state.leadCount > 0,
      owner: 'system',
      href: '/leads',
      ctaLabel: 'View enquiries',
    },
    {
      id: 'first-reply',
      title: 'Send your first reply',
      why: 'A fast human first response is where deals are won or lost (Respond).',
      done: state.replyCount > 0,
      owner: 'you',
      href: '/inbox',
      ctaLabel: 'Open Inbox',
    },
    {
      id: 'first-booking',
      title: 'Book your first call',
      why: 'A qualified person in the diary, with reminders (Book).',
      done: state.appointmentCount > 0,
      owner: 'you',
      href: '/today',
      ctaLabel: 'Open Today',
    },
  ];
}

export interface Milestone {
  id: string;
  title: string;
  achieved: boolean;
  /** Plain encouragement / what it unlocks. */
  note: string;
}

export function successMilestones(state: GuideState): Milestone[] {
  return [
    {
      id: 'channels-live',
      title: 'Channels live',
      achieved: state.whatsappConnected && state.metaConnected,
      note: 'Both doors are open: WhatsApp and ad enquiries arrive in one Inbox.',
    },
    {
      id: 'first-enquiry',
      title: 'First enquiry captured',
      achieved: state.leadCount > 0,
      note: 'Capture is proven. From here, speed of reply is the game.',
    },
    {
      id: 'first-reply',
      title: 'First reply sent',
      achieved: state.replyCount > 0,
      note: 'Respond is working. Keep first replies inside minutes.',
    },
    {
      id: 'first-booking',
      title: 'First call booked',
      achieved: state.appointmentCount > 0,
      note: 'Book is working. Your team now closes with follow-up discipline behind them.',
    },
  ];
}

export interface TourStep {
  title: string;
  body: string;
  /** How to get the most from this stage. */
  maximise: string;
  href: string;
  linkLabel: string;
}

/** Step-by-step walkthrough: assume nothing, one idea per step. */
export const TOUR_STEPS: TourStep[] = [
  {
    title: 'Welcome — here is the whole journey',
    body: 'CloseCraft organises your sales into seven stages: Attract, Capture, Respond, Qualify, Book, Close-support and Retain. You do not need to master them today; the workspace always shows your one next action and whose move it is.',
    maximise: 'Start each day on Today. It answers "what needs me now?" in one card.',
    href: '/today',
    linkLabel: 'See Today',
  },
  {
    title: 'Attract — bring the right people in',
    body: 'Your ads and offers create interest. Run them yourself, or let CloseCraft run them done-for-you with the DFY Qualified Pipeline Sprint — you pay Meta directly for ad spend, never bundled into our fee.',
    maximise: 'One clear offer beats five vague ones. Ads work best when the landing promise matches the ad.',
    href: '/services',
    linkLabel: 'Browse Growth Services',
  },
  {
    title: 'Capture — nothing gets lost',
    body: 'Connect your WhatsApp Business number and Meta Lead Ads once, in Settings. After that, every enquiry lands in your Inbox automatically — no exports, no forgotten chats.',
    maximise: 'Connect both channels before your next campaign, then send yourself a test enquiry to watch it arrive.',
    href: '/settings#whatsapp',
    linkLabel: 'Connect channels',
  },
  {
    title: 'Respond — minutes matter',
    body: 'The Inbox shows every conversation in one place. AI can draft a reply, but a human always edits and sends — nothing goes out automatically in your name.',
    maximise: 'Reply to new enquiries within minutes while they are warm. Short and human beats long and perfect.',
    href: '/inbox',
    linkLabel: 'Open Inbox',
  },
  {
    title: 'Qualify — spend energy where it counts',
    body: 'Enquiries lists everyone who has shown interest. Give each one an owner and a dated next action, and use follow-up questions to learn who is ready, who needs time, and who is not a fit.',
    maximise: 'Never close an enquiry without setting the next action and its date first.',
    href: '/leads',
    linkLabel: 'View Enquiries',
  },
  {
    title: 'Book — get it in the diary',
    body: 'Qualified people get a call or visit booked, with reminders. Today keeps due and overdue follow-ups in front of you so bookings do not slip.',
    maximise: 'Offer two specific times instead of asking "when are you free?" — it doubles bookings.',
    href: '/today',
    linkLabel: 'Open Today',
  },
  {
    title: 'Close-support — your team, trained',
    body: 'Your own team closes the deal. CloseCraft supports them with follow-up discipline in the software and DSS Team Sprint training from the Digital Sales School. We train your team; we do not supply closers or setters.',
    maximise: 'Review the Pipeline weekly with your team: where is money stuck, and what is the next action on each deal?',
    href: '/pipeline',
    linkLabel: 'See Pipeline',
  },
  {
    title: 'Retain — win back the forgotten',
    body: 'Older enquiries and past customers are the cheapest revenue you own. Lead Recovery helps you re-contact people who never got a proper follow-up.',
    maximise: 'Run a recovery pass monthly. A honest "sorry we missed you" message revives surprising numbers.',
    href: '/recovery',
    linkLabel: 'Recover enquiries',
  },
  {
    title: 'Help is one tap away',
    body: 'Plain-language definitions live on this page, support answers on WhatsApp, and your setup checklist always shows what is done and what is next. You are never expected to guess.',
    maximise: 'Stuck on a word? Check the definitions below before you message support — it is usually faster.',
    href: '/onboarding#definitions',
    linkLabel: 'Read definitions',
  },
];

export interface DssPathStep {
  title: string;
  plain: string;
}

/** DSS learning path in plain language. DSS itself is untouched. */
export const DSS_LEARNING_PATH: DssPathStep[] = [
  {
    title: 'Start: DSS Starter',
    plain: 'Short foundation lessons on how digital selling works — enquiries, follow-up, WhatsApp selling — so a beginner is never lost.',
  },
  {
    title: 'Build skill: DSS Sprint',
    plain: 'The full 8-week school: discovery calls, handling objections, closing, with practice and assessed evidence of competence, not just videos watched.',
  },
  {
    title: 'Train your team: DSS Team Sprint',
    plain: 'Your in-house team learns together, on your real enquiries, so Respond → Qualify → Book → Close becomes how your business runs every day.',
  },
  {
    title: 'Prove it: certification gates',
    plain: 'Modules unlock only when the previous work passes. Certification is earned with evidence — that is what makes a DSS graduate trustworthy with your customers.',
  },
];

export const HELP_LINKS = [
  {
    label: 'WhatsApp support',
    detail: 'Message the CloseCraft team about your workspace.',
    href: 'https://wa.me/2349026365853?text=Hello%20CloseCraft%2C%20I%20need%20support%20with%20my%20workspace.',
    external: true,
  },
  {
    label: 'Plain-language definitions',
    detail: 'Every term on this page, explained without jargon.',
    href: '/onboarding#definitions',
    external: false,
  },
  {
    label: 'Growth Services catalogue',
    detail: 'DFY Sprint, free Lead Leak Teardown, DSS Team Sprint and more.',
    href: '/services',
    external: false,
  },
  {
    label: 'Digital Sales School',
    detail: 'Your DSS learning home.',
    href: '/dss/dashboard',
    external: false,
  },
  {
    label: 'Contact CloseCraft',
    detail: 'Email and other ways to reach us.',
    href: '/contact',
    external: false,
  },
] as const;
