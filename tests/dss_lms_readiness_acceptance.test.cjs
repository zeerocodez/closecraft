/**
 * DSS LMS readiness acceptance (11 Dec 2026) — "make the school serve
 * lessons and enrol students".
 *
 * Behavioural tests with an in-memory fake db for:
 * - the flagship content plan + loader (8 modules / 32 lessons,
 *   idempotent, adopts seed-script rows, org guard);
 * - paid enrolment activation (the webhook step that was missing:
 *   payment → ACTIVE PAID enrolment + published lessons; idempotent;
 *   amount mismatch / unknown product / missing account refuse);
 * - comp enrolment across Sprint + Flagship (bundle-level demo access);
 * plus static wiring checks (webhook calls activation, dashboard
 * empty state is honest).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('tsx/cjs');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const { buildFlagshipCoursePlan, FLAGSHIP_COURSE_SLUG } = require('../src/lib/dss/flagship-content.ts');
const { loadFlagshipCourse, getFlagshipLoadStatus } = require('../src/lib/dss/flagship-loader.ts');
const { loadSprintCourse } = require('../src/lib/dss/sprint-loader.ts');
const { SPRINT_COURSE_SLUG } = require('../src/lib/dss/sprint-content.ts');
const { activatePaidEnrolment } = require('../src/lib/dss/paid-enrolment.ts');
const { grantCompEnrolment } = require('../src/lib/dss/comp-enrolment.ts');

// ---------------------------------------------------------------------------
// In-memory fake db (same pattern as dss_phase1_learnable_acceptance).
// ---------------------------------------------------------------------------
function matches(row, where) {
  return Object.entries(where || {}).every(([key, cond]) => {
    if (cond && typeof cond === 'object' && !Array.isArray(cond) && !(cond instanceof Date)) {
      if (Array.isArray(cond.in)) return cond.in.includes(row[key]);
      return Object.entries(cond).every(([subKey, subVal]) => row[subKey] === subVal);
    }
    return row[key] === cond;
  });
}

function makeFakeDb() {
  let seq = 0;
  const nextId = (prefix) => `${prefix}_${++seq}`;
  const tables = {
    courses: [], modules: [], lessons: [], prerequisites: [],
    users: [], profiles: [], cohorts: [], enrollments: [],
    auditLogs: [], organizations: [],
  };
  const crud = (table, prefix) => ({
    findUnique: async ({ where }) => tables[table].find((r) => matches(r, where)) || null,
    findFirst: async ({ where } = {}) => tables[table].find((r) => matches(r, where)) || null,
    findMany: async ({ where } = {}) => tables[table].filter((r) => matches(r, where)),
    count: async ({ where } = {}) => tables[table].filter((r) => matches(r, where)).length,
    create: async ({ data }) => {
      const row = { id: nextId(prefix), ...data };
      tables[table].push(row);
      return row;
    },
    update: async ({ where, data }) => {
      const row = tables[table].find((r) => matches(r, where));
      if (!row) throw new Error('record not found');
      Object.assign(row, data);
      return row;
    },
  });
  const db = {
    course: crud('courses', 'course'),
    module: crud('modules', 'module'),
    lesson: crud('lessons', 'lesson'),
    modulePrerequisite: crud('prerequisites', 'prereq'),
    user: crud('users', 'user'),
    studentProfile: crud('profiles', 'profile'),
    cohort: crud('cohorts', 'cohort'),
    enrollment: crud('enrollments', 'enrollment'),
    auditLog: crud('auditLogs', 'audit'),
    organization: crud('organizations', 'org'),
  };
  return { db, tables };
}

const ORG = 'org_home';
const ADMIN = 'user_admin';

// ---------------------------------------------------------------------------
// Flagship plan + loader
// ---------------------------------------------------------------------------
test('flagship plan: 8 modules, 32 lessons, bundle price, week order', () => {
  const plan = buildFlagshipCoursePlan();
  assert.equal(plan.slug, FLAGSHIP_COURSE_SLUG);
  assert.equal(plan.modules.length, 8);
  assert.equal(plan.modules.reduce((a, m) => a + m.lessons.length, 0), 32);
  assert.equal(plan.priceNGN, 150000);
  plan.modules.forEach((m, i) => {
    assert.equal(m.orderIndex, i);
    assert.ok(m.title.startsWith(`Week ${i + 1}:`));
    m.lessons.forEach((l, j) => assert.equal(l.orderIndex, j));
  });
});

test('flagship loader publishes once, then refreshes without duplicates', async () => {
  const { db, tables } = makeFakeDb();
  const first = await loadFlagshipCourse(db, { organizationId: ORG, actorUserId: ADMIN });
  assert.deepEqual(first.created, { courses: 1, modules: 8, lessons: 32, prerequisites: 7 });
  const second = await loadFlagshipCourse(db, { organizationId: ORG, actorUserId: ADMIN });
  assert.deepEqual(second.created, { courses: 0, modules: 0, lessons: 0, prerequisites: 0 });
  assert.equal(tables.courses.length, 1);
  assert.equal(tables.modules.length, 8);
  assert.equal(tables.lessons.length, 32);
  const status = await getFlagshipLoadStatus(db, ORG);
  assert.equal(status.loaded, true);
});

test('flagship loader adopts seed-script rows instead of duplicating', async () => {
  const { db, tables } = makeFakeDb();
  // Simulate scripts/seed_lms.ts output: stale price, orderIndex 1-8.
  const course = await db.course.create({
    data: { slug: FLAGSHIP_COURSE_SLUG, title: 'Digital Sales School', price: 80000, currency: 'NGN', organizationId: ORG },
  });
  const plan = buildFlagshipCoursePlan();
  for (const m of plan.modules) {
    const mod = await db.module.create({
      data: { title: m.title, description: m.description, orderIndex: m.weekNumber, organizationId: ORG, courseId: course.id },
    });
    for (const l of m.lessons) {
      await db.lesson.create({
        data: { title: l.title, orderIndex: l.orderIndex + 1, moduleId: mod.id, contentUrl: '/lessons/1' },
      });
    }
  }
  const summary = await loadFlagshipCourse(db, { organizationId: ORG, actorUserId: ADMIN });
  assert.equal(summary.created.courses, 0);
  assert.equal(summary.created.modules, 0);
  assert.equal(summary.created.lessons, 0);
  assert.equal(tables.modules.length, 8);
  assert.equal(tables.lessons.length, 32);
  assert.equal(tables.courses[0].price, 150000, 'stale seed price refreshed');
  assert.deepEqual(
    tables.modules.map((m) => m.orderIndex).sort((a, b) => a - b),
    [0, 1, 2, 3, 4, 5, 6, 7],
    'orderIndex normalised to 0-based',
  );
});

test('flagship loader refuses another organisation\u2019s course', async () => {
  const { db } = makeFakeDb();
  await loadFlagshipCourse(db, { organizationId: ORG, actorUserId: ADMIN });
  await assert.rejects(
    loadFlagshipCourse(db, { organizationId: 'org_other', actorUserId: ADMIN }),
    (err) => err.code === 'COURSE_SLUG_OTHER_ORG',
  );
});

// ---------------------------------------------------------------------------
// Paid enrolment activation
// ---------------------------------------------------------------------------
async function seedStudent(tables, email = 'student@example.com') {
  tables.organizations.push({ id: ORG, name: 'Zeerocodes' });
  tables.users.push({ id: 'user_student', email });
}

test('paid bundle charge activates enrolment and publishes lessons', async () => {
  const { db, tables } = makeFakeDb();
  await seedStudent(tables);
  const result = await activatePaidEnrolment(db, {
    email: 'student@example.com',
    productSlug: 'dss-both-routes',
    reference: 'DSS-ORD-1',
    amountKobo: 15000000,
    metadata: { productSlug: 'dss-both-routes', payableNGN: 150000 },
  });
  assert.equal(result.activated, true);
  assert.equal(result.created, true);
  assert.equal(tables.enrollments.length, 1);
  assert.equal(tables.enrollments[0].source, 'PAID');
  assert.equal(tables.enrollments[0].status, 'ACTIVE');
  assert.equal(tables.modules.length, 8, 'flagship lessons published by activation');
  assert.equal(tables.lessons.length, 32);
  assert.equal(tables.auditLogs.length, 1);
  assert.equal(tables.auditLogs[0].action, 'DSS_PAID_ENROLMENT_ACTIVATED');

  // Webhook retry / instalment 2: idempotent, no duplicate enrolment.
  const again = await activatePaidEnrolment(db, {
    email: 'student@example.com',
    productSlug: 'dss-both-routes',
    reference: 'DSS-ORD-1',
    amountKobo: 15000000,
    metadata: { productSlug: 'dss-both-routes', payableNGN: 150000 },
  });
  assert.equal(again.activated, true);
  assert.equal(again.created, false);
  assert.equal(tables.enrollments.length, 1);
});

test('instalment 1 charge activates at the instalment amount', async () => {
  const { db, tables } = makeFakeDb();
  await seedStudent(tables);
  const result = await activatePaidEnrolment(db, {
    email: 'student@example.com',
    productSlug: 'dss-closers-route',
    reference: 'DSS-ORD-2',
    amountKobo: 5000000,
    metadata: {
      productSlug: 'dss-closers-route',
      payableNGN: 100000,
      instalmentAmountKobo: 5000000,
    },
  });
  assert.equal(result.activated, true);
  assert.equal(tables.enrollments[0].source, 'PAID');
});

test('amount mismatch and unknown product refuse; missing account is created self-serve', async () => {
  const { db, tables } = makeFakeDb();
  await seedStudent(tables);
  const mismatch = await activatePaidEnrolment(db, {
    email: 'student@example.com',
    productSlug: 'dss-both-routes',
    reference: 'DSS-ORD-3',
    amountKobo: 100,
    metadata: { payableNGN: 150000 },
  });
  assert.deepEqual(mismatch, { activated: false, reason: 'AMOUNT_MISMATCH' });

  const unknown = await activatePaidEnrolment(db, {
    email: 'student@example.com',
    productSlug: 'dss-nope',
    reference: 'DSS-ORD-4',
    amountKobo: 15000000,
    metadata: {},
  });
  assert.deepEqual(unknown, { activated: false, reason: 'UNKNOWN_PRODUCT' });

  assert.equal(tables.enrollments.length, 0, 'no enrolment on refusal');
  // Self-serve checkout (11 Dec 2026): paying before registering
  // creates the account for the paying email and enrols immediately.
  const noUser = await activatePaidEnrolment(db, {
    email: 'ghost@example.com',
    productSlug: 'dss-both-routes',
    reference: 'DSS-ORD-5',
    amountKobo: 15000000,
    metadata: { payableNGN: 150000, learnerName: 'Ghost Buyer' },
  });
  assert.equal(noUser.activated, true);
  assert.equal(noUser.accountCreated, true);
  assert.equal(tables.users.filter((u) => u.email === 'ghost@example.com').length, 1);
  assert.equal(tables.enrollments.length, 1);
});

// ---------------------------------------------------------------------------
// Comp enrolment: bundle-level (Sprint + Flagship)
// ---------------------------------------------------------------------------
test('comp grant across Sprint + Flagship gives bundle-level access', async () => {
  const { db, tables } = makeFakeDb();
  tables.users.push({ id: 'user_founder', email: 'support@eduvistar.com' });
  await loadSprintCourse(db, { organizationId: ORG, actorUserId: ADMIN });
  await loadFlagshipCourse(db, { organizationId: ORG, actorUserId: ADMIN });

  for (const courseSlug of [SPRINT_COURSE_SLUG, FLAGSHIP_COURSE_SLUG]) {
    const result = await grantCompEnrolment(db, {
      organizationId: ORG,
      actorUserId: ADMIN,
      actorRole: 'ADMIN',
      studentEmail: 'support@eduvistar.com',
      reason: 'Founder demo enrolment — student zero',
      courseSlug,
    });
    assert.equal(result.created, true);
  }
  assert.equal(tables.enrollments.length, 2);
  assert.ok(tables.enrollments.every((e) => e.source === 'COMP' && e.status === 'ACTIVE'));
  assert.notEqual(
    tables.enrollments[0].cohortId,
    tables.enrollments[1].cohortId,
    'separate cohorts satisfy the (student, cohort) uniqueness',
  );
});

// ---------------------------------------------------------------------------
// Static wiring
// ---------------------------------------------------------------------------
test('webhook activates paid enrolment; dashboard empty state is honest', () => {
  const webhook = read('src/app/api/webhooks/paystack/route.ts');
  assert.ok(webhook.includes('activatePaidEnrolment'), 'webhook calls activation');
  const dashboard = read('src/app/dss/(trainee)/dashboard/page.tsx');
  assert.ok(dashboard.includes('Your lessons are being prepared'), 'honest empty state');
  assert.ok(dashboard.includes('totalLessons === 0'), 'empty state gated on zero lessons');
  assert.ok(!dashboard.includes("'Sprint Cohort Active'"), 'no fake cohort pill');
  const adminPage = read('src/app/dss/admin/page.tsx');
  assert.ok(adminPage.includes('FlagshipLoaderPanel'), 'flagship loader in admin');
});
