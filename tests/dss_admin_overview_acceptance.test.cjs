/**
 * DSS admin bird's-eye overview acceptance (11 Dec 2026).
 * Emmanuel: "Upgrade the admin dashboard cards... Birds eye view like
 * Eduvistar". Aggregates must trace to stored records; zero shows
 * zero; one dominant next action derived from real state.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('tsx/cjs');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const {
  lagosPeriods,
  formatNairaKobo,
  planCollectedKobo,
  planOutstandingKobo,
  pickDominantAction,
  getDssAdminOverview,
} = require('../src/lib/dss/admin-overview.ts');

test('lagos periods: today/week(Mon)/month start in Africa/Lagos', () => {
  // Fri 11 Dec 2026, 13:26 Lagos = 12:26 UTC.
  const p = lagosPeriods(new Date('2026-12-11T12:26:00Z'));
  assert.equal(p.todayStart.toISOString(), '2026-12-10T23:00:00.000Z');
  assert.equal(p.weekStart.toISOString(), '2026-12-06T23:00:00.000Z'); // Mon 7 Dec Lagos
  assert.equal(p.monthStart.toISOString(), '2026-11-30T23:00:00.000Z');
  // Just after Lagos midnight Sunday: week still starts the previous Monday.
  const q = lagosPeriods(new Date('2026-12-12T23:30:00Z')); // Sun 13 Dec 00:30 Lagos
  assert.equal(q.weekStart.toISOString(), '2026-12-06T23:00:00.000Z');
});

test('money helpers read recorded payment stamps only', () => {
  const plan = {
    status: 'ACTIVE_BALANCE_OUTSTANDING',
    totalPayableKobo: 15000000,
    instalment1Kobo: 5000000,
    instalment2Kobo: 5000000,
    instalmentCount: 3,
    instalment3Kobo: 5000000,
    firstPaidAt: new Date(),
    secondPaidAt: null,
    settledAt: null,
  };
  assert.equal(planCollectedKobo(plan), 5000000);
  assert.equal(planOutstandingKobo(plan), 10000000);
  assert.equal(planCollectedKobo({ ...plan, status: 'SETTLED', settledAt: new Date() }), 15000000);
  assert.equal(planOutstandingKobo({ ...plan, status: 'SETTLED', settledAt: new Date() }), 0);
  assert.equal(planCollectedKobo({ ...plan, firstPaidAt: null }), 0);
  assert.equal(formatNairaKobo(13000000), '₦130,000');
  assert.equal(formatNairaKobo(0), '₦0');
});

const baseSignals = {
  newEnquiries: 0,
  newMasterclass: 0,
  pendingApplications: 0,
  staleBalances: 0,
  outstandingKobo: 0,
  certifiedReadyForPlacement: 0,
  activeEmployers: 0,
  sprintPublished: true,
  flagshipPublished: true,
  totalStudents: 5,
};

test('dominant action priority: setup, people waiting, money, graduates, all-clear', () => {
  assert.match(pickDominantAction({ ...baseSignals, sprintPublished: false }).headline, /not published/);
  assert.match(
    pickDominantAction({ ...baseSignals, newMasterclass: 3, staleBalances: 2 }).headline,
    /3 masterclass registrations await confirmation/,
  );
  assert.match(pickDominantAction({ ...baseSignals, newEnquiries: 1 }).headline, /1 new enquiry awaits/);
  assert.match(pickDominantAction({ ...baseSignals, pendingApplications: 2 }).headline, /waiting for a decision/);
  assert.match(
    pickDominantAction({ ...baseSignals, staleBalances: 1, outstandingKobo: 5000000 }).headline,
    /outstanding over two weeks/,
  );
  assert.match(
    pickDominantAction({ ...baseSignals, certifiedReadyForPlacement: 1 }).headline,
    /1 certified graduate is ready for placement/,
  );
  assert.match(pickDominantAction({ ...baseSignals, totalStudents: 0 }).headline, /No students yet/);
  assert.match(pickDominantAction(baseSignals).headline, /All clear/);
});

function fakeDb(overrides = {}) {
  const empty = {
    studentProfile: { count: async () => 0, findMany: async () => [] },
    enrollment: { findMany: async () => [] },
    lead: { count: async () => 0 },
    application: { count: async () => 0 },
    dssTuitionPlan: { findMany: async () => [] },
    dssStarterCredit: { groupBy: async () => [] },
    lessonProgress: { count: async () => 0, findMany: async () => [] },
    practiceSession: { count: async () => 0, findMany: async () => [] },
    practiceEvaluation: {
      aggregate: async () => ({ _avg: { percentage: null }, _count: { _all: 0 } }),
      count: async () => 0,
    },
    practiceCriterionScore: { groupBy: async () => [] },
    verifiableCredential: { count: async () => 0, findMany: async () => [] },
    certificationAttempt: { count: async () => 0, findMany: async () => [] },
    placement: { groupBy: async () => [], findMany: async () => [] },
    placementEmployer: { count: async () => 0 },
    course: { findMany: async () => [] },
  };
  return { ...empty, ...overrides };
}

test('empty school: every number is an honest zero, action says publish first', async () => {
  const o = await getDssAdminOverview(fakeDb(), 'org1', new Date('2026-12-11T12:00:00Z'));
  assert.equal(o.students.total, 0);
  assert.equal(o.money.collectedKobo, 0);
  assert.equal(o.drills.averagePercent, null);
  assert.deepEqual(o.drills.weakSpots, []);
  assert.match(o.dominantAction.headline, /not published/);
});

test('aggregates: programmes, paid/comp, money, weak spots, talent pool', async () => {
  const now = new Date('2026-12-11T12:00:00Z');
  const db = fakeDb({
    studentProfile: {
      count: async () => 3,
      findMany: async () => [
        { id: 's1', userId: 'u1', createdAt: new Date('2026-12-10T10:00:00Z') },
        { id: 's2', userId: 'u2', createdAt: new Date('2026-11-01T10:00:00Z') },
        { id: 's3', userId: 'u3', createdAt: new Date('2026-11-01T10:00:00Z') },
      ],
    },
    enrollment: {
      findMany: async () => [
        { studentId: 's1', source: 'COMP', course: { slug: 'dss-remote-sales-sprint' } },
        { studentId: 's1', source: 'COMP', course: { slug: 'dss-founding-cohort' } },
        { studentId: 's2', source: 'PAID', course: { slug: 'dss-remote-sales-sprint' } },
        { studentId: 's3', source: 'PAID', course: { slug: 'dss-founding-cohort' } },
      ],
    },
    lead: {
      count: async ({ where }) => {
        if (where.message) return 2; // masterclass
        if (where.status === 'NEW') return 5; // all new incl. masterclass
        return 9; // this month
      },
    },
    dssTuitionPlan: {
      findMany: async () => [
        {
          status: 'ACTIVE_BALANCE_OUTSTANDING',
          totalPayableKobo: 10000000,
          instalment1Kobo: 5000000,
          instalment2Kobo: 5000000,
          instalmentCount: 2,
          instalment3Kobo: null,
          firstPaidAt: new Date('2026-11-20T10:00:00Z'), // >14 days before now
          secondPaidAt: null,
          settledAt: null,
        },
        {
          status: 'SETTLED',
          totalPayableKobo: 13000000,
          instalment1Kobo: 4333400,
          instalment2Kobo: 4333300,
          instalmentCount: 3,
          instalment3Kobo: 4333300,
          firstPaidAt: new Date('2026-12-02T10:00:00Z'),
          secondPaidAt: new Date('2026-12-05T10:00:00Z'),
          settledAt: new Date('2026-12-09T10:00:00Z'),
        },
      ],
    },
    practiceCriterionScore: {
      groupBy: async () => [
        { criterionLabel: 'Discovery', _avg: { score: 1.8 }, _count: { _all: 10 } },
        { criterionLabel: 'Objection handling', _avg: { score: 0.6 }, _count: { _all: 10 } },
        { criterionLabel: 'Offer accuracy', _avg: { score: 1.1 }, _count: { _all: 10 } },
      ],
    },
    verifiableCredential: {
      count: async () => 1,
      findMany: async () => [{ userId: 'u2' }],
    },
    certificationAttempt: {
      count: async () => 1,
      findMany: async () => [{ studentId: 's3' }],
    },
    placement: {
      groupBy: async () => [{ status: 'ACTIVE', _count: { _all: 1 } }],
      findMany: async () => [{ studentId: 's3' }],
    },
    course: {
      findMany: async () => [
        {
          slug: 'dss-remote-sales-sprint',
          modules: [{ id: 'm1', lessons: [{ id: 'l1' }, { id: 'l2' }] }],
        },
        { slug: 'dss-founding-cohort', modules: [{ id: 'm2', lessons: [{ id: 'l3' }] }] },
      ],
    },
  });

  const o = await getDssAdminOverview(db, 'org1', now);
  assert.equal(o.students.total, 3);
  assert.equal(o.students.sprint, 2);
  assert.equal(o.students.flagship, 2);
  assert.equal(o.students.both, 1);
  assert.equal(o.students.paid, 2);
  assert.equal(o.students.comp, 1);
  assert.equal(o.students.newThisWeek, 1);
  assert.equal(o.admissions.newMasterclass, 2);
  assert.equal(o.admissions.newEnquiries, 3);
  assert.equal(o.money.collectedKobo, 5000000 + 13000000);
  assert.equal(o.money.collectedThisMonthKobo, 13000000);
  assert.equal(o.money.outstandingKobo, 5000000);
  assert.equal(o.money.staleBalances, 1);
  assert.equal(o.drills.weakSpots[0].label, 'Objection handling');
  assert.equal(o.outcomes.certifications, 1);
  assert.equal(o.outcomes.talentPoolReady, 1); // s2 certified, s3 placed
  assert.equal(o.outcomes.placementsActive, 1);
  assert.equal(o.curriculum.sprint.lessons, 2);
  assert.match(o.dominantAction.headline, /masterclass registrations await/);
});

test('surface pins: bird\'s-eye page, plain labels, nav says Overview', () => {
  const page = read('src/app/dss/admin/page.tsx');
  assert.match(page, /The school at a glance/);
  assert.match(page, /What needs you now/);
  assert.match(page, /getDssAdminOverview/);
  assert.match(page, /SprintLoaderPanel/); // curriculum tools kept
  assert.doesNotMatch(page, /Avg\. Completion|LMS Overview|Faculty Portal/);
  const nav = read('src/app/dss/admin/DSSAdminNav.tsx');
  assert.match(nav, /label: 'Overview'/);
});

test('failure isolation: unapplied-migration tables degrade, never crash the overview', async () => {
  // 11 Dec 2026 incident: pricing-ladder migration (DssStarterCredit +
  // new DssTuitionPlan columns) unapplied in production took
  // /dss/admin down because Promise.all had no isolation.
  const missingTable = async () => {
    const e = new Error('The table `public.DssStarterCredit` does not exist in the current database.');
    e.code = 'P2021';
    throw e;
  };
  const db = fakeDb({
    studentProfile: {
      count: async () => 1,
      findMany: async () => [{ id: 's1', userId: 'u1', createdAt: new Date('2026-12-10T10:00:00Z') }],
    },
    dssTuitionPlan: { findMany: missingTable },
    dssStarterCredit: { groupBy: missingTable },
    placement: { groupBy: missingTable, findMany: missingTable },
    placementEmployer: { count: missingTable },
    course: {
      findMany: async () => [
        { slug: 'dss-remote-sales-sprint', modules: [{ id: 'm1', lessons: [{ id: 'l1' }] }] },
        { slug: 'dss-founding-cohort', modules: [{ id: 'm2', lessons: [{ id: 'l2' }] }] },
      ],
    },
  });
  const o = await getDssAdminOverview(db, 'org1', new Date('2026-12-11T12:00:00Z'));
  assert.equal(o.students.total, 1); // healthy sections intact
  assert.ok(o.unavailable.includes('money'));
  assert.ok(o.unavailable.includes('outcomes'));
  assert.equal(o.money.collectedKobo, 0);
  assert.doesNotMatch(o.dominantAction.headline, /not published/);
});

test('failure isolation: even students/curriculum failure resolves with honest state', async () => {
  const boom = async () => { throw new Error('connection reset'); };
  const db = fakeDb({
    studentProfile: { count: boom, findMany: boom },
    course: { findMany: boom },
  });
  const o = await getDssAdminOverview(db, 'org1', new Date('2026-12-11T12:00:00Z'));
  assert.ok(o.unavailable.includes('people'));
  assert.ok(o.unavailable.includes('curriculum'));
  // A failed curriculum query must not falsely claim "not published".
  assert.doesNotMatch(o.dominantAction.headline, /not published/);
});

test('surface pins: unavailable cards degrade honestly, never raw errors', () => {
  const page = read('src/app/dss/admin/page.tsx');
  assert.match(page, /not available yet/);
  assert.match(page, /unavailableSet\.has\('money'\)/);
  const svc = read('src/lib/dss/admin-overview.ts');
  assert.match(svc, /unavailableSet\.add\(section\)/);
});
