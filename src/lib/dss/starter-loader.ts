/**
 * DSS Starter content loader (15 Dec 2026).
 *
 * Publishes the Starter curriculum (see starter-content.ts) as real
 * LMS database content for ONE organisation: 1 Course, 1 Module,
 * 7 Lessons. Mirrors sprint-loader.ts / flagship-loader.ts:
 * - Idempotent: records matched by stable keys (course slug; module
 *   by parent + orderIndex; lesson by parent + title, adopting an
 *   unrecognised row at the same position), refreshes text in place,
 *   never deletes.
 * - Org-scoped: refuses if the slug belongs to another organisation
 *   (Course.slug is globally unique).
 * - Admin-only enforcement lives in the caller (API route) via
 *   admin-guard.ts; paid enrolment also runs it so a paid Starter
 *   enrolment never lands in an empty school.
 *
 * The database client is injected for unit testing with a fake.
 */

import { buildStarterCoursePlan, STARTER_COURSE_SLUG } from './starter-content';
import { DssContentError, type SprintLoaderDb } from './sprint-loader';

export type StarterLoadSummary = {
  courseId: string;
  courseSlug: string;
  created: { courses: number; modules: number; lessons: number; prerequisites: number };
  updated: { courses: number; modules: number; lessons: number };
  unchanged: { modules: number; lessons: number };
  totals: { modules: number; lessons: number; prerequisites: number };
};

export async function loadStarterCourse(
  db: SprintLoaderDb,
  input: { organizationId: string; actorUserId: string },
): Promise<StarterLoadSummary> {
  const { organizationId, actorUserId } = input;
  if (!organizationId) {
    throw new DssContentError('ORG_REQUIRED', 'An organisation id is required to load Starter content.');
  }
  if (!actorUserId) {
    throw new DssContentError('ACTOR_REQUIRED', 'An authenticated admin actor is required to load Starter content.');
  }

  const plan = buildStarterCoursePlan();
  const created = { courses: 0, modules: 0, lessons: 0, prerequisites: 0 };
  const updated = { courses: 0, modules: 0, lessons: 0 };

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

  const knownTitles = new Set(plan.modules.flatMap((m) => m.lessons.map((l) => l.title)));
  for (const modulePlan of plan.modules) {
    const existingModule = await db.module.findFirst({
      where: { courseId: course.id, orderIndex: modulePlan.orderIndex },
    });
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
    } else if (mod.title !== modulePlan.title || mod.description !== modulePlan.description) {
      mod = await db.module.update({
        where: { id: mod.id },
        data: { title: modulePlan.title, description: modulePlan.description },
      });
      updated.modules += 1;
    }

    for (const lessonPlan of modulePlan.lessons) {
      let existingLesson = await db.lesson.findFirst({
        where: { moduleId: mod.id, title: lessonPlan.title },
      });
      if (!existingLesson) {
        const atPosition = await db.lesson.findFirst({
          where: { moduleId: mod.id, orderIndex: lessonPlan.orderIndex },
        });
        if (atPosition && !knownTitles.has(atPosition.title)) existingLesson = atPosition;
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
    totals: { modules: plan.modules.length, lessons: totalLessons, prerequisites: 0 },
  };
}

/** Read-only status used by the admin UI and the production runbook. */
export async function getStarterLoadStatus(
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
  const course = await db.course.findUnique({ where: { slug: STARTER_COURSE_SLUG } });
  if (!course || course.organizationId !== organizationId) {
    return { loaded: false, courseId: null, modules: 0, lessons: 0 };
  }
  const modules = await db.module.findMany({
    where: { courseId: course.id },
    select: { id: true },
  });
  const lessons =
    modules.length === 0
      ? 0
      : await db.lesson.count({ where: { moduleId: { in: modules.map((m: any) => m.id) } } });
  return {
    loaded: modules.length === 1 && lessons === 7,
    courseId: course.id,
    modules: modules.length,
    lessons,
  };
}
