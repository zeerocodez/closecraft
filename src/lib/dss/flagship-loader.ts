/**
 * DSS Flagship content loader (DSS LMS readiness build, 11 Dec 2026).
 *
 * Publishes the 8-week flagship curriculum (see flagship-content.ts) as
 * real LMS database content for ONE organisation: 1 Course, 8 Modules,
 * 32 Lessons and the ModulePrerequisite chain (module N requires N−1).
 * Mirrors the Sprint loader's properties:
 *
 * - Idempotent: the course is matched by slug; modules and lessons are
 *   matched by parent + title, so rows created by the old
 *   scripts/seed_lms.ts (orderIndex 1–8) are adopted and normalised to
 *   orderIndex 0–7 in place rather than duplicated. Re-running creates
 *   no duplicates, refreshes text in place, and never deletes anything
 *   or touches student progress.
 * - Org-scoped: if the course slug already exists under a DIFFERENT
 *   organisation, the loader refuses rather than touching another
 *   tenant's content (Course.slug is globally unique).
 * - Admin-only enforcement lives in the caller (API route) via
 *   admin-guard.ts; this service additionally refuses to run without an
 *   organisation id and an actor id. The paid-enrolment activation path
 *   also calls it (actor = the paying student) so a paid flagship
 *   enrolment can never land in an empty school.
 */

import { buildFlagshipCoursePlan, FLAGSHIP_COURSE_SLUG } from './flagship-content';

/**
 * Pre-11-Dec-2026-redo titles → current titles. Renamed modules/lessons
 * are adopted in place (progress preserved, no orphan rows) instead of
 * being recreated under the new title.
 */
export const LEGACY_FLAGSHIP_MODULE_TITLES: Record<string, string> = {
  'Week 2: Buyer research, decision styles and the law': 'Week 2: Buyer research and qualification',
};
export const LEGACY_FLAGSHIP_LESSON_TITLES: Record<string, string> = {
  'Ethics, Consent and the Law — Nigeria, US, UK/EU': 'Ethics, Consent and the Law',
  'Channel Craft: Cold Call, Email, LinkedIn and WhatsApp': 'Prospecting and Outreach',
  'Getting Them on the Call: Show Rate and No-Show Recovery': 'Getting Them on the Call',
  'Follow-Up Systems and CRM Discipline: The Named-CRM Lab': 'Follow-Up Systems and CRM Discipline',
  'Reviving Dead Leads, Sequences and Referrals': 'Reviving Dead Leads and Referrals',
  'Metrics, KPIs and Self Call Review': 'Metrics and Self Call Review',
};
import { DssContentError, type SprintLoaderDb } from './sprint-loader';

export type FlagshipLoadSummary = {
  courseId: string;
  courseSlug: string;
  created: { courses: number; modules: number; lessons: number; prerequisites: number };
  updated: { courses: number; modules: number; lessons: number };
  unchanged: { modules: number; lessons: number };
  totals: { modules: number; lessons: number; prerequisites: number };
};

export async function loadFlagshipCourse(
  db: SprintLoaderDb,
  input: { organizationId: string; actorUserId: string },
): Promise<FlagshipLoadSummary> {
  const { organizationId, actorUserId } = input;
  if (!organizationId) {
    throw new DssContentError('ORG_REQUIRED', 'An organisation id is required to load flagship content.');
  }
  if (!actorUserId) {
    throw new DssContentError('ACTOR_REQUIRED', 'An authenticated actor is required to load flagship content.');
  }

  const plan = buildFlagshipCoursePlan();
  const created = { courses: 0, modules: 0, lessons: 0, prerequisites: 0 };
  const updated = { courses: 0, modules: 0, lessons: 0 };

  // --- Course (stable key: slug) -------------------------------------------
  const existingCourse = await db.course.findUnique({ where: { slug: plan.slug } });
  let course = existingCourse;
  if (existingCourse && existingCourse.organizationId !== organizationId) {
    throw new DssContentError(
      'COURSE_SLUG_OTHER_ORG',
      `Course slug "${plan.slug}" already belongs to a different organisation. Refusing to modify another tenant's content.`,
    );
  }
  if (!course) {
    course = await db.course.create({
      data: {
        slug: plan.slug,
        title: plan.title,
        description: plan.description,
        price: plan.priceNGN,
        currency: plan.currency,
        isFree: false,
        organizationId,
      },
    });
    created.courses += 1;
  } else if (
    course.title !== plan.title ||
    course.description !== plan.description ||
    course.price !== plan.priceNGN ||
    course.currency !== plan.currency
  ) {
    course = await db.course.update({
      where: { id: course.id },
      data: {
        title: plan.title,
        description: plan.description,
        price: plan.priceNGN,
        currency: plan.currency,
        isFree: false,
      },
    });
    updated.courses += 1;
  }

  // --- Modules + lessons (stable key: parent + title) ----------------------
  const moduleIdsByOrder: string[] = [];
  for (const modulePlan of plan.modules) {
    let existingModule = await db.module.findFirst({
      where: { courseId: course.id, title: modulePlan.title },
    });
    if (!existingModule && LEGACY_FLAGSHIP_MODULE_TITLES[modulePlan.title]) {
      existingModule = await db.module.findFirst({
        where: { courseId: course.id, title: LEGACY_FLAGSHIP_MODULE_TITLES[modulePlan.title] },
      });
    }
    let mod = existingModule;
    if (!mod) {
      mod = await db.module.create({
        data: {
          title: modulePlan.title,
          description: modulePlan.description,
          orderIndex: modulePlan.orderIndex,
          organizationId,
          courseId: course.id,
        },
      });
      created.modules += 1;
    } else if (
      mod.title !== modulePlan.title ||
      mod.description !== modulePlan.description ||
      mod.orderIndex !== modulePlan.orderIndex
    ) {
      mod = await db.module.update({
        where: { id: mod.id },
        data: {
          title: modulePlan.title,
          description: modulePlan.description,
          orderIndex: modulePlan.orderIndex,
        },
      });
      updated.modules += 1;
    }
    moduleIdsByOrder[modulePlan.orderIndex] = mod.id;

    for (const lessonPlan of modulePlan.lessons) {
      let existingLesson = await db.lesson.findFirst({
        where: { moduleId: mod.id, title: lessonPlan.title },
      });
      if (!existingLesson && LEGACY_FLAGSHIP_LESSON_TITLES[lessonPlan.title]) {
        existingLesson = await db.lesson.findFirst({
          where: { moduleId: mod.id, title: LEGACY_FLAGSHIP_LESSON_TITLES[lessonPlan.title] },
        });
      }
      if (!existingLesson) {
        await db.lesson.create({
          data: {
            title: lessonPlan.title,
            orderIndex: lessonPlan.orderIndex,
            moduleId: mod.id,
            transcript: lessonPlan.transcript,
          },
        });
        created.lessons += 1;
      } else if (
        existingLesson.title !== lessonPlan.title ||
        existingLesson.transcript !== lessonPlan.transcript ||
        existingLesson.orderIndex !== lessonPlan.orderIndex
      ) {
        await db.lesson.update({
          where: { id: existingLesson.id },
          data: {
            title: lessonPlan.title,
            transcript: lessonPlan.transcript,
            orderIndex: lessonPlan.orderIndex,
          },
        });
        updated.lessons += 1;
      }
    }
  }

  // --- Prerequisite chain: module N requires module N−1 --------------------
  for (let i = 1; i < moduleIdsByOrder.length; i += 1) {
    const existingLink = await db.modulePrerequisite.findUnique({
      where: {
        moduleId_prerequisiteId: {
          moduleId: moduleIdsByOrder[i],
          prerequisiteId: moduleIdsByOrder[i - 1],
        },
      },
    });
    if (!existingLink) {
      await db.modulePrerequisite.create({
        data: { moduleId: moduleIdsByOrder[i], prerequisiteId: moduleIdsByOrder[i - 1] },
      });
      created.prerequisites += 1;
    }
  }

  const totalLessons = plan.modules.reduce((acc, m) => acc + m.lessons.length, 0);
  return {
    courseId: course.id,
    courseSlug: plan.slug,
    created,
    updated,
    unchanged: {
      modules: plan.modules.length - created.modules - updated.modules,
      lessons: totalLessons - created.lessons - updated.lessons,
    },
    totals: {
      modules: plan.modules.length,
      lessons: totalLessons,
      prerequisites: plan.modules.length - 1,
    },
  };
}

/** Read-only status used by the admin UI. */
export async function getFlagshipLoadStatus(
  db: SprintLoaderDb & {
    module: {
      count: (args: any) => Promise<number>;
      findMany: (args: any) => Promise<any[]>;
    };
    lesson: { count: (args: any) => Promise<number> };
  },
  organizationId: string,
): Promise<{ loaded: boolean; courseId: string | null; modules: number; lessons: number }> {
  if (!organizationId) return { loaded: false, courseId: null, modules: 0, lessons: 0 };
  const course = await db.course.findUnique({ where: { slug: FLAGSHIP_COURSE_SLUG } });
  if (!course || course.organizationId !== organizationId) {
    return { loaded: false, courseId: null, modules: 0, lessons: 0 };
  }
  const plan = buildFlagshipCoursePlan();
  const modules = await db.module.findMany({
    where: { courseId: course.id },
    select: { id: true },
  });
  const lessons =
    modules.length === 0
      ? 0
      : await db.lesson.count({ where: { moduleId: { in: modules.map((m: any) => m.id) } } });
  const totalLessons = plan.modules.reduce((acc, m) => acc + m.lessons.length, 0);
  return {
    loaded: modules.length === plan.modules.length && lessons === totalLessons,
    courseId: course.id,
    modules: modules.length,
    lessons,
  };
}
