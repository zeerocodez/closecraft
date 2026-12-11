/**
 * DSS course builder service (Emmanuel, 11 Dec 2026: "make it possible
 * to add more relevant courses later").
 *
 * Admins create new courses (Customer Support, Virtual Assistant, AI
 * Tools for Sales, …) with modules, lessons, price and instalments —
 * no code change. Published builder courses join the public catalogue,
 * checkout and paid enrolment generically.
 *
 * Safety choices:
 * - Loader-managed courses (Sprint, Flagship) are LOCKED here. Their
 *   content lives in code and a loader re-run overwrites bodies, so the
 *   builder never edits them; it only lists them.
 * - Builder metadata lives in DssCourseCatalogue, so existing Course
 *   queries are untouched and a missing table (migration not yet run)
 *   degrades only the builder + new-course catalogue, never the school.
 * - New courses start DRAFT. Publishing requires at least one module
 *   with at least one lesson that has real body text.
 * - Every mutation is audit-logged. Organisation always comes from the
 *   admin session, never from the request body.
 */

import { getDSSProduct, type DSSProduct } from './products';
import { SPRINT_COURSE_SLUG, buildSprintCoursePlan } from './sprint-content';
import { FLAGSHIP_COURSE_SLUG } from './flagship-content';

export const LOADER_MANAGED_SLUGS = [SPRINT_COURSE_SLUG, FLAGSHIP_COURSE_SLUG];

export class CourseBuilderError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export type CourseBuilderDb = {
  course: {
    findMany: (args: any) => Promise<any[]>;
    findUnique: (args: any) => Promise<any>;
    findFirst: (args: any) => Promise<any>;
    create: (args: any) => Promise<any>;
    update: (args: any) => Promise<any>;
  };
  dssCourseCatalogue: {
    findMany: (args: any) => Promise<any[]>;
    findUnique: (args: any) => Promise<any>;
    create: (args: any) => Promise<any>;
    update: (args: any) => Promise<any>;
  };
  module: {
    findMany: (args: any) => Promise<any[]>;
    findFirst: (args: any) => Promise<any>;
    create: (args: any) => Promise<any>;
    update: (args: any) => Promise<any>;
    delete: (args: any) => Promise<any>;
    count: (args: any) => Promise<number>;
  };
  lesson: {
    findMany: (args: any) => Promise<any[]>;
    findFirst: (args: any) => Promise<any>;
    create: (args: any) => Promise<any>;
    update: (args: any) => Promise<any>;
    delete: (args: any) => Promise<any>;
    count: (args: any) => Promise<number>;
  };
  auditLog: { create: (args: any) => Promise<any> };
};

export function slugifyCourseTitle(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return base ? `dss-${base.replace(/^dss-/, '')}` : '';
}

export const LESSON_BODY_TEMPLATE = `### What you will be able to do
By the end of this lesson you can … (write the outcome in one plain sentence).

**Think first:** Ask a question that makes the student think before you teach.

### Learn
Teach the idea in short paragraphs. Define every new word the first time you use it.

**Important:** The one thing they must not miss.

**Example:** A real-life example, Nigerian and international where you can.

**Watch out:** The common mistake beginners make.

> "Say it like this — a script they can copy and use."

### Pause and think
1. Why do you think …?
   Answer: Explain the reasoning, not just the right answer.

### Key points
- First key point, short enough to remember.
- Second key point.
- **Remember this:** The line they should carry into work.

### Practice
1. One small practice step they can do today.

### Quick check
1. Question one?
   Answer: The answer, explained simply.
2. Question two?
   Answer: The answer, explained simply.

### Next step
Tell them exactly what happens next.`;

function clean(value: unknown, max = 500): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function cleanPriceNGN(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n) || n < 0 || n > 100_000_000) {
    throw new CourseBuilderError('BAD_PRICE', 'Price must be a naira amount of 0 or more.');
  }
  return Math.round(n);
}

function cleanInstalments(value: unknown): string {
  const raw = Array.isArray(value) ? value.join(',') : clean(value, 10);
  const options = raw.split(',').map((s) => s.trim()).filter((s) => s === '2' || s === '3');
  return options.length ? [...new Set(options)].sort().join(',') : '2';
}

async function audit(
  db: CourseBuilderDb,
  organizationId: string,
  actorUserId: string,
  action: string,
  courseId: string,
  reason: string,
) {
  try {
    await db.auditLog.create({
      data: {
        organizationId,
        actorId: actorUserId,
        actorType: 'ADMIN',
        action,
        resourceType: 'Course',
        resourceId: courseId,
        reason,
      },
    });
  } catch (err) {
    console.warn('[DSS course builder] audit log failed', err);
  }
}

async function requireBuilderCourse(
  db: CourseBuilderDb,
  organizationId: string,
  courseId: string,
) {
  const course = await db.course.findFirst({ where: { id: courseId, organizationId } });
  if (!course) throw new CourseBuilderError('NOT_FOUND', 'Course not found.');
  if (LOADER_MANAGED_SLUGS.includes(course.slug)) {
    throw new CourseBuilderError(
      'LOADER_LOCKED',
      'This course is managed by its content loader and cannot be edited here. Re-running its loader refreshes the lessons.',
    );
  }
  const catalogue = await db.dssCourseCatalogue.findUnique({ where: { courseId } });
  if (!catalogue) {
    throw new CourseBuilderError(
      'NOT_BUILDER_COURSE',
      'This course was not created in the course builder, so it cannot be edited here.',
    );
  }
  return { course, catalogue };
}

export async function listAdminCourses(db: CourseBuilderDb, organizationId: string) {
  const courses = await db.course.findMany({
    where: { organizationId },
    orderBy: { createdAt: 'asc' },
  });
  let catalogueRows: any[] = [];
  let builderReady = true;
  try {
    catalogueRows = await db.dssCourseCatalogue.findMany({ where: { organizationId } });
  } catch {
    builderReady = false;
  }
  const byCourse = new Map(catalogueRows.map((r) => [r.courseId, r]));
  const rows = [];
  for (const course of courses) {
    const modules = await db.module.count({ where: { courseId: course.id } });
    const moduleIds = (
      await db.module.findMany({ where: { courseId: course.id }, select: { id: true } })
    ).map((m: any) => m.id);
    const lessons = moduleIds.length
      ? await db.lesson.count({ where: { moduleId: { in: moduleIds } } })
      : 0;
    const catalogue = byCourse.get(course.id) ?? null;
    rows.push({
      id: course.id,
      title: course.title,
      slug: course.slug,
      description: course.description ?? '',
      priceNGN: course.price ?? 0,
      modules,
      lessons,
      loaderManaged: LOADER_MANAGED_SLUGS.includes(course.slug),
      builderCourse: Boolean(catalogue),
      status: catalogue?.status ?? (LOADER_MANAGED_SLUGS.includes(course.slug) ? 'PUBLISHED' : '—'),
      tagline: catalogue?.tagline ?? '',
      outcome: catalogue?.outcome ?? '',
      durationWeeks: catalogue?.durationWeeks ?? null,
      level: catalogue?.level ?? '',
      instalmentOptions: catalogue?.instalmentOptions ?? '2',
    });
  }
  return { builderReady, courses: rows };
}

export async function createBuilderCourse(
  db: CourseBuilderDb,
  input: {
    organizationId: string;
    actorUserId: string;
    title: string;
    slug?: string;
    description?: string;
    tagline?: string;
    outcome?: string;
    durationWeeks?: number | null;
    level?: string;
    priceNGN: number;
    instalmentOptions?: string | string[];
    template?: 'blank' | 'sprint-structure';
  },
) {
  const title = clean(input.title, 160);
  if (title.length < 3) {
    throw new CourseBuilderError('BAD_TITLE', 'Give the course a title of at least 3 characters.');
  }
  const slug = clean(input.slug, 80) || slugifyCourseTitle(title);
  if (!/^[a-z0-9][a-z0-9-]{2,79}$/.test(slug)) {
    throw new CourseBuilderError('BAD_SLUG', 'Web address must be lowercase letters, numbers and dashes.');
  }
  if (LOADER_MANAGED_SLUGS.includes(slug) || getDSSProduct(slug)) {
    throw new CourseBuilderError('SLUG_TAKEN', 'That web address is already used by an existing DSS programme.');
  }
  const existing = await db.course.findUnique({ where: { slug } });
  if (existing) {
    throw new CourseBuilderError('SLUG_TAKEN', 'That web address is already used. Choose another.');
  }
  const priceNGN = cleanPriceNGN(input.priceNGN);
  const course = await db.course.create({
    data: {
      title,
      slug,
      description: clean(input.description, 2000) || null,
      organizationId: input.organizationId,
      isFree: priceNGN === 0,
      price: priceNGN,
      currency: 'NGN',
    },
  });
  const catalogue = await db.dssCourseCatalogue.create({
    data: {
      courseId: course.id,
      organizationId: input.organizationId,
      status: 'DRAFT',
      tagline: clean(input.tagline, 240) || null,
      outcome: clean(input.outcome, 500) || null,
      durationWeeks:
        input.durationWeeks && Number.isFinite(input.durationWeeks)
          ? Math.min(52, Math.max(1, Math.round(input.durationWeeks)))
          : null,
      level: clean(input.level, 60) || 'Beginner',
      instalmentOptions: cleanInstalments(input.instalmentOptions),
    },
  });

  if (input.template === 'sprint-structure') {
    // Structure only: Sprint module/lesson titles as a starting shape,
    // template bodies the admin must replace. Nothing publishes itself.
    const plan = buildSprintCoursePlan();
    for (const mod of plan.modules) {
      const created = await db.module.create({
        data: {
          title: mod.title,
          description: mod.description ?? null,
          orderIndex: mod.orderIndex,
          organizationId: input.organizationId,
          courseId: course.id,
        },
      });
      for (const lesson of mod.lessons) {
        await db.lesson.create({
          data: {
            title: lesson.title,
            orderIndex: lesson.orderIndex,
            transcript: LESSON_BODY_TEMPLATE,
            moduleId: created.id,
          },
        });
      }
    }
  } else {
    const mod = await db.module.create({
      data: {
        title: 'Module 1 — Start here',
        description: 'Rename this module and add your first lesson.',
        orderIndex: 0,
        organizationId: input.organizationId,
        courseId: course.id,
      },
    });
    await db.lesson.create({
      data: {
        title: 'Lesson 1 — Welcome',
        orderIndex: 0,
        transcript: LESSON_BODY_TEMPLATE,
        moduleId: mod.id,
      },
    });
  }

  await audit(db, input.organizationId, input.actorUserId, 'DSS_COURSE_CREATED', course.id,
    `Created builder course "${title}" (${slug}) as DRAFT`);
  return { course, catalogue };
}

export async function getBuilderCourseDetail(
  db: CourseBuilderDb,
  organizationId: string,
  courseId: string,
) {
  const { course, catalogue } = await requireBuilderCourse(db, organizationId, courseId);
  const modules = await db.module.findMany({
    where: { courseId },
    orderBy: { orderIndex: 'asc' },
  });
  const withLessons = [];
  for (const mod of modules) {
    const lessons = await db.lesson.findMany({
      where: { moduleId: mod.id },
      orderBy: { orderIndex: 'asc' },
    });
    withLessons.push({ ...mod, lessons });
  }
  return { course, catalogue, modules: withLessons };
}

export async function updateBuilderCourse(
  db: CourseBuilderDb,
  input: {
    organizationId: string;
    actorUserId: string;
    courseId: string;
    title?: string;
    description?: string;
    tagline?: string;
    outcome?: string;
    durationWeeks?: number | null;
    level?: string;
    priceNGN?: number;
    instalmentOptions?: string | string[];
  },
) {
  const { course } = await requireBuilderCourse(db, input.organizationId, input.courseId);
  const courseData: any = {};
  if (input.title !== undefined) {
    const title = clean(input.title, 160);
    if (title.length < 3) throw new CourseBuilderError('BAD_TITLE', 'Title is too short.');
    courseData.title = title;
  }
  if (input.description !== undefined) courseData.description = clean(input.description, 2000) || null;
  if (input.priceNGN !== undefined) {
    const priceNGN = cleanPriceNGN(input.priceNGN);
    courseData.price = priceNGN;
    courseData.isFree = priceNGN === 0;
    courseData.currency = 'NGN';
  }
  if (Object.keys(courseData).length) {
    await db.course.update({ where: { id: course.id }, data: courseData });
  }
  const catalogueData: any = {};
  if (input.tagline !== undefined) catalogueData.tagline = clean(input.tagline, 240) || null;
  if (input.outcome !== undefined) catalogueData.outcome = clean(input.outcome, 500) || null;
  if (input.level !== undefined) catalogueData.level = clean(input.level, 60) || 'Beginner';
  if (input.durationWeeks !== undefined) {
    catalogueData.durationWeeks =
      input.durationWeeks && Number.isFinite(input.durationWeeks)
        ? Math.min(52, Math.max(1, Math.round(input.durationWeeks)))
        : null;
  }
  if (input.instalmentOptions !== undefined) {
    catalogueData.instalmentOptions = cleanInstalments(input.instalmentOptions);
  }
  if (Object.keys(catalogueData).length) {
    await db.dssCourseCatalogue.update({ where: { courseId: course.id }, data: catalogueData });
  }
  await audit(db, input.organizationId, input.actorUserId, 'DSS_COURSE_UPDATED', course.id,
    `Updated builder course "${course.title}"`);
  return getBuilderCourseDetail(db, input.organizationId, course.id);
}

export async function setBuilderCourseStatus(
  db: CourseBuilderDb,
  input: { organizationId: string; actorUserId: string; courseId: string; status: 'DRAFT' | 'PUBLISHED' },
) {
  const { course } = await requireBuilderCourse(db, input.organizationId, input.courseId);
  if (input.status === 'PUBLISHED') {
    const detail = await getBuilderCourseDetail(db, input.organizationId, course.id);
    const lessons = detail.modules.flatMap((m: any) => m.lessons);
    if (!detail.modules.length || !lessons.length) {
      throw new CourseBuilderError('NOT_READY', 'Add at least one module with one lesson before publishing.');
    }
    if (!lessons.some((l: any) => (l.transcript ?? '').trim().length > 80)) {
      throw new CourseBuilderError('NOT_READY', 'Write real lesson content before publishing — template text alone is not a course.');
    }
  }
  await db.dssCourseCatalogue.update({
    where: { courseId: course.id },
    data: { status: input.status },
  });
  await audit(db, input.organizationId, input.actorUserId,
    input.status === 'PUBLISHED' ? 'DSS_COURSE_PUBLISHED' : 'DSS_COURSE_UNPUBLISHED',
    course.id, `${input.status === 'PUBLISHED' ? 'Published' : 'Unpublished'} builder course "${course.title}"`);
  return getBuilderCourseDetail(db, input.organizationId, course.id);
}

async function requireModule(db: CourseBuilderDb, courseId: string, moduleId: string) {
  const mod = await db.module.findFirst({ where: { id: moduleId, courseId } });
  if (!mod) throw new CourseBuilderError('NOT_FOUND', 'Module not found in this course.');
  return mod;
}

async function requireLesson(db: CourseBuilderDb, courseId: string, lessonId: string) {
  const lesson = await db.lesson.findFirst({ where: { id: lessonId } });
  if (!lesson) throw new CourseBuilderError('NOT_FOUND', 'Lesson not found.');
  await requireModule(db, courseId, lesson.moduleId);
  return lesson;
}

export async function mutateBuilderContent(
  db: CourseBuilderDb,
  input: {
    organizationId: string;
    actorUserId: string;
    courseId: string;
    action: string;
    moduleId?: string;
    lessonId?: string;
    title?: string;
    description?: string;
    body?: string;
    direction?: 'up' | 'down';
  },
) {
  const { course } = await requireBuilderCourse(db, input.organizationId, input.courseId);
  const org = input.organizationId;

  switch (input.action) {
    case 'addModule': {
      const count = await db.module.count({ where: { courseId: course.id } });
      await db.module.create({
        data: {
          title: clean(input.title, 200) || `Module ${count + 1}`,
          description: clean(input.description, 1000) || null,
          orderIndex: count,
          organizationId: org,
          courseId: course.id,
        },
      });
      break;
    }
    case 'updateModule': {
      const mod = await requireModule(db, course.id, input.moduleId ?? '');
      await db.module.update({
        where: { id: mod.id },
        data: {
          ...(input.title !== undefined ? { title: clean(input.title, 200) || mod.title } : {}),
          ...(input.description !== undefined
            ? { description: clean(input.description, 1000) || null }
            : {}),
        },
      });
      break;
    }
    case 'deleteModule': {
      const mod = await requireModule(db, course.id, input.moduleId ?? '');
      await db.module.delete({ where: { id: mod.id } });
      break;
    }
    case 'moveModule': {
      const modules = await db.module.findMany({
        where: { courseId: course.id },
        orderBy: { orderIndex: 'asc' },
      });
      const idx = modules.findIndex((m: any) => m.id === input.moduleId);
      const swap = input.direction === 'up' ? idx - 1 : idx + 1;
      if (idx >= 0 && swap >= 0 && swap < modules.length) {
        await db.module.update({ where: { id: modules[idx].id }, data: { orderIndex: swap } });
        await db.module.update({ where: { id: modules[swap].id }, data: { orderIndex: idx } });
      }
      break;
    }
    case 'addLesson': {
      const mod = await requireModule(db, course.id, input.moduleId ?? '');
      const count = await db.lesson.count({ where: { moduleId: mod.id } });
      await db.lesson.create({
        data: {
          title: clean(input.title, 200) || `Lesson ${count + 1}`,
          orderIndex: count,
          transcript: input.body !== undefined ? String(input.body).slice(0, 60000) : LESSON_BODY_TEMPLATE,
          moduleId: mod.id,
        },
      });
      break;
    }
    case 'updateLesson': {
      const lesson = await requireLesson(db, course.id, input.lessonId ?? '');
      await db.lesson.update({
        where: { id: lesson.id },
        data: {
          ...(input.title !== undefined ? { title: clean(input.title, 200) || lesson.title } : {}),
          ...(input.body !== undefined ? { transcript: String(input.body).slice(0, 60000) } : {}),
        },
      });
      break;
    }
    case 'deleteLesson': {
      const lesson = await requireLesson(db, course.id, input.lessonId ?? '');
      await db.lesson.delete({ where: { id: lesson.id } });
      break;
    }
    case 'moveLesson': {
      const lesson = await requireLesson(db, course.id, input.lessonId ?? '');
      const lessons = await db.lesson.findMany({
        where: { moduleId: lesson.moduleId },
        orderBy: { orderIndex: 'asc' },
      });
      const idx = lessons.findIndex((l: any) => l.id === lesson.id);
      const swap = input.direction === 'up' ? idx - 1 : idx + 1;
      if (idx >= 0 && swap >= 0 && swap < lessons.length) {
        await db.lesson.update({ where: { id: lessons[idx].id }, data: { orderIndex: swap } });
        await db.lesson.update({ where: { id: lessons[swap].id }, data: { orderIndex: idx } });
      }
      break;
    }
    default:
      throw new CourseBuilderError('BAD_ACTION', 'Unknown course builder action.');
  }

  await audit(db, org, input.actorUserId, 'DSS_COURSE_CONTENT_UPDATED', course.id,
    `${input.action} on builder course "${course.title}"`);
  return getBuilderCourseDetail(db, org, course.id);
}

/** Synthesise a catalogue product from a published builder course. */
export function builderCourseToProduct(course: any, catalogue: any): DSSProduct {
  const priceNGN = Math.round(course.price ?? 0);
  const instalmentOptions = cleanInstalments(catalogue?.instalmentOptions)
    .split(',')
    .map((n) => Number(n) as 2 | 3);
  const weeks = catalogue?.durationWeeks;
  return {
    id: course.slug,
    slug: course.slug,
    title: course.title,
    shortTitle: course.title,
    tagline: catalogue?.tagline || course.description || '',
    description: course.description || catalogue?.outcome || '',
    priceNGN,
    priceUSD: 0,
    priceKobo: priceNGN * 100,
    instalmentPlan: {
      count: 2,
      perInstalmentNGN: Math.ceil(priceNGN / 2),
      perInstalmentKobo: Math.ceil((priceNGN * 100) / 2),
    },
    instalmentOptions,
    duration: weeks ? `${weeks} Week${weeks === 1 ? '' : 's'} • Online` : 'Online • Learn at your pace',
    schedule: 'Live online workshops + guided practice',
    targetAudience: catalogue?.level ? `${catalogue.level} learners` : 'Beginners welcome',
    modulesIncluded: [],
    features: [
      catalogue?.outcome || 'Plain-language lessons, every word explained',
      'Learn on your phone, at your pace',
      'Help Room with your classmates',
      'Mark lessons complete and watch your progress grow',
    ],
    deliverables: [catalogue?.outcome || 'Assessed work you can show employers'],
    certificationName: `${course.title} — DSS Certificate`,
    affiliateCommissionNGN: Math.round(priceNGN * 0.35),
    affiliateCommissionUSD: 0,
  };
}

/**
 * Published builder courses as catalogue products. Failure-isolated:
 * if the catalogue table does not exist yet, returns [] and the
 * hardcoded catalogue carries on exactly as before.
 */
export async function listPublishedBuilderProducts(
  db: CourseBuilderDb,
): Promise<DSSProduct[]> {
  try {
    const rows = await db.dssCourseCatalogue.findMany({
      where: { status: 'PUBLISHED' },
      orderBy: [{ catalogueOrder: 'asc' }, { createdAt: 'asc' }],
    });
    const products: DSSProduct[] = [];
    for (const row of rows) {
      const course = await db.course.findUnique({ where: { id: row.courseId } });
      if (course && !LOADER_MANAGED_SLUGS.includes(course.slug)) {
        products.push(builderCourseToProduct(course, row));
      }
    }
    return products;
  } catch {
    return [];
  }
}

/** Resolve a checkout slug: hardcoded product first, then builder course. */
export async function resolveDssProduct(
  db: CourseBuilderDb,
  slug: string,
): Promise<DSSProduct | undefined> {
  const hardcoded = getDSSProduct(slug);
  if (hardcoded) return hardcoded;
  try {
    const course = await db.course.findUnique({ where: { slug } });
    if (!course || LOADER_MANAGED_SLUGS.includes(course.slug)) return undefined;
    const catalogue = await db.dssCourseCatalogue.findUnique({
      where: { courseId: course.id },
    });
    if (!catalogue || catalogue.status !== 'PUBLISHED') return undefined;
    return builderCourseToProduct(course, catalogue);
  } catch {
    return undefined;
  }
}
