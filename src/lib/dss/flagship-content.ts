/**
 * DSS 8-Week Flagship → LMS content plan (DSS LMS readiness build,
 * 11 Dec 2026).
 *
 * The flagship curriculum (Foundations → Setter → Closer Core → Closer
 * Professional, 8 weeks) previously existed only inside the
 * non-idempotent scripts/seed_lms.ts, so it was never published as LMS
 * content. This module lifts that exact curriculum — week titles,
 * week outcomes and lesson titles, unchanged — into a pure content
 * plan the flagship loader (flagship-loader.ts) publishes idempotently,
 * mirroring the Sprint plan/loader pair.
 *
 * No lesson copy is invented: lesson body text is composed only from
 * the week's own title/outcome and the lesson title. The seed script's
 * '/lessons/N' content URLs pointed at no real route and are dropped.
 *
 * Course slug 'dss-founding-cohort' is the slug the seed script used,
 * so if that seed was ever run, the loader adopts the existing course
 * row instead of creating a duplicate. Display price mirrors the Both
 * Routes bundle in products.ts (₦150,000); checkout prices from
 * products.ts and never reads Course.price.
 */

import { getDSSProduct } from './products';

export const FLAGSHIP_COURSE_SLUG = 'dss-founding-cohort';

export const FLAGSHIP_COURSE_PRICE_NGN =
  getDSSProduct('dss-both-routes')?.priceNGN ?? 150000;

export type FlagshipLessonPlan = {
  orderIndex: number;
  title: string;
  transcript: string;
};

export type FlagshipModulePlan = {
  weekNumber: number;
  /** 0-based position inside the course (display renders orderIndex + 1). */
  orderIndex: number;
  title: string;
  description: string;
  lessons: FlagshipLessonPlan[];
};

export type FlagshipCoursePlan = {
  slug: string;
  title: string;
  description: string;
  priceNGN: number;
  currency: 'NGN';
  modules: FlagshipModulePlan[];
};

/**
 * The 8-week flagship curriculum, verbatim from scripts/seed_lms.ts
 * (week titles, outcomes, lesson titles). Stages: Weeks 1–2
 * Foundations, Week 3 Setter (DSS-SDR), Weeks 4–7 Closer Core,
 * Week 8 Closer Professional (DSS-CHTC).
 */
export const FLAGSHIP_WEEKS: {
  week: number;
  title: string;
  description: string;
  lessons: string[];
}[] = [
  {
    week: 1,
    title: 'Week 1: Sales conduct and offer understanding',
    description: 'Explain an assigned or approved offer accurately.',
    lessons: [
      'What a Remote Closer Really Is',
      'The Real Sales System Mindset',
      'Your Nigerian Remote Office',
    ],
  },
  {
    week: 2,
    title: 'Week 2: Buyer research and qualification',
    description: 'A justified buyer profile.',
    lessons: [
      'Tech Product Literacy',
      'How Nigerians Decide',
      'Ethics, Consent and the Law',
    ],
  },
  {
    week: 3,
    title: 'Week 3: Outreach and appointment setting',
    description: 'A scored meeting-booking role-play.',
    lessons: [
      'Your Daily Activity System',
      'Prospecting and Outreach',
      'Getting Them on the Call',
    ],
  },
  {
    week: 4,
    title: 'Week 4: Discovery',
    description: 'An observed buyer conversation.',
    lessons: [
      'Running the Tree',
      'Opening the Call',
      'Discovery: Situation and Problem Questions',
      'Building the Gap: Implication and Need-Payoff',
    ],
  },
  {
    week: 5,
    title: 'Week 5: Value and proposals',
    description: 'A proposal matched to an agreed need.',
    lessons: [
      'Qualification: Confirming Fit Before You Present',
      'The Pitch: Presenting Their Words Back',
      'The Demo: Showing, Not Just Telling',
    ],
  },
  {
    week: 6,
    title: 'Week 6: Objections and authorised negotiation',
    description: 'A scored case within price limits.',
    lessons: [
      'Price and Value Framing',
      'The Objection Map: Reading Resistance',
      'Price and Money Objections',
      'Timing, Stalls and I Need to Consult Someone',
    ],
  },
  {
    week: 7,
    title: 'Week 7: Follow-up and sales records',
    description: 'Complete opportunity records.',
    lessons: [
      'The Close: Asking for the Decision',
      'Follow-Up Systems and CRM Discipline',
      'Reviving Dead Leads and Referrals',
    ],
  },
  {
    week: 8,
    title: 'Week 8: Integrated selling practice',
    description: 'The final observed simulation.',
    lessons: [
      'Metrics and Self Call Review',
      'Applying for Roles and Portfolio',
      'Contracts, Pay Structures and Launch Plan',
    ],
  },
];

function buildLessonTranscript(
  week: (typeof FLAGSHIP_WEEKS)[number],
  lessonTitle: string,
): string {
  return [
    `${lessonTitle}.`,
    `${week.title} of the 8-week Digital Sales School flagship.`,
    `Week outcome: ${week.description}`,
  ].join(' ');
}

export function buildFlagshipCoursePlan(): FlagshipCoursePlan {
  const modules: FlagshipModulePlan[] = FLAGSHIP_WEEKS.map((week, moduleIndex) => ({
    weekNumber: week.week,
    orderIndex: moduleIndex,
    title: week.title,
    description: week.description,
    lessons: week.lessons.map((title, lessonIndex) => ({
      orderIndex: lessonIndex,
      title,
      transcript: buildLessonTranscript(week, title),
    })),
  }));

  const totalLessons = modules.reduce((acc, m) => acc + m.lessons.length, 0);
  return {
    slug: FLAGSHIP_COURSE_SLUG,
    title: 'Digital Sales School — 8-Week Flagship',
    description:
      'The complete 8-week flagship journey — Foundations, Setter (DSS-SDR), ' +
      `Closer Core and Closer Professional (DSS-CHTC): 8 modules, ${totalLessons} lessons. ` +
      'An 8-week competency-based career school for remote closers and tech sales professionals.',
    priceNGN: FLAGSHIP_COURSE_PRICE_NGN,
    currency: 'NGN',
    modules,
  };
}
