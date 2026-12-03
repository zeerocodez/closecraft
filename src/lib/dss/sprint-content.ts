/**
 * DSS Sprint → LMS content plan (Platform Upgrade Phase 1).
 *
 * This module turns the canonical Sprint curriculum
 * (src/lib/dss/sprint-curriculum.ts) into the exact Course / Module /
 * Lesson structure the loader (sprint-loader.ts) publishes into the LMS
 * database. It is pure data — no database access — so it can be unit
 * tested and reused by the loader, scripts and admin tooling.
 *
 * Lesson topics: the curriculum defines 24 topics across 12 workshops but
 * does not name each topic individually. The topic titles below decompose
 * each workshop's focus into its topics and map every topic to the
 * workshop's own published outcomes (by index) — the same split the
 * YouTube curation uses (YOUTUBE_RESOURCES.md §3). Lesson body text is
 * composed only from the workshop's own fields (overview, outcomes,
 * deliverable evidence, assessed criteria) plus DSS_SPRINT_FACTS. No
 * lesson copy is invented here.
 *
 * Ordering is LOAD-BEARING: trainee pages map a module to a workshop via
 * (orderIndex % 12) + 1, so modules MUST keep orderIndex 0–11 in
 * workshop order 1–12 (the convention already used by the DSS seed route
 * and by every display that renders `orderIndex + 1`).
 */

import { DSS_SPRINT_FACTS, SPRINT_WORKSHOPS, type SprintWorkshop } from './sprint-curriculum';
import { getDSSProduct } from './products';

export const SPRINT_COURSE_SLUG = 'dss-remote-sales-sprint';

/**
 * The LMS course carries the full programme (all 24 topics), so its
 * display price mirrors the canonical Both Routes Bundle figure from
 * src/lib/dss/products.ts (₦150,000). This is display metadata only:
 * checkout and coupon flows price from products.ts and never read
 * Course.price. The Sprint's own cohort fee remains unconfigured in
 * DSS_FLAGSHIP_SPRINT_CONFIG and is not published anywhere by this plan.
 */
export const SPRINT_COURSE_PRICE_NGN = getDSSProduct('dss-both-routes')?.priceNGN ?? 150000;

export type SprintLessonPlan = {
  /** Global topic number, 1–24, matching the curriculum's topic ranges. */
  topicNumber: number;
  /** 0-based position inside the module (seed-route convention). */
  orderIndex: number;
  title: string;
  transcript: string;
};

export type SprintModulePlan = {
  workshopNumber: number;
  /** 0-based position inside the course — maps to workshopNumber via (orderIndex % 12) + 1. */
  orderIndex: number;
  title: string;
  description: string;
  lessons: SprintLessonPlan[];
};

export type SprintCoursePlan = {
  slug: string;
  title: string;
  description: string;
  priceNGN: number;
  currency: 'NGN';
  modules: SprintModulePlan[];
};

/**
 * Topic decomposition per workshop: [title, indexes into publicOutcomes].
 * Counts per workshop must match the curriculum's lesson ranges:
 * WS1 3, WS2 3, WS3–WS10 2 each, WS11 1, WS12 1 — 24 topics in total.
 */
export const SPRINT_LESSON_TOPICS: Record<number, { title: string; outcomeIndexes: number[] }[]> = {
  1: [
    { title: 'Professional boundaries for setters and closers', outcomeIndexes: [0] },
    { title: 'Reading a B2B offer: deliverables you can verify', outcomeIndexes: [1] },
    { title: 'Your 60-second value summary, grounded in approved facts', outcomeIndexes: [2] },
  ],
  2: [
    { title: 'Finding decision-makers from observable signals', outcomeIndexes: [0] },
    { title: 'The commercial cost of inaction', outcomeIndexes: [1] },
    { title: 'Building a justified ideal customer profile', outcomeIndexes: [2] },
  ],
  3: [
    { title: 'Build your prospect pipeline', outcomeIndexes: [0] },
    { title: 'Relevant openings that earn replies', outcomeIndexes: [1, 2] },
  ],
  4: [
    { title: 'Adaptive follow-up', outcomeIndexes: [0] },
    { title: 'Qualification without interrogation', outcomeIndexes: [1, 2] },
  ],
  5: [
    { title: 'Appointments with context', outcomeIndexes: [0] },
    { title: 'Listening-led discovery', outcomeIndexes: [1, 2] },
  ],
  6: [
    { title: 'From discovery notes to diagnosis', outcomeIndexes: [0, 2] },
    { title: 'A recommendation tied to what the buyer said', outcomeIndexes: [1] },
  ],
  7: [
    { title: 'Map the buying group', outcomeIndexes: [0] },
    { title: 'Diagnose the real objection', outcomeIndexes: [1, 2] },
  ],
  8: [
    { title: 'Negotiate within your authority', outcomeIndexes: [0] },
    { title: 'Proposals and a documented decision', outcomeIndexes: [1, 2] },
  ],
  9: [
    { title: 'Audit your pipeline', outcomeIndexes: [0] },
    { title: 'Metrics and the weekly report', outcomeIndexes: [1, 2] },
  ],
  10: [
    { title: 'The onboarding handover', outcomeIndexes: [0] },
    { title: 'Dependable remote communication', outcomeIndexes: [1, 2] },
  ],
  11: [{ title: 'Assemble your route-specific portfolio', outcomeIndexes: [0, 1, 2] }],
  12: [{ title: 'The capstone demonstration', outcomeIndexes: [0, 1, 2] }],
};

function buildLessonTranscript(
  workshop: SprintWorkshop,
  topicTitle: string,
  outcomeIndexes: number[],
): string {
  const outcomes = outcomeIndexes
    .map((i) => workshop.publicOutcomes[i])
    .filter(Boolean)
    .join(' ');
  const facts = DSS_SPRINT_FACTS;
  return [
    `${topicTitle}.`,
    `Workshop ${workshop.workshopNumber} of ${facts.workshopsCount} — ${workshop.focus} (Week ${workshop.week} of the ${facts.teachingWeeks}-week ${facts.programmeName}).`,
    workshop.overview,
    `In this lesson you will work on: ${outcomes}`,
    `Workshop deliverable: ${workshop.deliverableEvidence}`,
    `Your work in this workshop is assessed on: ${workshop.assessedCriteria.join(', ')}. The programme pass mark is ${facts.rubricThreshold} of ${facts.rubricMax} on the assessed demonstration rubric, with ${facts.knowledgeCheckThreshold} of ${facts.knowledgeCheckMax} on knowledge checks.`,
    `Format: ${workshop.liveHours} live hours and ${workshop.guidedHours} guided practice hours for this workshop, ${facts.deliveryFormat.toLowerCase()}.`,
  ].join(' ');
}

export function buildSprintCoursePlan(): SprintCoursePlan {
  const facts = DSS_SPRINT_FACTS;
  let topicCounter = 0;

  const modules: SprintModulePlan[] = SPRINT_WORKSHOPS.map((workshop, moduleIndex) => {
    const topics = SPRINT_LESSON_TOPICS[workshop.workshopNumber];
    if (!topics || topics.length === 0) {
      throw new Error(`No lesson topics defined for workshop ${workshop.workshopNumber}`);
    }
    const lessons: SprintLessonPlan[] = topics.map((topic, lessonIndex) => {
      topicCounter += 1;
      return {
        topicNumber: topicCounter,
        orderIndex: lessonIndex,
        title: topic.title,
        transcript: buildLessonTranscript(workshop, topic.title, topic.outcomeIndexes),
      };
    });
    return {
      workshopNumber: workshop.workshopNumber,
      orderIndex: moduleIndex,
      title: workshop.focus,
      description: workshop.overview,
      lessons,
    };
  });

  return {
    slug: SPRINT_COURSE_SLUG,
    title: facts.programmeName,
    description:
      `${facts.programmeName} at the ${facts.schoolName} — ${facts.teachingWeeks} weeks, ` +
      `${facts.workshopsCount} workshops and ${facts.originalTopicsCount} lessons: ` +
      `${facts.totalScheduledLiveHours} live hours and ${facts.totalGuidedHours} guided practice hours ` +
      `(${facts.totalHours} hours in total). ${facts.deliveryFormat}. ` +
      `Assessment: ${facts.assessmentFormat.toLowerCase()}.`,
    priceNGN: SPRINT_COURSE_PRICE_NGN,
    currency: 'NGN',
    modules,
  };
}
