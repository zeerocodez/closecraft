/**
 * DSS Sprint content loader (Platform Upgrade Phase 1).
 *
 * Publishes the Sprint curriculum (see sprint-content.ts) as real LMS
 * database content for ONE organisation: 1 Course, 12 Modules,
 * 24 Lessons and the ModulePrerequisite chain (module N requires N−1).
 *
 * Properties:
 * - Idempotent: records are matched by stable keys (course slug; module
 *   and lesson by parent + orderIndex; prerequisite by its unique pair),
 *   so running the loader any number of times creates no duplicates and
 *   refreshes titles/text in place. It never deletes anything.
 * - Org-scoped: the course is created under the caller's organisation
 *   only. If the course slug already exists under a DIFFERENT
 *   organisation, the loader refuses rather than touching another
 *   tenant's content (Course.slug is globally unique).
 * - Admin-only enforcement lives in the caller (API route / script) via
 *   admin-guard.ts; this service additionally refuses to run without an
 *   organisation id and an actor id.
 *
 * The database client is injected so the loader can be unit tested with
 * an in-memory fake and reused outside request handlers.
 */

import { buildSprintCoursePlan, SPRINT_COURSE_SLUG } from './sprint-content';

export class DssContentError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'DssContentError';
    this.code = code;
  }
}

export type SprintLoadSummary = {
  courseId: string;
  courseSlug: string;
  created: { courses: number; modules: number; lessons: number; prerequisites: number };
  updated: { courses: number; modules: number; lessons: number };
  unchanged: { modules: number; lessons: number };
  totals: { modules: number; lessons: number; prerequisites: number };
};

/** Minimal structural type for the Prisma client surface the loader uses. */
export type SprintLoaderDb = {
  course: {
    findUnique: (args: any) => Promise<any>;
    create: (args: any) => Promise<any>;
    update: (args: any) => Promise<any>;
  };
  module: {
    findFirst: (args: any) => Promise<any>;
    create: (args: any) => Promise<any>;
    update: (args: any) => Promise<any>;
  };
  lesson: {
    findFirst: (args: any) => Promise<any>;
    create: (args: any) => Promise<any>;
    update: (args: any) => Promise<any>;
  };
  modulePrerequisite: {
    findUnique: (args: any) => Promise<any>;
    create: (args: any) => Promise<any>;
  };
};

export async function loadSprintCourse(
  db: SprintLoaderDb,
  input: { organizationId: string; actorUserId: string },
): Promise<SprintLoadSummary> {
  const { organizationId, actorUserId } = input;
  if (!organizationId) {
    throw new DssContentError('ORG_REQUIRED', 'An organisation id is required to load Sprint content.');
  }
  if (!actorUserId) {
    throw new DssContentError('ACTOR_REQUIRED', 'An authenticated admin actor is required to load Sprint content.');
  }

  const plan = buildSprintCoursePlan();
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

  // --- Modules + lessons (stable key: parent + orderIndex) ----------------
  const moduleIdsByOrder: string[] = [];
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
    moduleIdsByOrder[modulePlan.orderIndex] = mod.id;

    for (const lessonPlan of modulePlan.lessons) {
      const existingLesson = await db.lesson.findFirst({
        where: { moduleId: mod.id, orderIndex: lessonPlan.orderIndex },
      });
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
        existingLesson.transcript !== lessonPlan.transcript
      ) {
        await db.lesson.update({
          where: { id: existingLesson.id },
          data: { title: lessonPlan.title, transcript: lessonPlan.transcript },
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

/** Read-only status used by the admin UI and the production runbook. */
export async function getSprintLoadStatus(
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
  const course = await db.course.findUnique({ where: { slug: SPRINT_COURSE_SLUG } });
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
    loaded: modules.length === 12 && lessons === 24,
    courseId: course.id,
    modules: modules.length,
    lessons,
  };
}
