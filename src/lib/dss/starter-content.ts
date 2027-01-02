/**
 * DSS Starter → LMS content plan (15 Dec 2026).
 *
 * Starter was sold (₦20,000, products.ts) with no lessons behind it:
 * Bachs fulfilment refused it as UNKNOWN_PRODUCT, Paystack granted
 * credit without enrolment, and external-claim approval created an
 * account + credit but no course. This module gives Starter the same
 * treatment as Sprint/Flagship: a pure content plan the loader
 * (starter-loader.ts) publishes idempotently as 1 Course, 1 Module,
 * 7 Lessons.
 *
 * The course slug is the product slug ('dss-starter') so product,
 * course and enrolment share one name, exactly as the curriculum pack
 * directed. Lesson bodies are the full written lessons in
 * starter-lesson-bodies.ts (teach → guided practice → check).
 * Lesson 6 is the AI practice lesson; its drills are the beginner
 * scenarios in src/lib/practice/starter-scenarios.ts, scoped to
 * Starter enrolment by course-access.ts / teach-first.ts.
 */

import { getDSSProduct } from './products';
import { STARTER_LESSON_BODIES } from './starter-lesson-bodies';

export const STARTER_COURSE_SLUG = 'dss-starter';

/** Display price mirrors products.ts; checkout never reads Course.price. */
export const STARTER_COURSE_PRICE_NGN =
  getDSSProduct('dss-starter')?.priceNGN ?? 20000;

export type StarterLessonPlan = {
  /** Lesson number, 1–7. */
  lessonNumber: number;
  /** 0-based position inside the module (seed-route convention). */
  orderIndex: number;
  title: string;
  transcript: string;
};

export type StarterModulePlan = {
  orderIndex: number;
  title: string;
  description: string;
  lessons: StarterLessonPlan[];
};

export type StarterCoursePlan = {
  slug: string;
  title: string;
  description: string;
  priceNGN: number;
  currency: 'NGN';
  modules: StarterModulePlan[];
};

export const STARTER_LESSON_TITLES: string[] = [
  'The remote sales map',
  'What buyers actually respond to',
  'Your first outreach',
  'Qualification basics',
  'Follow-up discipline',
  'First AI practice conversations',
  'Your next-step plan',
];

export function buildStarterCoursePlan(): StarterCoursePlan {
  const lessons: StarterLessonPlan[] = STARTER_LESSON_TITLES.map((title, index) => {
    const lessonNumber = index + 1;
    const body = STARTER_LESSON_BODIES[lessonNumber];
    if (!body) throw new Error(`Missing Starter lesson body ${lessonNumber}`);
    const transcript =
      lessonNumber === 7
        ? body +
          '\n\n### Brand You: your first public proof (optional)\n' +
          'Draft a LinkedIn headline that says what you are learning to do, in plain words — for example: “Learning remote sales: WhatsApp qualification and booked calls | Digital Sales School Starter”. ' +
          'If you want, post a Day 1 learning-in-public note: one thing you learned, one thing you will practise this week. ' +
          'Only claim what you have actually done. Starter has no mentor, certificate or career support — this step is yours, and it makes your next-step plan visible.'
        : body;
    return { lessonNumber, orderIndex: index, title, transcript };
  });

  return {
    slug: STARTER_COURSE_SLUG,
    title: 'DSS Starter',
    description:
      'Your first step into remote sales, explained simply: seven self-paced, ' +
      'phone-friendly lessons — what setters and closers do, your first outreach, ' +
      'qualification and follow-up basics, first practice conversations with AI ' +
      'buyers, and a written next-step plan. No mentor, live clinic, certificate ' +
      'or career support in Starter; those live in the Career Sprint and Flagship. ' +
      'Your full ₦20,000 fee is credited toward Sprint or Flagship on upgrade, ' +
      'once fully paid.',
    priceNGN: STARTER_COURSE_PRICE_NGN,
    currency: 'NGN',
    modules: [
      {
        orderIndex: 0,
        title: 'Starter lessons',
        description:
          'Seven short lessons in order: learn it, practise it, check it. ' +
          'Lesson 6 is your first AI practice conversations.',
        lessons,
      },
    ],
  };
}
