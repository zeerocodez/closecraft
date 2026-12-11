/**
 * DSS Sprint → LMS content plan (Platform Upgrade Phase 1).
 *
 * This module turns the canonical Sprint curriculum
 * (src/lib/dss/sprint-curriculum.ts) into the exact Course / Module /
 * Lesson structure the loader (sprint-loader.ts) publishes into the LMS
 * database. It is pure data — no database access — so it can be unit
 * tested and reused by the loader, scripts and admin tooling.
 *
 * Lesson topics: the curriculum defines 28 topics across 12 workshops but
 * does not name each topic individually. The topic titles below decompose
 * each workshop's focus into its topics and map every topic to the
 * workshop's own published outcomes (by index) — the same split the
 * YouTube curation uses (YOUTUBE_RESOURCES.md §3). Lesson body text is
 * the full written lesson from sprint-lesson-bodies.ts (authored
 * 11 Dec 2026 for complete beginners) plus the workshop's curated
 * supplementary videos.
 *
 * Ordering is LOAD-BEARING: trainee pages map a module to a workshop via
 * (orderIndex % 12) + 1, so modules MUST keep orderIndex 0–11 in
 * workshop order 1–12 (the convention already used by the DSS seed route
 * and by every display that renders `orderIndex + 1`).
 */

import { DSS_SPRINT_FACTS, SPRINT_WORKSHOPS, type SprintWorkshop } from './sprint-curriculum';
import { SPRINT_LESSON_BODIES } from './sprint-lesson-bodies';
import { getWorkshopVideos } from './youtube-resources';

export const SPRINT_COURSE_SLUG = 'dss-remote-sales-sprint';

/**
 * Display price for the Sprint LMS course: ₦100,000, the Career Sprint
 * fee Emmanuel set on 11 Dec 2026 (premium per week vs the flagship
 * bundle, below the bundle total). Display metadata only: checkout and
 * coupon flows price from products.ts and never read Course.price.
 */
export const SPRINT_COURSE_PRICE_NGN = 100000;

export type SprintLessonPlan = {
  /** Stable body key in sprint-lesson-bodies.ts (1–28; 25–28 are the
   * 11 Dec 2026 redo additions inside workshops 3/9/11/10). */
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
 * bodyKey is the EXPLICIT topic→body mapping: display order inside a
 * workshop is not body-key order (WS3 runs 7, 25, 8 so compliance is
 * taught before openings practice). Sequential assignment would
 * mis-key lessons 25–28. Counts: WS1 3, WS2 3, WS3 3, WS4–WS8 2 each,
 * WS9 3, WS10 3, WS11 2, WS12 1 — 28 topics in total.
 */
export const SPRINT_LESSON_TOPICS: Record<number, { bodyKey: number; title: string; outcomeIndexes: number[] }[]> = {
  1: [
    { bodyKey: 1, title: 'Professional boundaries for setters and closers', outcomeIndexes: [0] },
    { bodyKey: 2, title: 'Reading a B2B offer: deliverables you can verify', outcomeIndexes: [1] },
    { bodyKey: 3, title: 'Your 60-second value summary, grounded in approved facts', outcomeIndexes: [2] },
  ],
  2: [
    { bodyKey: 4, title: 'Finding decision-makers from observable signals', outcomeIndexes: [0] },
    { bodyKey: 5, title: 'The commercial cost of inaction', outcomeIndexes: [1] },
    { bodyKey: 6, title: 'Building a justified ideal customer profile', outcomeIndexes: [2] },
  ],
  3: [
    { bodyKey: 7, title: 'Work inside a real CRM: GoHighLevel and HubSpot', outcomeIndexes: [0] },
    { bodyKey: 25, title: 'Sell legally anywhere: consent, do-not-call and recording', outcomeIndexes: [1] },
    { bodyKey: 8, title: 'Relevant openings on call, email, LinkedIn and WhatsApp', outcomeIndexes: [2] },
  ],
  4: [
    { bodyKey: 9, title: 'Adaptive follow-up', outcomeIndexes: [0] },
    { bodyKey: 10, title: 'Qualification without interrogation', outcomeIndexes: [1, 2] },
  ],
  5: [
    { bodyKey: 11, title: 'Appointments with context', outcomeIndexes: [0] },
    { bodyKey: 12, title: 'Listening-led discovery', outcomeIndexes: [1, 2] },
  ],
  6: [
    { bodyKey: 13, title: 'From discovery notes to diagnosis', outcomeIndexes: [0, 2] },
    { bodyKey: 14, title: 'A recommendation tied to what the buyer said', outcomeIndexes: [1] },
  ],
  7: [
    { bodyKey: 15, title: 'Map the buying group', outcomeIndexes: [0] },
    { bodyKey: 16, title: 'Diagnose the real objection', outcomeIndexes: [1, 2] },
  ],
  8: [
    { bodyKey: 17, title: 'Negotiate within your authority', outcomeIndexes: [0] },
    { bodyKey: 18, title: 'Proposals and a documented decision', outcomeIndexes: [1, 2] },
  ],
  9: [
    { bodyKey: 19, title: 'Audit your pipeline', outcomeIndexes: [0] },
    { bodyKey: 20, title: 'Metrics and the weekly report', outcomeIndexes: [1, 2] },
    { bodyKey: 26, title: 'Your numbers: KPIs employers ask about', outcomeIndexes: [3] },
  ],
  10: [
    { bodyKey: 21, title: 'The onboarding handover', outcomeIndexes: [0] },
    { bodyKey: 22, title: 'Dependable remote communication', outcomeIndexes: [1, 2] },
    { bodyKey: 28, title: 'Working for a US or UK team', outcomeIndexes: [3] },
  ],
  11: [
    { bodyKey: 23, title: 'Assemble your proof pack: portfolio, CV, LinkedIn and recorded practice', outcomeIndexes: [0, 1] },
    { bodyKey: 27, title: 'AI-assisted selling, with verification', outcomeIndexes: [2] },
  ],
  12: [{ bodyKey: 24, title: 'The capstone demonstration', outcomeIndexes: [0, 1, 2] }],
};

/**
 * Lesson body for a topic: the full written lesson
 * (sprint-lesson-bodies.ts) plus the workshop's curated supplementary
 * YouTube videos (youtube-resources.ts, URLs verified live). Falls back
 * to a composed overview only if a body is ever missing, so a lesson
 * page is never empty.
 */
function buildLessonTranscript(
  workshop: SprintWorkshop,
  topicTitle: string,
  topicNumber: number,
): string {
  const body = SPRINT_LESSON_BODIES[topicNumber];
  const videos = getWorkshopVideos(workshop.workshopNumber);
  const watchSection =
    videos.length > 0
      ? [
          '',
          '### Watch (optional, supplementary)',
          'These are external YouTube videos, free to watch. They support this lesson; they do not replace your practice.',
          ...videos.map(
            (video) =>
              `- [${video.title}](${video.url}) — ${video.channel} (${video.duration})`,
          ),
        ].join('\n')
      : '';
  if (body) return `${body}${watchSection}`;
  const facts = DSS_SPRINT_FACTS;
  return [
    `### ${topicTitle}`,
    `Workshop ${workshop.workshopNumber} of ${facts.workshopsCount} — ${workshop.focus} (Week ${workshop.week} of the ${facts.teachingWeeks}-week ${facts.programmeName}).`,
    workshop.overview,
    `Workshop deliverable: ${workshop.deliverableEvidence}`,
  ].join('\n\n') + watchSection;
}

export function buildSprintCoursePlan(): SprintCoursePlan {
  const facts = DSS_SPRINT_FACTS;

  const modules: SprintModulePlan[] = SPRINT_WORKSHOPS.map((workshop, moduleIndex) => {
    const topics = SPRINT_LESSON_TOPICS[workshop.workshopNumber];
    if (!topics || topics.length === 0) {
      throw new Error(`No lesson topics defined for workshop ${workshop.workshopNumber}`);
    }
    const lessons: SprintLessonPlan[] = topics.map((topic, lessonIndex) => ({
      topicNumber: topic.bodyKey,
      orderIndex: lessonIndex,
      title: topic.title,
      transcript: buildLessonTranscript(workshop, topic.title, topic.bodyKey),
    }));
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
