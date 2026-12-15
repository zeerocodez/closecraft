/**
 * DSS Starter enrolment acceptance (15 Dec 2026).
 *
 * Starter gets the same treatment as Sprint/Flagship: a real course
 * (1 module / 7 lessons) published by an idempotent loader, enrolment
 * on every rail (Bachs, Paystack via activatePaidEnrolment, external
 * claim), access scoped to actual enrolments, beginner AI drills
 * scoped to Starter, and the ₦20,000 credit only after full payment.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('tsx/cjs');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const { buildStarterCoursePlan, STARTER_COURSE_SLUG } = require('../src/lib/dss/starter-content.ts');
const { loadStarterCourse, getStarterLoadStatus } = require('../src/lib/dss/starter-loader.ts');
const { activatePaidEnrolment, DSS_PRODUCT_COURSE_SLUGS } = require('../src/lib/dss/paid-enrolment.ts');
const { starterCreditDueForPayment, grantStarterCredit } = require('../src/lib/dss/starter-credit.ts');
const { fulfilDssBachsInvoice } = require('../src/lib/dss/bachs-tuition.ts');
const {
  canAccessCourse,
  scenarioAccessForSlugs,
  filterScenariosForSlugs,
} = require('../src/lib/dss/course-access.ts');
const { getStarterTeachStatus, getTeachStatus } = require('../src/lib/dss/teach-first.ts');
const { DSS_STARTER_SCENARIOS, STARTER_SCENARIO_SLUGS } = require('../src/lib/practice/starter-scenarios.ts');
const { parseLesson } = require('../src/lib/dss/lesson-parse.ts');

function matches(row, where) {
  return Object.entries(where || {}).every(([key, cond]) => {
    if (cond && typeof cond === 'object' && !Array.isArray(cond) && !(cond instanceof Date)) {
      if (Array.isArray(cond.in)) return cond.in.includes(row[key]);
      if (cond.not !== undefined) return row[key] !== cond.not;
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
    auditLogs: [], organizations: [], credits: [], claimTokens: [],
    organizationMembers: [],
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
    updateMany: async ({ where, data }) => {
      const rows = tables[table].filter((r) => matches(r, where));
      rows.forEach((r) => Object.assign(r, data));
      return { count: rows.length };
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
    dssStarterCredit: crud('credits', 'credit'),
    dssClaimToken: crud('claimTokens', 'token'),
    organizationMember: crud('organizationMembers', 'member'),
  };
  // studentProfile lookups in access helpers include enrollments.
  const profileFindFirst = db.studentProfile.findFirst;
  db.studentProfile.findFirst = async (args = {}) => {
    const profile = await profileFindFirst(args);
    if (profile && args.include?.enrollments) {
      return { ...profile, enrollments: tables.enrollments.filter((e) => e.studentId === profile.id) };
    }
    return profile;
  };
  const moduleFindMany = db.module.findMany;
  db.module.findMany = async (args = {}) => {
    const rows = await moduleFindMany(args);
    if (args.include?.lessons) {
      return rows.map((m) => ({
        ...m,
        lessons: tables.lessons
          .filter((l) => l.moduleId === m.id)
          .sort((a, b) => a.orderIndex - b.orderIndex),
      }));
    }
    return rows;
  };
  return { db, tables };
}

const ORG = 'org_home';

// --- Content plan -----------------------------------------------------------

test('starter plan: 1 module, 7 lessons, ₦20,000, slug is the product slug', () => {
  const plan = buildStarterCoursePlan();
  assert.equal(plan.slug, 'dss-starter');
  assert.equal(STARTER_COURSE_SLUG, 'dss-starter');
  assert.equal(plan.priceNGN, 20000);
  assert.equal(plan.modules.length, 1);
  assert.equal(plan.modules[0].lessons.length, 7);
  assert.deepEqual(
    plan.modules[0].lessons.map((l) => l.title),
    [
      'The remote sales map',
      'What buyers actually respond to',
      'Your first outreach',
      'Qualification basics',
      'Follow-up discipline',
      'First AI practice conversations',
      'Your next-step plan',
    ],
  );
});

test('every starter lesson teaches, practises and checks; honest limits stated', () => {
  const plan = buildStarterCoursePlan();
  for (const lesson of plan.modules[0].lessons) {
    const body = lesson.transcript;
    assert.ok(body.length > 2500, `${lesson.title} has a full body`);
    assert.match(body, /### What you will be able to do/);
    assert.match(body, /### Learn/);
    assert.match(body, /### Practice now/);
    assert.match(body, /### Quick check/);
    assert.equal((body.match(/^Answer:/gm) || []).length, 3, `${lesson.title} 3 explained answers`);
    assert.doesNotMatch(body, /we guarantee|guarantees a job|earn ₦|millionaire/i);
    const sections = parseLesson(body);
    assert.ok(sections.some((s) => s.kind === 'quickcheck' && s.items.length === 3), `${lesson.title} quick check parses`);
    assert.ok(sections.some((s) => s.kind === 'practice'), `${lesson.title} practice parses`);
  }
  const [l1, , , , , l6, l7] = plan.modules[0].lessons.map((l) => l.transcript);
  assert.match(l1, /does not include a mentor, a live clinic, a certificate, or career support/);
  assert.match(l6, /The warm lead/);
  assert.match(l6, /Send me details/);
  assert.match(l6, /The quiet lead/);
  assert.match(l6, /no pass or fail|no pass mark/i);
  assert.match(l7, /₦150,000/);
  assert.match(l7, /₦20,000/);
  assert.match(l7, /once your Starter fee is fully paid|once fully paid/);
  assert.match(l7, /no mentor, no live clinic, no certificate, no career support/i);
});

// --- Loader -----------------------------------------------------------------

test('starter loader publishes once, refreshes without duplicates, org guard', async () => {
  const { db, tables } = makeFakeDb();
  const first = await loadStarterCourse(db, { organizationId: ORG, actorUserId: 'admin1' });
  assert.deepEqual(first.created, { courses: 1, modules: 1, lessons: 7, prerequisites: 0 });
  const second = await loadStarterCourse(db, { organizationId: ORG, actorUserId: 'admin1' });
  assert.deepEqual(second.created, { courses: 0, modules: 0, lessons: 0, prerequisites: 0 });
  assert.equal(tables.courses.length, 1);
  assert.equal(tables.lessons.length, 7);
  const status = await getStarterLoadStatus(db, ORG);
  assert.equal(status.loaded, true);
  await assert.rejects(
    loadStarterCourse(db, { organizationId: 'org_other', actorUserId: 'admin1' }),
    (err) => err.code === 'COURSE_SLUG_OTHER_ORG',
  );
  await assert.rejects(
    loadStarterCourse(db, { organizationId: '', actorUserId: 'admin1' }),
    (err) => err.code === 'ORG_REQUIRED',
  );
});

// --- Paid enrolment ---------------------------------------------------------

test('paid starter charge enrols into the Starter course and publishes lessons', async () => {
  const { db, tables } = makeFakeDb();
  tables.organizations.push({ id: ORG, name: 'Zeerocodes' });
  assert.equal(DSS_PRODUCT_COURSE_SLUGS['dss-starter'], 'dss-starter');
  const result = await activatePaidEnrolment(db, {
    email: 'beginner@example.com',
    productSlug: 'dss-starter',
    reference: 'DSS-ORD-1',
    amountKobo: 2000000,
    metadata: { productSlug: 'dss-starter', payableNGN: 20000, learnerName: 'Beginner' },
  });
  assert.equal(result.activated, true);
  assert.equal(result.created, true);
  assert.equal(result.accountCreated, true, 'self-serve account created for claim link');
  assert.ok(result.claimToken);
  assert.equal(tables.courses.length, 1);
  assert.equal(tables.courses[0].slug, 'dss-starter');
  assert.equal(tables.lessons.length, 7);
  assert.equal(tables.enrollments.length, 1);
  assert.equal(tables.enrollments[0].status, 'ACTIVE');
  assert.equal(tables.enrollments[0].source, 'PAID');
  assert.equal(tables.enrollments[0].courseId, tables.courses[0].id);
  assert.equal(result.placement, null, 'Starter is self-paced: no cohort/pod placement');

  // Webhook retry / instalment 2: idempotent, no duplicate enrolment.
  const retry = await activatePaidEnrolment(db, {
    email: 'beginner@example.com',
    productSlug: 'dss-starter',
    reference: 'DSS-ORD-1',
    amountKobo: 2000000,
    metadata: { productSlug: 'dss-starter', payableNGN: 20000 },
  });
  assert.equal(retry.activated, true);
  assert.equal(retry.created, false);
  assert.equal(tables.enrollments.length, 1);
});

test('starter instalment 1 enrols at the instalment amount', async () => {
  const { db, tables } = makeFakeDb();
  tables.organizations.push({ id: ORG, name: 'Zeerocodes' });
  const result = await activatePaidEnrolment(db, {
    email: 'split@example.com',
    productSlug: 'dss-starter',
    reference: 'DSS-ORD-2',
    amountKobo: 1000000,
    metadata: {
      productSlug: 'dss-starter', payableNGN: 20000,
      instalmentNumber: 1, instalmentCount: 2, instalmentAmountKobo: 1000000,
    },
  });
  assert.equal(result.activated, true);
  assert.equal(tables.enrollments[0].status, 'ACTIVE');
});

// --- Credit timing ----------------------------------------------------------

test('credit due only on full payment: full, instalment 1, final instalment', () => {
  assert.deepEqual(
    starterCreditDueForPayment({ paymentPlan: 'FULL', orderReference: 'ORD-1' }),
    { due: true, sourceOrderReference: 'ORD-1' },
  );
  assert.equal(
    starterCreditDueForPayment({
      paymentPlan: 'INSTALMENTS_2', orderReference: 'ORD-1',
      instalmentNumber: 1, instalmentCount: 2,
    }).due,
    false,
    'instalment 1 earns no credit',
  );
  assert.deepEqual(
    starterCreditDueForPayment({
      paymentPlan: 'INSTALMENTS_2', orderReference: 'ORD-BALANCE',
      firstOrderReference: 'ORD-1', instalmentNumber: 2, instalmentCount: 2,
    }),
    { due: true, sourceOrderReference: 'ORD-1' },
    'final instalment grants, keyed on the original purchase',
  );
  assert.equal(
    starterCreditDueForPayment({ paymentPlan: 'INSTALMENTS_2', orderReference: 'ORD-1' }).due,
    false,
    'ambiguous instalment metadata never grants',
  );
});

test('grantStarterCredit is idempotent per purchase reference', async () => {
  const { db, tables } = makeFakeDb();
  const a = await grantStarterCredit(db, { learnerEmail: 'a@example.com', sourceOrderReference: 'ORD-1' });
  const b = await grantStarterCredit(db, { learnerEmail: 'a@example.com', sourceOrderReference: 'ORD-1' });
  assert.equal(a.id, b.id);
  assert.equal(tables.credits.length, 1);
  assert.equal(tables.credits[0].amountKobo, 2000000);
});

// --- Bachs rail -------------------------------------------------------------

function bachsInvoice(meta, amount) {
  return {
    type: 'DSS_TUITION',
    currency: meta.currency,
    amount,
    customerEmail: meta.learnerEmail,
    metadata: meta,
  };
}

function bachsDeps(calls) {
  return {
    activate: async (input) => { calls.activate.push(input); return { activated: true, created: true, enrollmentId: 'enroll_1' }; },
    confirmScholarship: async () => {},
    confirmStarterCredit: async (i) => calls.confirm.push(i),
    grantStarterCredit: async (i) => calls.grant.push(i),
    markTuitionPlanFirstPaid: async (r) => calls.plan.push(r),
    sendClaim: async () => {},
    sendPlacement: async () => {},
  };
}

test('bachs starter instalment 1 enrols without credit; full payment grants', async () => {
  const base = {
    product: 'DSS', entity: 'Zeerocodes Automation Limited', currency: 'NGN',
    productSlug: 'dss-starter', programmeName: 'DSS Starter',
    learnerEmail: 'diaspora@example.com', learnerName: 'Diaspora',
    scholarshipAwardId: null, payableNGN: 20000,
  };
  // Instalment 1 of 2 (₦10,000).
  let calls = { activate: [], grant: [], confirm: [], plan: [] };
  let result = await fulfilDssBachsInvoice(
    bachsInvoice({
      ...base, reference: 'DSS-NGN-1', orderReference: 'DSS-NGN-1',
      paymentPlan: 'INSTALMENTS_2', instalmentNumber: 1, instalmentCount: 2,
      instalmentAmountKobo: 1000000, totalPayableKobo: 2000000,
    }, 10000),
    bachsDeps(calls),
  );
  assert.equal(result.fulfilled, true, 'no more UNKNOWN_PRODUCT for Starter');
  assert.equal(calls.activate[0].productSlug, 'dss-starter');
  assert.equal(calls.grant.length, 0, 'no credit on instalment 1');

  // Full payment (₦20,000).
  calls = { activate: [], grant: [], confirm: [], plan: [] };
  result = await fulfilDssBachsInvoice(
    bachsInvoice({
      ...base, reference: 'DSS-NGN-2', orderReference: 'DSS-NGN-2', paymentPlan: 'FULL',
    }, 20000),
    bachsDeps(calls),
  );
  assert.equal(result.fulfilled, true);
  assert.equal(calls.grant.length, 1);
  assert.equal(calls.grant[0].sourceOrderReference, 'DSS-NGN-2');

  // USD full payment ($20).
  calls = { activate: [], grant: [], confirm: [], plan: [] };
  result = await fulfilDssBachsInvoice(
    bachsInvoice({
      ...base, currency: 'USD', reference: 'DSS-USD-1', orderReference: 'DSS-USD-1',
      paymentPlan: 'FULL', payableUSD: 20, payableNGN: undefined,
    }, 20),
    bachsDeps(calls),
  );
  assert.equal(result.fulfilled, true);
  assert.equal(calls.grant.length, 1);
});

// --- Access scoping ---------------------------------------------------------

test('scenario scoping: starter-only, sprint, unenrolled, admin', () => {
  const starterDrill = { slug: 'starter-warm-lead', workshopNumber: null };
  const workshopDrill = { slug: 'ws1-offer-accuracy-foundations', workshopNumber: 1 };
  assert.equal(scenarioAccessForSlugs(['dss-starter'], starterDrill).allowed, true);
  assert.equal(scenarioAccessForSlugs(['dss-starter'], workshopDrill).allowed, false, 'Starter-only cannot open Sprint drills');
  assert.equal(scenarioAccessForSlugs(['dss-remote-sales-sprint'], workshopDrill).allowed, true);
  assert.equal(scenarioAccessForSlugs(['dss-founding-cohort'], workshopDrill).allowed, true);
  assert.equal(scenarioAccessForSlugs(['dss-remote-sales-sprint'], starterDrill).allowed, false);
  assert.equal(scenarioAccessForSlugs([], starterDrill).allowed, false);
  assert.equal(scenarioAccessForSlugs([], workshopDrill).allowed, false);
  assert.equal(scenarioAccessForSlugs([], workshopDrill, { isAdmin: true }).allowed, true);
  assert.deepEqual(
    filterScenariosForSlugs([starterDrill, workshopDrill], ['dss-starter']).map((s) => s.slug),
    ['starter-warm-lead'],
  );
});

test('canAccessCourse follows enrolment; admin oversight preserved', async () => {
  const { db, tables } = makeFakeDb();
  tables.courses.push(
    { id: 'course_starter', slug: 'dss-starter', organizationId: ORG },
    { id: 'course_sprint', slug: 'dss-remote-sales-sprint', organizationId: ORG },
  );
  tables.users.push({ id: 'user1', email: 's@example.com', role: 'USER' }, { id: 'admin1', email: 'a@example.com', role: 'USER' });
  tables.profiles.push({ id: 'profile1', userId: 'user1', organizationId: ORG });
  tables.enrollments.push({ id: 'e1', studentId: 'profile1', courseId: 'course_starter', status: 'ACTIVE', source: 'PAID' });
  tables.organizationMembers.push({ id: 'm1', organizationId: ORG, userId: 'admin1', role: 'ADMIN' });

  assert.equal(await canAccessCourse(db, { userId: 'user1', courseId: 'course_starter', organizationId: ORG }), true);
  assert.equal(await canAccessCourse(db, { userId: 'user1', courseId: 'course_sprint', organizationId: ORG }), false, 'Starter-only cannot open Sprint course');
  assert.equal(await canAccessCourse(db, { userId: 'admin1', courseId: 'course_sprint', organizationId: ORG }), true, 'admin oversight preserved');
  assert.equal(await canAccessCourse(db, { userId: 'nobody', courseId: 'course_starter', organizationId: ORG }), false);
});

test('starter teach gate: lessons 1-5 first, enrolment required', async () => {
  const { db, tables } = makeFakeDb();
  tables.organizations.push({ id: ORG, name: 'Zeerocodes' });
  await loadStarterCourse(db, { organizationId: ORG, actorUserId: 'admin1' });
  tables.users.push({ id: 'user1', email: 's@example.com' });
  tables.profiles.push({ id: 'profile1', userId: 'user1', organizationId: ORG });
  tables.enrollments.push({
    id: 'e1', studentId: 'profile1', courseId: tables.courses[0].id, status: 'ACTIVE', source: 'PAID',
  });
  db.lessonProgress = {
    findMany: async () => tables.lessons
      .filter((l) => l.orderIndex < 3)
      .map((l) => ({ lessonId: l.id, status: 'COMPLETED' })),
  };
  const locked = await getStarterTeachStatus(db, 'user1');
  assert.equal(locked.lessonsComplete, false);
  assert.equal(locked.nextLesson.title, 'Qualification basics');

  db.lessonProgress = {
    findMany: async () => tables.lessons
      .filter((l) => l.orderIndex < 5)
      .map((l) => ({ lessonId: l.id, status: 'COMPLETED' })),
  };
  const open = await getStarterTeachStatus(db, 'user1');
  assert.equal(open.lessonsComplete, true);

  const unenrolled = await getStarterTeachStatus(db, 'someone-else');
  assert.equal(unenrolled.lessonsComplete, false);
  assert.match(unenrolled.lockReason, /DSS Starter/);
});

test('unenrolled account has no workshop teach path', async () => {
  const { db, tables } = makeFakeDb();
  tables.profiles.push({ id: 'profile1', userId: 'user1', organizationId: ORG });
  db.lessonProgress = { findMany: async () => [] };
  const status = await getTeachStatus(db, 'user1', 1);
  assert.equal(status.lessonsComplete, false);
  assert.equal(status.module, null);
});

test('starter drills: three beginner scenarios, hidden facts server-side', () => {
  assert.deepEqual([...STARTER_SCENARIO_SLUGS], [
    'starter-warm-lead', 'starter-send-me-details', 'starter-quiet-lead',
  ]);
  for (const scenario of DSS_STARTER_SCENARIOS) {
    assert.equal(scenario.workshopNumber, null);
    assert.equal(scenario.difficulty, 'FOUNDATIONAL');
    assert.ok(scenario.serverBuyerFacts.hiddenBlockers.length > 0);
    assert.doesNotMatch(scenario.studentBrief, /hidden|serverBuyerFacts/i);
  }
  const scenariosLib = read('src/lib/practice/scenarios.ts');
  assert.match(scenariosLib, /DSS_STARTER_SCENARIOS/, 'starter drills are seeded by the engine');
});

// --- Wiring -----------------------------------------------------------------

test('wiring: no all-courses fallback; gates on module/course/roleplay; credit timing', () => {
  const dashboard = read('src/app/dss/(trainee)/dashboard/page.tsx');
  assert.doesNotMatch(dashboard, /enrolledCourseIds\.length > 0\s*\?\s*\{ organizationId, courseId/);
  assert.match(dashboard, /enrolledCourseIds\.length === 0 \? \[\]/);
  assert.match(dashboard, /grantStarterCredit/, 'settled Starter plan grants credit');
  const courses = read('src/app/dss/(trainee)/courses/page.tsx');
  assert.match(courses, /enrolledCourseIds\.length === 0 \? \[\]/);
  assert.match(courses, /No course on your account yet/);
  const modulePage = read('src/app/dss/(trainee)/module/[id]/page.tsx');
  assert.match(modulePage, /canAccessCourse/);
  assert.match(modulePage, /These lessons are not on your account/);
  const coursePage = read('src/app/dss/(trainee)/courses/[slug]/page.tsx');
  assert.match(coursePage, /canAccessCourse/);
  const roleplay = read('src/app/dss/(trainee)/roleplay/page.tsx');
  assert.match(roleplay, /filterScenariosForSlugs/);
  const briefing = read('src/app/dss/(trainee)/roleplay/briefing/[scenarioId]/page.tsx');
  assert.match(briefing, /scenarioAccessForSlugs/);
  assert.match(briefing, /no pass mark in Starter/i);
  const actions = read('src/app/(saas)/practice-actions.ts');
  assert.match(actions, /scenarioAccessForSlugs/);
  assert.match(actions, /getStarterTeachStatus/);
  const paystack = read('src/app/api/webhooks/paystack/route.ts');
  assert.match(paystack, /starterCreditDueForPayment/);
  assert.ok(
    paystack.indexOf('activatePaidEnrolment') < paystack.indexOf('grantStarterCredit(db as any'),
    'credit grants after enrolment activation, not before',
  );
  const admin = read('src/app/dss/admin/page.tsx');
  assert.match(admin, /StarterLoaderPanel/);
  const route = read('src/app/api/dss/admin/load-starter/route.ts');
  assert.match(route, /requireDssAdmin/);
  assert.match(route, /loadStarterCourse/);
});
