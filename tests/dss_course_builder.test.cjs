/**
 * DSS course builder (Emmanuel, 11 Dec 2026): "make it possible to add
 * more relevant courses later" — create/publish/enrol a generic course
 * with no code change; loader courses stay locked.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('tsx/cjs');
const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const {
  createBuilderCourse,
  setBuilderCourseStatus,
  mutateBuilderContent,
  listPublishedBuilderProducts,
  resolveDssProduct,
  slugifyCourseTitle,
  CourseBuilderError,
} = require('../src/lib/dss/course-builder.ts');
const { activatePaidEnrolment } = require('../src/lib/dss/paid-enrolment.ts');

let seq = 0;
const id = (p) => `${p}-${++seq}`;

function fakeDb() {
  const store = {
    courses: [], catalogues: [], modules: [], lessons: [], audits: [],
    users: [{ id: 'user-1', email: 'ada@example.com' }],
    profiles: [], cohorts: [], enrollments: [],
  };
  const match = (row, where = {}) =>
    Object.entries(where).every(([k, v]) => {
      if (v && typeof v === 'object' && 'in' in v) return v.in.includes(row[k]);
      return row[k] === v;
    });
  const table = (rows) => ({
    findMany: async ({ where = {}, orderBy } = {}) => {
      let out = rows.filter((r) => match(r, where));
      if (orderBy && !Array.isArray(orderBy) && orderBy.orderIndex) {
        out = out.sort((a, b) => a.orderIndex - b.orderIndex);
      }
      return out;
    },
    findUnique: async ({ where }) => {
      if (where.studentId_cohortId) {
        return rows.find(
          (r) => r.studentId === where.studentId_cohortId.studentId &&
            r.cohortId === where.studentId_cohortId.cohortId,
        ) ?? null;
      }
      return rows.find((r) => match(r, where)) ?? null;
    },
    findFirst: async ({ where = {} } = {}) => rows.find((r) => match(r, where)) ?? null,
    create: async ({ data }) => {
      const row = { id: id('row'), createdAt: new Date(), ...data };
      rows.push(row);
      return row;
    },
    update: async ({ where, data }) => {
      const row = rows.find((r) => match(r, where));
      Object.assign(row, data);
      return row;
    },
    delete: async ({ where }) => {
      const i = rows.findIndex((r) => match(r, where));
      return rows.splice(i, 1)[0];
    },
    count: async ({ where = {} } = {}) => rows.filter((r) => match(r, where)).length,
  });
  return {
    store,
    course: table(store.courses),
    dssCourseCatalogue: table(store.catalogues),
    module: table(store.modules),
    lesson: table(store.lessons),
    auditLog: { create: async ({ data }) => store.audits.push(data) },
    user: table(store.users),
    studentProfile: table(store.profiles),
    cohort: table(store.cohorts),
    enrollment: table(store.enrollments),
    organization: { findFirst: async () => ({ id: 'org-1' }) },
    modulePrerequisite: table([]),
  };
}

const base = { organizationId: 'org-1', actorUserId: 'admin-1' };

test('admin creates a draft course, publishes it, it joins the catalogue', async () => {
  const db = fakeDb();
  const { course, catalogue } = await createBuilderCourse(db, {
    ...base,
    title: 'Customer Support for Remote Jobs',
    outcome: 'Handle customer chats professionally',
    durationWeeks: 4,
    priceNGN: 60000,
    instalmentOptions: '2,3',
  });
  assert.equal(course.slug, 'dss-customer-support-for-remote-jobs');
  assert.equal(catalogue.status, 'DRAFT');
  assert.equal((await listPublishedBuilderProducts(db)).length, 0, 'draft not in catalogue');
  assert.equal(await resolveDssProduct(db, course.slug), undefined, 'draft not checkout-able');

  await mutateBuilderContent(db, {
    ...base, courseId: course.id, action: 'updateLesson',
    lessonId: db.store.lessons[0].id,
    title: 'Welcome to support',
    body: '### What you will be able to do\nAnswer customers calmly and clearly, every time, on chat and email.\n\n### Next step\nPractise one reply today.',
  });
  const detail = await setBuilderCourseStatus(db, { ...base, courseId: course.id, status: 'PUBLISHED' });
  assert.equal(detail.catalogue.status, 'PUBLISHED');

  const products = await listPublishedBuilderProducts(db);
  assert.equal(products.length, 1);
  assert.equal(products[0].priceNGN, 60000);
  assert.deepEqual(products[0].instalmentOptions, [2, 3]);
  const resolved = await resolveDssProduct(db, course.slug);
  assert.equal(resolved.title, 'Customer Support for Remote Jobs');
  assert.ok(db.store.audits.some((a) => a.action === 'DSS_COURSE_PUBLISHED'));
});

test('paid enrolment activates generically for a published builder course', async () => {
  const db = fakeDb();
  const { course } = await createBuilderCourse(db, {
    ...base, title: 'Virtual Assistant Pro', priceNGN: 50000,
  });
  await mutateBuilderContent(db, {
    ...base, courseId: course.id, action: 'updateLesson',
    lessonId: db.store.lessons[0].id,
    body: '### What you will be able to do\nRun an executive inbox and calendar without dropping a ball.\n\n### Next step\nSet up your workspace.',
  });
  await setBuilderCourseStatus(db, { ...base, courseId: course.id, status: 'PUBLISHED' });

  const result = await activatePaidEnrolment(db, {
    email: 'ada@example.com',
    productSlug: course.slug,
    reference: 'PAY-TEST-1',
    amountKobo: 5000000,
    metadata: { productSlug: course.slug, payableNGN: 50000 },
  });
  assert.equal(result.activated, true);
  assert.equal(db.store.enrollments.length, 1);
  assert.equal(db.store.enrollments[0].courseId, course.id);
  assert.match(db.store.cohorts[0].name, /Virtual Assistant Pro — Open Cohort/);

  // Idempotent on webhook retry.
  const again = await activatePaidEnrolment(db, {
    email: 'ada@example.com', productSlug: course.slug,
    reference: 'PAY-TEST-1', amountKobo: 5000000,
    metadata: { productSlug: course.slug, payableNGN: 50000 },
  });
  assert.equal(again.activated, true);
  assert.equal(again.created, false);
  assert.equal(db.store.enrollments.length, 1);
});

test('draft builder course never activates; unknown product refused', async () => {
  const db = fakeDb();
  const { course } = await createBuilderCourse(db, {
    ...base, title: 'AI Tools for Sales', priceNGN: 40000,
  });
  const draft = await activatePaidEnrolment(db, {
    email: 'ada@example.com', productSlug: course.slug,
    reference: 'PAY-2', amountKobo: 4000000,
    metadata: { productSlug: course.slug, payableNGN: 40000 },
  });
  assert.deepEqual(draft, { activated: false, reason: 'UNKNOWN_PRODUCT' });
});

test('loader courses are locked and slug collisions refused', async () => {
  const db = fakeDb();
  db.store.courses.push({
    id: 'sprint-1', title: 'Sprint', slug: 'dss-remote-sales-sprint',
    organizationId: 'org-1', price: 100000,
  });
  await assert.rejects(
    () => mutateBuilderContent(db, { ...base, courseId: 'sprint-1', action: 'addModule' }),
    (err) => err instanceof CourseBuilderError && err.code === 'LOADER_LOCKED',
  );
  await assert.rejects(
    () => createBuilderCourse(db, { ...base, title: 'Career Sprint', slug: 'dss-career-sprint', priceNGN: 1 }),
    (err) => err.code === 'SLUG_TAKEN',
  );
  assert.equal(slugifyCourseTitle('AI Tools for Sales!'), 'dss-ai-tools-for-sales');
});

test('sprint-structure template clones shape only, stays draft', async () => {
  const db = fakeDb();
  const { course, catalogue } = await createBuilderCourse(db, {
    ...base, title: 'Customer Support', priceNGN: 60000, template: 'sprint-structure',
  });
  assert.equal(catalogue.status, 'DRAFT');
  const { buildSprintCoursePlan } = require('../src/lib/dss/sprint-content.ts');
  const plan = buildSprintCoursePlan();
  assert.equal(db.store.modules.filter((m) => m.courseId === course.id).length, plan.modules.length);
  assert.equal(db.store.lessons.length, plan.modules.reduce((n, m) => n + m.lessons.length, 0));
  assert.ok(db.store.lessons.every((l) => l.transcript.includes('Think first')));
});

test('catalogue surfaces and admin UI are wired from data', () => {
  assert.match(read('src/app/dss/page.tsx'), /listPublishedBuilderProducts/);
  assert.match(read('src/app/api/dss/checkout/route.ts'), /resolveDssProduct/);
  assert.match(read('src/app/dss/admin/DSSAdminNav.tsx'), /\/dss\/admin\/courses/);
  const ui = read('src/app/dss/admin/courses/page.tsx');
  assert.match(ui, /Add a new course/);
  assert.match(ui, /Preview as student/);
  assert.match(ui, /How to write a lesson/);
  assert.match(read('prisma/schema.prisma'), /model DssCourseCatalogue/);
});
