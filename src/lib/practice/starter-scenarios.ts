import type { SeedScenario } from './seed-data';

/**
 * DSS Starter beginner AI-buyer drills (15 Dec 2026, Starter Lesson 6).
 *
 * Same buyer engine and safeguards as Sprint roleplay: hidden buyer
 * facts live ONLY in serverBuyerFacts, which projectStudentScenario
 * strips before anything reaches the student. Students see the brief,
 * the approved facts they may truthfully use, and plain feedback.
 *
 * Teach-first: these drills use only Starter Lessons 1–5 (the map,
 * clarity over hype, first outreach, qualification basics, follow-up
 * discipline). They carry no workshopNumber — they are not Sprint
 * workshop drills — and access is scoped to Starter enrolment (see
 * src/lib/dss/course-access.ts and teach-first.ts). Starter practice
 * is guided coaching with feedback, never a scored exam: there is no
 * pass mark in Starter.
 */

export const STARTER_SCENARIO_SLUGS = [
  'starter-warm-lead',
  'starter-send-me-details',
  'starter-quiet-lead',
] as const;

export function isStarterScenarioSlug(slug?: string | null): boolean {
  return Boolean(slug && (STARTER_SCENARIO_SLUGS as readonly string[]).includes(slug));
}

const STARTER_OFFER_FACTS = {
  name: 'DSS Career Sprint (the programme you are setting for)',
  price: '₦150,000, payable in full or in two instalments of ₦75,000',
  currency: 'NGN',
  scope: [
    '4 weeks, 12 live online workshops',
    'AI-buyer practice chats with feedback',
    'Pod mentor, portfolio projects and interview prep',
    '30-day money-back guarantee',
  ],
  exclusions: [
    'No guaranteed job or income — anyone promising that is not being straight',
    'Certificate only when the assessed standard is passed (12 of 16)',
    'You are the setter: you qualify and book the call; you do not take payment in chat',
  ],
  deliveryPrerequisites: ['Phone or laptop with internet for live online workshops'],
  explicitlyUnknownTerms: ['Exact cohort start date until admissions confirms it'],
};

function starterScenario(
  partial: Partial<SeedScenario> &
    Pick<
      SeedScenario,
      'slug' | 'title' | 'studentBrief' | 'learningObjective' | 'initialMessage' | 'serverBuyerFacts' | 'buyerPersona'
    >,
): SeedScenario {
  return {
    difficulty: 'FOUNDATIONAL',
    scenarioFamily: 'STARTER_PRACTICE',
    targetRole: 'SETTER',
    channel: 'WHATSAPP',
    estimatedMinutes: 6,
    maxTurns: 6,
    workshopNumber: null,
    workshopTitle: 'DSS Starter · Lesson 6 practice',
    suggestedTrainer: 'Starter practice',
    approvedOfferFacts: STARTER_OFFER_FACTS,
    applicableRubricKeys: ['buyer_fit_qualification', 'listening_checked_summaries', 'decision_commercial'],
    requiredSubmissions: [],
    isCapstone: false,
    ...partial,
  };
}

export const DSS_STARTER_SCENARIOS: SeedScenario[] = [
  starterScenario({
    slug: 'starter-warm-lead',
    title: 'Starter practice: The warm lead',
    studentBrief:
      'Blessing commented on an ad about remote sales work and asked how it works. Start the conversation like Lesson 3 taught: personal opening, relevant problem, one useful observation, easy reply. Qualify lightly (need, timing, decision-maker, budget range) and book a short call with two specific times. Do not pitch payment in chat.',
    learningObjective:
      'Start a warm conversation without sounding like spam, check basic fit politely, and book a confirmed call.',
    initialMessage:
      'Hi, I saw the ad about remote sales. I commented because I am tired of commuting every day. How does this thing actually work?',
    serverBuyerFacts: {
      realPain: 'Spends three hours a day commuting to a job with no growth; wants remote work she can do from home.',
      actualBudget: 'Can manage instalments if the value is clear; ₦150,000 at once is not possible.',
      decisionProcess: 'Her decision alone; she will not book a call with someone who pressures her or pitches price before understanding her.',
      hiddenBlockers: ['Has been scammed once by an online "training" that vanished after payment, so hype makes her withdraw.'],
      revealedUponQuestions: [
        {
          questionTopic: 'current work or commute',
          revealedFact: 'I work in Ikeja and live in Ajah. Three hours on the road daily. That is why remote work caught my eye.',
        },
        {
          questionTopic: 'timing or when to start',
          revealedFact: 'If it is real, I would want to start learning this month. I am not looking for something next year.',
        },
        {
          questionTopic: 'budget or price comfort',
          revealedFact: 'Paying everything at once would be hard. Instalments I could plan for, if I understand what I am paying for.',
        },
      ],
    },
    buyerPersona: {
      name: 'Blessing Okafor',
      title: 'Admin Officer',
      company: 'Lagos logistics firm',
      temperament: 'RECEPTIVE',
      communicationStyle: 'Warm but cautious; asks plain questions; goes quiet if she feels sold to.',
      boundaryConditions: [
        'Withdraws if the setter uses hype, fake urgency, or guarantees a job.',
        'Responds well to clarity: who it is for, what it costs, what happens next.',
      ],
    },
  }),
  starterScenario({
    slug: 'starter-send-me-details',
    title: 'Starter practice: "Send me details"',
    studentBrief:
      'Ibrahim asked for details and wants everything by chat. Give clarity in short pieces — who it is for, what it includes, what it costs, what it does not promise — and keep one clear next step. Do not dump a wall of text, and do not end with a vague "let me know".',
    learningObjective:
      'Answer "send me details" with clear, short facts and one next step, without pressure or a text wall.',
    initialMessage:
      'Please send me full details here. I do not do calls with strangers. Everything by chat.',
    serverBuyerFacts: {
      realPain: 'Wants a second income skill but has been burned by vague online offers; needs facts he can check.',
      actualBudget: '₦150,000 is possible in instalments; he will not pay anything before understanding the offer.',
      decisionProcess: 'Decides alone, slowly, after reading clear facts. A short call becomes acceptable only after trust is built in chat.',
      hiddenBlockers: ['Refuses calls until he believes the seller is straight with him.'],
      revealedUponQuestions: [
        {
          questionTopic: 'what he wants to achieve',
          revealedFact: 'I have a job, but I want a skill that can earn from home in the evenings. Sales keeps coming up.',
        },
        {
          questionTopic: 'past experience with online offers',
          revealedFact: 'Last year I paid for a course that was just copied PDFs. So now I ask plenty questions before money.',
        },
        {
          questionTopic: 'timing',
          revealedFact: 'I am not in a rush, but if it makes sense I can start with the next cohort.',
        },
      ],
    },
    buyerPersona: {
      name: 'Ibrahim Musa',
      title: 'Bank Operations Officer',
      company: 'Abuja branch office',
      temperament: 'SKEPTICAL',
      communicationStyle: 'Direct, fact-hungry, allergic to hype; respects honest limits.',
      boundaryConditions: [
        'Disengages if sent a long wall of text or fake urgency.',
        'Warms up when given short, checkable facts and an honest "what it does not promise".',
      ],
    },
    applicableRubricKeys: ['offer_accuracy', 'listening_checked_summaries', 'decision_commercial'],
  }),
  starterScenario({
    slug: 'starter-quiet-lead',
    title: 'Starter practice: The quiet lead',
    studentBrief:
      'Adaeze asked for details two days ago and went quiet. Practise Lesson 5 follow-up live: a Day 3 value message (useful, not pressure), and if she stays quiet, a respectful Day 7 close-the-file message with one easy reply. No guilt, no fake deadline.',
    learningObjective:
      'Run respectful follow-up that adds value and makes replying easy, and close the file politely if there is no fit.',
    initialMessage:
      'Sorry, I have been busy. I saw your details but I have not decided anything yet.',
    serverBuyerFacts: {
      realPain: 'Interested in remote sales but overwhelmed by family and work; silence is busyness, not rejection.',
      actualBudget: 'Needs instalments; money is tight this month but workable next month.',
      decisionProcess: 'Her decision; she replies to people who respect her time and give her an easy way to answer.',
      hiddenBlockers: ['Feels guilty when chased, and blocks sellers who guilt-trip her.'],
      revealedUponQuestions: [
        {
          questionTopic: 'what is holding her back',
          revealedFact: 'Honestly, time. And I am not sure I can learn sales — I have never sold anything.',
        },
        {
          questionTopic: 'timing or money',
          revealedFact: 'This month is tight. Next month, instalments could work if I am sure it is for beginners like me.',
        },
      ],
    },
    buyerPersona: {
      name: 'Adaeze Nwosu',
      title: 'Customer Care Representative',
      company: 'Enugu service centre',
      temperament: 'BUSY_RUSHED',
      communicationStyle: 'Short replies, long gaps; appreciates brevity and respect.',
      boundaryConditions: [
        'Blocks guilt-tripping or daily chasing.',
        'Replies honestly to a respectful close-the-file message that gives permission to say no.',
      ],
    },
    applicableRubricKeys: ['listening_checked_summaries', 'decision_commercial', 'records_handoff'],
  }),
];
