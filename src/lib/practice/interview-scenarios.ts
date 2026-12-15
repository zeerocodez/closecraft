import type { SeedScenario } from './seed-data';

/**
 * AI interview-prep drills (Emmanuel, 15 Dec 2026: extend the AI
 * engine to interview prep, trade-secret safeguards).
 *
 * Same engine, same safeguards as buyer roleplay: the interviewer's
 * hidden concerns live ONLY in serverBuyerFacts, which
 * projectStudentScenario strips before anything reaches the student.
 * Students see the brief, the role facts they may truthfully use,
 * and plain feedback — never prompts, hidden concerns or scoring
 * internals. Teach-first: Workshop 12, after proof-pack lessons.
 *
 * Rubric mapping (existing 8 criteria, plain meanings):
 * offer_accuracy = truthful proof, no invented experience;
 * discovery = asking about the role/team; listening = checked
 * summaries; value_explanation = proof stories; objection_diagnosis
 * = handling experience/pay concerns; decision_commercial = clear
 * next step; records_handoff = follow-up note.
 */

const PROOF_FACTS = {
  name: 'Your DSS proof pack',
  price: 'Certified at 12 of 16 or above when passed',
  currency: 'NGN',
  scope: [
    'Scored practice calls against a published 8-skill rubric',
    'Portfolio projects: buyer research, outreach sequence, discovery call, proposal',
    'Mentor-reviewed project feedback',
  ],
  exclusions: [
    'Invented client results or revenue you did not personally produce',
    'Guaranteed outcomes for the employer',
  ],
  deliveryPrerequisites: ['Working phone/laptop and reliable internet for remote work'],
  explicitlyUnknownTerms: ['Employer internal targets until they share them'],
};

function interviewScenario(partial: Partial<SeedScenario> & Pick<SeedScenario, 'slug' | 'title' | 'studentBrief' | 'learningObjective' | 'initialMessage' | 'serverBuyerFacts' | 'buyerPersona'>): SeedScenario {
  return {
    difficulty: 'ADVANCED',
    scenarioFamily: 'INTERVIEW_PREP',
    targetRole: 'SETTER',
    channel: 'VIDEO_MEETING',
    estimatedMinutes: 10,
    maxTurns: 8,
    workshopNumber: 12,
    workshopTitle: 'Proof pack, interview preparation and final demonstration',
    suggestedTrainer: 'Pod mentor',
    approvedOfferFacts: PROOF_FACTS,
    applicableRubricKeys: [
      'offer_accuracy',
      'discovery',
      'listening_checked_summaries',
      'value_explanation',
      'objection_diagnosis',
      'decision_commercial',
      'records_handoff',
    ],
    requiredSubmissions: ['Follow-up thank-you note with one proof point'],
    ...partial,
  } as SeedScenario;
}

export const DSS_INTERVIEW_SCENARIOS: SeedScenario[] = [
  interviewScenario({
    slug: 'interview-experience-trap-setter',
    title: 'Interview: “You have no experience” (Setter)',
    studentBrief:
      'A hiring manager for a remote setter role likes your proof pack but worries you have never worked a real pipeline. Answer with truthful proof from your projects — never invent client results — and ask what success in the first 30 days looks like.',
    learningObjective: 'Turn the experience objection into scored proof and a clear next step.',
    initialMessage:
      'Thanks for coming. I will be direct: your training looks solid, but you have never done this job for a real company. Why should we risk our pipeline on you?',
    serverBuyerFacts: {
      realPain: 'Last setter hire quit in week two and left the pipeline messy.',
      actualBudget: 'Role is approved; pay band is fixed.',
      decisionProcess: 'Hiring manager decides after a paid trial task.',
      hiddenBlockers: ['Fears the candidate will exaggerate results like the last hire did.'],
      revealedUponQuestions: [
        { questionTopic: 'first 30 days or success', revealedFact: 'Success is simple: clean records, consistent follow-up, and booked calls the closers accept. Volume without quality failed last time.' },
        { questionTopic: 'trial task or next step', revealedFact: 'We usually give a small paid trial task before deciding.' },
      ],
    },
    buyerPersona: {
      name: 'Hiring Manager',
      title: 'Head of Sales',
      company: 'Remote services company',
      temperament: 'SKEPTICAL',
      communicationStyle: 'Direct, fair, tests honesty.',
      boundaryConditions: ['Will end the interview if the candidate invents results.'],
    },
  }),
  interviewScenario({
    slug: 'interview-metrics-closer',
    title: 'Interview: “Show me your numbers” (Closer)',
    targetRole: 'CLOSER',
    studentBrief:
      'A closer-role interviewer presses for revenue numbers you do not have yet. Present your rubric scores, scored calls and project evidence honestly, explain how you would report your first month, and ask about their offer and lead flow.',
    learningObjective: 'Report proof and a measurement plan instead of inventing revenue.',
    initialMessage:
      'Closers live on numbers. What revenue have you personally closed, and what was your close rate?',
    serverBuyerFacts: {
      realPain: 'Previous closer reported inflated pipeline numbers.',
      actualBudget: 'Commission structure exists but is not shared until final stage.',
      decisionProcess: 'Founder + sales lead decide together.',
      hiddenBlockers: ['Will reject any invented revenue claim immediately.'],
      revealedUponQuestions: [
        { questionTopic: 'lead flow or offer', revealedFact: 'Leads come from paid ads; closers get qualified booked calls, not cold lists.' },
        { questionTopic: 'reporting or CRM', revealedFact: 'We review pipeline records every Friday; clean notes matter as much as closes.' },
      ],
    },
    buyerPersona: {
      name: 'Sales Lead',
      title: 'Sales Lead',
      company: 'High-ticket coaching company',
      temperament: 'ANALYTICAL',
      communicationStyle: 'Numbers-first, calm, probing.',
      boundaryConditions: ['No invented metrics accepted.'],
    },
  }),
  interviewScenario({
    slug: 'interview-remote-discipline',
    title: 'Interview: Remote discipline & reliability',
    studentBrief:
      'The interviewer worries about power, internet and follow-through working from Nigeria. Give your real setup and backup plan, your daily rhythm, and how you keep records clean when something goes wrong.',
    learningObjective: 'Prove remote reliability with a concrete setup, backup and reporting rhythm.',
    initialMessage:
      'This role is fully remote with daily follow-ups. Be honest with me — what happens on a day your power or internet fails?',
    serverBuyerFacts: {
      realPain: 'A remote hire disappeared for three days without updates.',
      actualBudget: 'Small monthly data stipend exists.',
      decisionProcess: 'Operations manager screens reliability before sales interview.',
      hiddenBlockers: ['Silence during problems is the deal-breaker, not the problem itself.'],
      revealedUponQuestions: [
        { questionTopic: 'communication or updates', revealedFact: 'A short daily update in our channel is mandatory; early warning beats perfect excuses.' },
        { questionTopic: 'tools or CRM', revealedFact: 'We use a CRM and WhatsApp; records must be updated same day.' },
      ],
    },
    buyerPersona: {
      name: 'Operations Manager',
      title: 'Operations Manager',
      company: 'Remote agency',
      temperament: 'BUSY_RUSHED',
      communicationStyle: 'Practical, time-poor, wants specifics.',
      boundaryConditions: ['Vague promises without a backup plan fail.'],
    },
  }),
  interviewScenario({
    slug: 'interview-pay-negotiation',
    title: 'Interview: Pay & commission conversation',
    targetRole: 'CLOSER',
    studentBrief:
      'You reached the pay conversation. Ask how base, commission, payout timing and targets work before naming a number. Stay calm, use your proof, and never accept vague “we will sort it later” terms without a written next step.',
    learningObjective: 'Negotiate pay with questions first and written clarity as the next step.',
    initialMessage:
      'We like you. On pay, we were thinking mostly commission — the good closers here do very well. What were you hoping to earn?',
    serverBuyerFacts: {
      realPain: 'Two closers left over unclear commission payouts.',
      actualBudget: 'A modest base plus commission is actually approved.',
      decisionProcess: 'Founder approves final written offer.',
      hiddenBlockers: ['Vague pay answers are a test; strong candidates ask for structure.'],
      revealedUponQuestions: [
        { questionTopic: 'base or commission structure', revealedFact: 'There is a modest base, commission on cash collected, paid monthly in writing.' },
        { questionTopic: 'targets or ramp', revealedFact: 'First month is ramp: activity and record quality targets before revenue targets.' },
      ],
    },
    buyerPersona: {
      name: 'Founder',
      title: 'Founder',
      company: 'Growing sales team',
      temperament: 'RECEPTIVE',
      communicationStyle: 'Warm but vague on money until pressed politely.',
      boundaryConditions: ['Will not put invented figures in writing.'],
    },
  }),
  interviewScenario({
    slug: 'interview-trial-task',
    title: 'Interview: The trial task',
    studentBrief:
      'The interviewer offers an unpaid “trial” writing outreach for their real pipeline. Respond professionally: clarify scope, time and pay, propose a small paid or simulated alternative, and protect yourself without sounding difficult.',
    learningObjective: 'Handle trial tasks professionally and spot unpaid-work red flags.',
    initialMessage:
      'Before we decide, we would like you to write outreach for 50 of our real prospects this week — unpaid, just so we can see your style. Can you start today?',
    serverBuyerFacts: {
      realPain: 'Team is behind on outreach and tempted to use candidates as free labour.',
      actualBudget: 'A small paid trial budget exists if the candidate asks well.',
      decisionProcess: 'Hiring manager can approve a paid mini-trial.',
      hiddenBlockers: ['Accepting unlimited unpaid real work signals poor boundaries.'],
      revealedUponQuestions: [
        { questionTopic: 'scope or time', revealedFact: 'A 5-prospect sample would honestly be enough to judge style.' },
        { questionTopic: 'paid trial', revealedFact: 'We can pay a small fixed fee for a proper trial task.' },
      ],
    },
    buyerPersona: {
      name: 'Hiring Manager',
      title: 'Hiring Manager',
      company: 'Lead generation agency',
      temperament: 'BUDGET_GUARDED',
      communicationStyle: 'Friendly, testing boundaries.',
      boundaryConditions: ['Respects a calm, clear boundary with an alternative.'],
    },
  }),
  interviewScenario({
    slug: 'interview-final-round-questions',
    title: 'Interview: Final round — your questions',
    targetRole: 'CLOSER',
    difficulty: 'CAPSTONE',
    studentBrief:
      'Final round. The interviewer is nearly convinced and asks what questions you have. Ask about the offer, lead quality, team, targets, support and decision timeline — then summarise fit and agree the exact next step.',
    learningObjective: 'Close the interview like a professional: smart questions, checked summary, dated next step.',
    initialMessage:
      'You have answered our questions well. Before we finish — what would you like to ask us?',
    serverBuyerFacts: {
      realPain: 'Last finalist asked nothing and accepted blindly, then quit.',
      actualBudget: 'Offer approved pending final sign-off.',
      decisionProcess: 'Decision within three working days; written offer follows.',
      hiddenBlockers: ['No questions reads as desperation or poor judgement.'],
      revealedUponQuestions: [
        { questionTopic: 'team or support', revealedFact: 'You would join two setters and one closer, with weekly call reviews.' },
        { questionTopic: 'decision timeline', revealedFact: 'We decide within three working days and send a written offer.' },
      ],
    },
    buyerPersona: {
      name: 'Head of Sales',
      title: 'Head of Sales',
      company: 'Remote sales organisation',
      temperament: 'RECEPTIVE',
      communicationStyle: 'Encouraging, watching judgement.',
      boundaryConditions: ['Expects candidate questions; silence fails.'],
    },
  }),
];
