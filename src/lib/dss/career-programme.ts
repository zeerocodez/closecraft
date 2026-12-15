/**
 * DSS mentors, projects, career support & interview prep
 * (Emmanuel, 15 Dec 2026: "make the DSS programme with mentors,
 * projects, career support and interview prep. Then sell it with a
 * better offer" + more value, higher price, grandfather current
 * scholarship/applicants).
 *
 * Single source of truth for the career layer that now sits inside
 * the existing Sprint/Flagship structure — extension, not a new
 * programme. Honesty rules:
 * - No named mentors until real people are confirmed. The structure
 *   (pod coach, clinics, checkpoints) is the promise; names publish
 *   only when true.
 * - No job/placement guarantee. Career support + talent pool +
 *   Stage 5 matching are support and consideration, stated plainly.
 * - Starter is self-paced with no mentor — said out loud.
 */

export const DSS_CAREER_PILLARS = [
  {
    id: 'mentors',
    title: 'A mentor in your corner',
    plain: 'Pod coach',
    summary:
      'You learn in a small pod of 10–15 students with a named pod coach — a mentor who has done this work, reviews your projects, and knows your name.',
    points: [
      'Weekly 90-minute pod clinic: project reviews, live practice, questions answered',
      'Weekend masterclass hosted by mentors: live demo, cold-sales practice with feedback, open Q&A',
      'Two one-to-one checkpoints with your mentor (midway and near the end)',
      'Project feedback within 24 hours, scored against the published standard',
      'Your mentor is confirmed and introduced before your cohort starts — no mystery names',
    ],
  },
  {
    id: 'projects',
    title: 'Real projects, not just lessons',
    plain: 'Portfolio projects',
    summary:
      'Every week ends with work you keep: researched buyers, outreach sequences, a scored discovery call, a proposal. Together they become your proof pack.',
    points: [
      'Project 1: offer brief + 20 researched prospects who fit the buyer profile',
      'Project 2: outreach and follow-up sequence with qualification records',
      'Project 3: discovery call, decision map and a proposal a buyer can say yes to',
      'Project 4: proof pack — scored call, pipeline sheet and your 60-second pitch',
    ],
  },
  {
    id: 'career',
    title: 'Career support after you finish',
    plain: 'Career support',
    summary:
      'Certification is not the finish line. Sprint graduates get 30 days of group career support; Flagship graduates get 90 days.',
    points: [
      'CV and LinkedIn review built around your proof pack, not empty claims',
      'A simple application system: target list, tracker and follow-up rhythm',
      'Weekly job-search clinic during your support window',
      'Certified graduates join the talent pool for Stage 5 live practice matching',
    ],
  },
  {
    id: 'interviews',
    title: 'Interview prep that uses your proof',
    plain: 'Interview prep',
    summary:
      'Most beginners fail interviews on the experience question. You will walk in with scored work and rehearsed answers built from it.',
    points: [
      'AI interviewer drills in the Practice Studio, then a scored mock with mentor feedback',
      'Your 60-second pitch and proof stories, practised out loud',
      'Pay and commission negotiation — what to ask, what to avoid',
      'Trial-task preparation and how to spot a bad offer',
    ],
  },
] as const;

export const DSS_PROJECTS = [
  {
    week: 'Week 1',
    title: 'Offer & buyer research',
    deliverable: 'Offer brief + 20 researched prospects who match the buyer profile',
  },
  {
    week: 'Week 2',
    title: 'Outreach & qualification',
    deliverable: 'WhatsApp/LinkedIn/email sequence + qualification records and booked-call confirmations',
  },
  {
    week: 'Week 3',
    title: 'Discovery & proposal',
    deliverable: 'Scored discovery call recording, decision map and written proposal',
  },
  {
    week: 'Week 4',
    title: 'Proof pack',
    deliverable: 'Scored final call, pipeline/KPI sheet and 60-second pitch — your employer proof pack',
  },
] as const;

/** What each programme includes from the career layer. */
export const DSS_CAREER_INCLUSION: Record<string, string[]> = {
  'dss-starter': [
    'Self-paced starter lessons (no mentor at this step — stated plainly)',
    'Full ₦20,000 credited toward Sprint or Flagship',
  ],
  'dss-career-sprint': [
    'Pod mentor: weekly clinic + 2 one-to-one checkpoints',
    '4 portfolio projects with 24-hour mentor feedback',
    'Interview prep: group mock + scored mock interview',
    '30 days of group career support after completion',
    'Talent-pool eligibility when certified (Stage 5 matching)',
  ],
  'dss-setters-route': [
    'Pod mentor: weekly clinic + 2 one-to-one checkpoints',
    'Setter portfolio projects with 24-hour mentor feedback',
    'Interview prep: group mock + scored mock interview',
    '90 days of group career support after completion',
  ],
  'dss-closers-route': [
    'Pod mentor: weekly clinic + 2 one-to-one checkpoints',
    'Closer portfolio projects with 24-hour mentor feedback',
    'Interview prep: group mock + scored mock interview',
    '90 days of group career support after completion',
  ],
  'dss-both-routes': [
    'Pod mentor across all 8 weeks: weekly clinics + checkpoints',
    'Full project portfolio + end-to-end capstone campaign',
    'Interview prep: group mock + scored mock interview',
    '90 days of group career support after completion',
    'Stage 5 live practice & placement matching when certified',
  ],
  'dss-live-roleplay-internship': [
    'Observed sparring with evaluator feedback',
    'Verified competency portfolio',
    'Consideration for real client work as assignments arise — never guaranteed',
  ],
};

export const DSS_GRANDFATHER_NOTE =
  'Prices rose on 15 December 2026 because mentors, projects, career support and interview prep are now built in. If you applied, enrolled or were awarded a scholarship before that date, the price you were shown is honoured. First-cohort scholarship students still pay the locked rate they applied under.';

export const DSS_CAREER_HONESTY =
  'We do not guarantee a job, placement or client work. We give you a mentor, scored projects, interview preparation, career support and a verifiable certificate — the proof employers ask for. What you do with it is yours.';

/**
 * Weekend masterclass format (Emmanuel, 15 Dec 2026): mentors host,
 * demonstrate the process live, run cold-sales practice with
 * feedback, and answer questions. Free masterclass keeps its own
 * page; enrolled cohorts get the mentor-hosted weekend session as
 * part of the programme rhythm.
 */
export const DSS_WEEKEND_MASTERCLASS = {
  title: 'Weekend masterclass, hosted by your mentors',
  format: [
    'Mentor demo: watch the full process live — opener, qualification, discovery, next step',
    'Cold-sales practice: volunteers run a cold opener and get kind, specific feedback on the spot',
    'Project clinic: bring this week’s project, leave with one clear improvement',
    'Open Q&A: careers, interviews, tools, money — straight answers',
  ],
  note: 'Online, phone-friendly, audio-only joining welcome on weak data. Replay posted for enrolled students who cannot attend live.',
} as const;
