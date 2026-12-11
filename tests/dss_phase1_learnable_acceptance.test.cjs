/**
 * DSS Phase 1 acceptance — "make DSS learnable".
 *
 * Behavioural tests for the Sprint content loader (idempotency, module
 * ordering, org guards), the admin guard resolver, the comp (₦0)
 * enrolment (guards, audit marker, never touches payments), and the
 * curated YouTube Watch mapping — plus static wiring checks in the
 * repo's acceptance style. Services are exercised with an in-memory
 * fake db; no live database is required.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('tsx/cjs');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const { buildSprintCoursePlan, SPRINT_COURSE_SLUG } = require('../src/lib/dss/sprint-content.ts');
const { loadSprintCourse, getSprintLoadStatus } = require('../src/lib/dss/sprint-loader.ts');
const { resolveDssAdmin } = require('../src/lib/dss/admin-access.ts');
const { grantCompEnrolment, COMP_COHORT_NAME } = require('../src/lib/dss/comp-enrolment.ts');
const {
  YOUTUBE_RESOURCES_BY_WORKSHOP,
  getWorkshopVideos,
} = require('../src/lib/dss/youtube-resources.ts');

// ---------------------------------------------------------------------------
// In-memory fake db implementing the exact Prisma surface the services use.
// ---------------------------------------------------------------------------
function matches(row, where) {
  return Object.entries(where || {}).every(([key, cond]) => {
    if (cond && typeof cond === 'object' && !Array.isArray(cond) && !(cond instanceof Date)) {
      if (Array.isArray(cond.in)) return cond.in.includes(row[key]);
      // Compound unique key, e.g. studentId_cohortId: { studentId, cohortId }
      return Object.entries(cond).every(([subKey, subVal]) => row[subKey] === subVal);
    }
    return row[key] === cond;
  });
}

function makeFakeDb() {
  let seq = 0;
  const nextId = (prefix) => `${prefix}_${++seq}`;
  const tables = {
    courses: [],
    modules: [],
    lessons: [],
    prerequisites: [],
    users: [],
    memberships: [],
    profiles: [],
    cohorts: [],
    enrollments: [],
    auditLogs: [],
  };
  const calls = { paymentCreates: 0 };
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
    organizationMember: crud('memberships', 'member'),
    studentProfile: crud('profiles', 'profile'),
    cohort: crud('cohorts', 'cohort'),
    enrollment: crud('enrollments', 'enrollment'),
    auditLog: crud('auditLogs', 'audit'),
    payment: {
      create: async () => {
        calls.paymentCreates += 1;
        throw new Error('payment.create must never be called by Phase 1 services');
      },
    },
  };
  return { db, tables, calls };
}

async function seedAdminOrg(db, tables) {
  const admin = await db.user.create({
    data: { email: 'admin@example.com', name: 'Admin', role: 'USER' },
  });
  await db.organizationMember.create({
    data: { organizationId: 'org_1', userId: admin.id, role: 'ADMIN' },
  });
  return admin;
}

// ---------------------------------------------------------------------------
// 1. Content plan structure
// ---------------------------------------------------------------------------
test('sprint plan: one course, 12 modules in workshop order, 28 lessons', () => {
  const plan = buildSprintCoursePlan();
  assert.equal(plan.slug, SPRINT_COURSE_SLUG);
  assert.equal(plan.title, 'DSS Four-Week Remote Sales Sprint');
  assert.equal(plan.modules.length, 12);
  assert.deepEqual(
    plan.modules.map((m) => m.orderIndex),
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  );
  // The trainee pages' workshop mapping must hold for every module.
  for (const m of plan.modules) {
    assert.equal((m.orderIndex % 12) + 1, m.workshopNumber);
  }
  assert.deepEqual(
    plan.modules.map((m) => m.lessons.length),
    [3, 3, 3, 2, 2, 2, 2, 2, 3, 3, 2, 1],
  );
  const allLessons = plan.modules.flatMap((m) => m.lessons);
  assert.equal(allLessons.length, 28);
  // Explicit topic→body mapping (redo 11 Dec 2026): WS3 runs 7,25,8
  // (compliance before openings); 26/28/27 close WS9/WS10/WS11.
  assert.deepEqual(
    allLessons.map((l) => l.topicNumber),
    [1, 2, 3, 4, 5, 6, 7, 25, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 26, 21, 22, 28, 23, 27, 24],
  );
  assert.equal(new Set(allLessons.map((l) => l.topicNumber)).size, 28, 'body keys unique');
  for (const m of plan.modules) {
    assert.deepEqual(
      m.lessons.map((l) => l.orderIndex),
      m.lessons.map((_, i) => i),
    );
  }
});

// Re-pinned 11 Dec 2026: lesson bodies are now full written lessons for
// complete beginners (sprint-lesson-bodies.ts) after Emmanuel opened
// Lesson 1 as student zero and found no lesson text. The old pin
// (composed overview text) is superseded by the structure below.
test('sprint plan: every lesson has a full beginner lesson body', () => {
  const plan = buildSprintCoursePlan();
  for (const m of plan.modules) {
    for (const lesson of m.lessons) {
      assert.ok(lesson.title.length > 0);
      for (const heading of [
        '### What you will be able to do',
        '### Learn',
        '### Key points',
        '### Practice now',
        '### Quick check',
        '### Next step',
        '### Watch (optional, supplementary)',
      ]) {
        assert.ok(lesson.transcript.includes(heading), `${heading} present in lesson ${lesson.topicNumber}`);
      }
      assert.ok(lesson.transcript.split(/\s+/).length > 700, 'lesson body is substantial');
      // Re-pinned 11 Dec 2026 (immersive lessons): 4 quick-check answers
      // + 2 Pause-and-think micro-check answers = 6 per lesson.
      assert.equal((lesson.transcript.match(/^Answer:/gm) || []).length, 6, 'four quick-check + two micro-check answers');
    }
  }
  // Display price is the Career Sprint fee Emmanuel set 11 Dec 2026
  // (₦100,000; supersedes the earlier bundle-mirroring ₦150,000 pin).
  assert.equal(plan.priceNGN, 100000);
  assert.equal(plan.currency, 'NGN');
});

// ---------------------------------------------------------------------------
// 2. Loader behaviour
// ---------------------------------------------------------------------------
test('loader publishes 1 course / 12 modules / 28 lessons / 11 prerequisites, in order', async () => {
  const { db, tables } = makeFakeDb();
  const admin = await seedAdminOrg(db, tables);
  const summary = await loadSprintCourse(db, { organizationId: 'org_1', actorUserId: admin.id });

  assert.equal(tables.courses.length, 1);
  assert.equal(tables.modules.length, 12);
  assert.equal(tables.lessons.length, 28);
  assert.equal(tables.prerequisites.length, 11);
  assert.deepEqual(summary.created, { courses: 1, modules: 12, lessons: 28, prerequisites: 11 });
  assert.deepEqual(summary.totals, { modules: 12, lessons: 28, prerequisites: 11 });

  const course = tables.courses[0];
  assert.equal(course.organizationId, 'org_1');
  assert.equal(course.slug, SPRINT_COURSE_SLUG);
  assert.equal(course.isFree, false);

  const orderedModules = [...tables.modules].sort((a, b) => a.orderIndex - b.orderIndex);
  for (let i = 0; i < 12; i += 1) {
    assert.equal((orderedModules[i].orderIndex % 12) + 1, i + 1, 'module order maps to workshop');
    const moduleLessons = tables.lessons
      .filter((l) => l.moduleId === orderedModules[i].id)
      .sort((a, b) => a.orderIndex - b.orderIndex);
    assert.deepEqual(
      moduleLessons.map((l) => l.orderIndex),
      moduleLessons.map((_, j) => j),
    );
  }
  // Prerequisite chain: module N requires module N−1, nothing else.
  for (const link of tables.prerequisites) {
    const mod = tables.modules.find((m) => m.id === link.moduleId);
    const pre = tables.modules.find((m) => m.id === link.prerequisiteId);
    assert.equal(mod.orderIndex, pre.orderIndex + 1);
  }

  const status = await getSprintLoadStatus(db, 'org_1');
  assert.equal(status.loaded, true);
  assert.equal(status.modules, 12);
  assert.equal(status.lessons, 28);
});

test('loader is idempotent: a second run creates nothing and duplicates nothing', async () => {
  const { db, tables } = makeFakeDb();
  const admin = await seedAdminOrg(db, tables);
  await loadSprintCourse(db, { organizationId: 'org_1', actorUserId: admin.id });
  const second = await loadSprintCourse(db, { organizationId: 'org_1', actorUserId: admin.id });
  assert.deepEqual(second.created, { courses: 0, modules: 0, lessons: 0, prerequisites: 0 });
  assert.deepEqual(second.updated, { courses: 0, modules: 0, lessons: 0 });
  assert.equal(tables.courses.length, 1);
  assert.equal(tables.modules.length, 12);
  assert.equal(tables.lessons.length, 28);
  assert.equal(tables.prerequisites.length, 11);
});

test('loader refuses when the course slug belongs to another organisation', async () => {
  const { db, tables } = makeFakeDb();
  const admin = await seedAdminOrg(db, tables);
  await db.course.create({
    data: { slug: SPRINT_COURSE_SLUG, title: 'Other tenant course', organizationId: 'org_2' },
  });
  await assert.rejects(
    () => loadSprintCourse(db, { organizationId: 'org_1', actorUserId: admin.id }),
    (err) => err.code === 'COURSE_SLUG_OTHER_ORG',
  );
  assert.equal(tables.modules.length, 0, 'no content written for either org');
  const status = await getSprintLoadStatus(db, 'org_1');
  assert.equal(status.loaded, false);
});

test('loader requires an organisation and an actor', async () => {
  const { db } = makeFakeDb();
  await assert.rejects(
    () => loadSprintCourse(db, { organizationId: '', actorUserId: 'u1' }),
    (err) => err.code === 'ORG_REQUIRED',
  );
  await assert.rejects(
    () => loadSprintCourse(db, { organizationId: 'org_1', actorUserId: '' }),
    (err) => err.code === 'ACTOR_REQUIRED',
  );
});

// ---------------------------------------------------------------------------
// 3. Admin guard resolver
// ---------------------------------------------------------------------------
test('admin resolver: OWNER/ADMIN members and SUPER_ADMIN pass, others do not', async () => {
  const { db, tables } = makeFakeDb();
  const owner = await db.user.create({ data: { email: 'o@x.com', role: 'USER' } });
  const member = await db.user.create({ data: { email: 'm@x.com', role: 'USER' } });
  const superAdmin = await db.user.create({ data: { email: 's@x.com', role: 'SUPER_ADMIN' } });
  const stranger = await db.user.create({ data: { email: 'n@x.com', role: 'USER' } });
  await db.organizationMember.create({ data: { organizationId: 'org_1', userId: owner.id, role: 'OWNER' } });
  await db.organizationMember.create({ data: { organizationId: 'org_1', userId: member.id, role: 'MEMBER' } });

  assert.equal((await resolveDssAdmin(db, { userId: owner.id, organizationId: 'org_1' }))?.role, 'OWNER');
  assert.equal(await resolveDssAdmin(db, { userId: member.id, organizationId: 'org_1' }), null);
  assert.equal(await resolveDssAdmin(db, { userId: stranger.id, organizationId: 'org_1' }), null);
  assert.equal((await resolveDssAdmin(db, { userId: superAdmin.id, organizationId: 'org_1' }))?.role, 'SUPER_ADMIN');
  // No session org → no access, even for a real admin of another org.
  assert.equal(await resolveDssAdmin(db, { userId: owner.id, organizationId: null }), null);
  assert.equal(await resolveDssAdmin(db, { userId: owner.id, organizationId: 'org_2' }), null);
  assert.equal(tables.memberships.length, 2);
});

// ---------------------------------------------------------------------------
// 4. Comp enrolment
// ---------------------------------------------------------------------------
async function compFixture() {
  const { db, tables, calls } = makeFakeDb();
  const admin = await seedAdminOrg(db, tables);
  await loadSprintCourse(db, { organizationId: 'org_1', actorUserId: admin.id });
  // Stored emails are lowercase in production (register + auth normalize).
  const student = await db.user.create({
    data: { email: 'student@example.com', name: 'Demo Student', role: 'USER' },
  });
  return { db, tables, calls, admin, student };
}

test('comp enrolment: creates ACTIVE COMP enrolment with audit marker, no payment', async () => {
  const { db, tables, calls, admin, student } = await compFixture();
  const result = await grantCompEnrolment(db, {
    organizationId: 'org_1',
    actorUserId: admin.id,
    actorRole: 'ADMIN',
    studentEmail: 'Student@Example.com', // lookup input is normalized to lowercase
    reason: 'Founder demo enrolment',
  });

  assert.equal(result.created, true);
  const enrollment = tables.enrollments.find((e) => e.id === result.enrollment.id);
  assert.equal(enrollment.status, 'ACTIVE');
  assert.equal(enrollment.source, 'COMP');
  assert.equal(enrollment.grantedById, admin.id);
  assert.ok(enrollment.grantedAt instanceof Date);
  assert.equal(enrollment.grantReason, 'Founder demo enrolment');
  assert.equal(enrollment.courseId, tables.courses[0].id);

  // Profile created in the admin's org, cohort created with the open name.
  const profile = tables.profiles.find((p) => p.userId === student.id);
  assert.ok(profile);
  assert.equal(profile.organizationId, 'org_1');
  const cohort = tables.cohorts.find((c) => c.id === enrollment.cohortId);
  assert.equal(cohort.name, COMP_COHORT_NAME);
  assert.equal(cohort.organizationId, 'org_1');

  // Audit log entry written; no payment ever touched.
  assert.equal(tables.auditLogs.length, 1);
  assert.equal(tables.auditLogs[0].action, 'DSS_COMP_ENROLMENT_GRANTED');
  assert.equal(tables.auditLogs[0].actorId, admin.id);
  assert.equal(tables.auditLogs[0].reason, 'Founder demo enrolment');
  assert.equal(calls.paymentCreates, 0);
});

test('comp enrolment: granting twice is a no-op returning the existing enrolment', async () => {
  const { db, tables, admin } = await compFixture();
  const input = {
    organizationId: 'org_1',
    actorUserId: admin.id,
    actorRole: 'ADMIN',
    studentEmail: 'student@example.com',
    reason: 'Founder demo enrolment',
  };
  const first = await grantCompEnrolment(db, input);
  const second = await grantCompEnrolment(db, input);
  assert.equal(second.created, false);
  assert.equal(second.enrollment.id, first.enrollment.id);
  assert.equal(tables.enrollments.length, 1);
  assert.equal(tables.auditLogs.length, 1, 'no duplicate audit entry');
});

test('comp enrolment guards: unknown student, missing course, cross-org profile, missing reason', async () => {
  const { db, tables, admin } = await compFixture();
  const base = {
    organizationId: 'org_1',
    actorUserId: admin.id,
    actorRole: 'ADMIN',
    reason: 'Demo',
  };
  await assert.rejects(
    () => grantCompEnrolment(db, { ...base, studentEmail: 'ghost@example.com' }),
    (err) => err.code === 'STUDENT_NOT_FOUND',
  );
  await assert.rejects(
    () => grantCompEnrolment(db, { ...base, studentEmail: 'student@example.com', courseSlug: 'not-loaded' }),
    (err) => err.code === 'COURSE_NOT_FOUND',
  );
  await assert.rejects(
    () => grantCompEnrolment(db, { ...base, studentEmail: 'student@example.com', reason: ' ' }),
    (err) => err.code === 'VALIDATION',
  );

  // Student whose profile already belongs to another org is refused.
  const other = await db.user.create({ data: { email: 'other@example.com', role: 'USER' } });
  await db.studentProfile.create({ data: { userId: other.id, organizationId: 'org_2' } });
  await assert.rejects(
    () => grantCompEnrolment(db, { ...base, studentEmail: 'other@example.com' }),
    (err) => err.code === 'STUDENT_OTHER_ORG',
  );
  assert.equal(tables.enrollments.length, 0);
});

// ---------------------------------------------------------------------------
// 5. YouTube Watch mapping
// ---------------------------------------------------------------------------
test('youtube map: every workshop has videos, at most one PRIMARY, 16 unique videos', () => {
  const all = Object.entries(YOUTUBE_RESOURCES_BY_WORKSHOP).flatMap(([ws, vids]) =>
    vids.map((v) => ({ ws: Number(ws), ...v })),
  );
  for (let ws = 1; ws <= 12; ws += 1) {
    assert.ok(getWorkshopVideos(ws).length >= 1, `workshop ${ws} has at least one video`);
    assert.ok(
      getWorkshopVideos(ws).filter((v) => v.label === 'PRIMARY').length <= 1,
      `workshop ${ws} has at most one PRIMARY`,
    );
  }
  assert.equal(new Set(all.map((v) => v.url)).size, 16, '16 unique verified videos');
  for (const v of all) {
    assert.match(v.url, /^https:\/\/www\.youtube\.com\/watch\?v=[\w-]+$/);
    assert.ok(v.title && v.channel && v.duration, 'title, channel and duration present');
  }
});

test('youtube map: WS6 has no primary; WS12 cross-links the WS7 roleplay as a labelled model', () => {
  assert.equal(getWorkshopVideos(6).filter((v) => v.label === 'PRIMARY').length, 0);
  const ws12 = getWorkshopVideos(12);
  assert.equal(ws12.length, 1);
  assert.equal(ws12[0].label, 'SUPPLEMENT');
  assert.ok(ws12[0].note && ws12[0].note.includes('Demonstration model'));
  const ws7Primary = getWorkshopVideos(7).find((v) => v.label === 'PRIMARY');
  assert.equal(ws12[0].url, ws7Primary.url);
});

test('youtube map: every URL appears verbatim in the curation file', (t) => {
  const curationPath = path.join(ROOT, '..', '..', 'dss', 'YOUTUBE_RESOURCES.md');
  if (!fs.existsSync(curationPath)) {
    t.skip('curation file not present in this checkout');
    return;
  }
  const curation = fs.readFileSync(curationPath, 'utf8');
  for (const vids of Object.values(YOUTUBE_RESOURCES_BY_WORKSHOP)) {
    for (const v of vids) {
      assert.ok(curation.includes(v.url), `URL transcribed verbatim: ${v.url}`);
    }
  }
});

// ---------------------------------------------------------------------------
// 6. Static wiring + boundary checks
// ---------------------------------------------------------------------------
test('wiring: routes are admin-guarded and the billing path is untouched by Phase 1 code', () => {
  const loaderRoute = read('src/app/api/dss/admin/load-sprint/route.ts');
  const enrolRoute = read('src/app/api/dss/admin/enrolments/route.ts');
  const comp = read('src/lib/dss/comp-enrolment.ts');
  const loader = read('src/lib/dss/sprint-loader.ts');
  for (const routeSrc of [loaderRoute, enrolRoute]) {
    assert.ok(routeSrc.includes('requireDssAdmin'), 'route uses the DSS admin guard');
  }
  for (const src of [loaderRoute, enrolRoute, comp, loader]) {
    assert.ok(!src.includes('inngest'), 'Phase 1 code never references the billing worker');
    assert.ok(!src.includes('paystack'), 'Phase 1 code never references Paystack');
    assert.ok(!src.includes('payment.create'), 'Phase 1 code never creates payments');
  }
  const schema = read('prisma/schema.prisma');
  assert.ok(schema.includes('source         String       @default("PAID")'), 'Enrollment.source defaults to PAID');
  assert.ok(schema.includes('grantedById'), 'Enrollment carries the comp grant marker');
});

test('wiring: Watch block renders in the trainee module page; admin panels are mounted', () => {
  const modulePage = read('src/app/dss/(trainee)/module/[id]/page.tsx');
  assert.ok(modulePage.includes('WatchBlock'), 'module page imports/renders WatchBlock');
  assert.ok(modulePage.includes('workshopNumber={workshopNum}'), 'Watch block keyed by workshop number');
  const watchBlock = read('src/app/dss/(trainee)/module/[id]/WatchBlock.tsx');
  assert.ok(watchBlock.includes('youtube-resources'), 'Watch block reads the curated map');
  assert.ok(watchBlock.includes('min-h-[48px]'), 'Watch rows meet the 48px tap-target standard');
  const adminPage = read('src/app/dss/admin/page.tsx');
  assert.ok(adminPage.includes('SprintLoaderPanel'), 'curriculum page mounts the loader panel');
  const studentsPage = read('src/app/dss/admin/students/page.tsx');
  assert.ok(studentsPage.includes('CompEnrolmentPanel'), 'students page mounts the comp panel');
});
