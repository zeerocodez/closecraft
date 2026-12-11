/**
 * DSS January-cohort readiness system (11 Dec 2026).
 * Emmanuel: "Use your recommendation to run this build." +
 * "Build as a digital product" — self-serve cohort/pod placement,
 * cap/waitlist automatic, readiness not pedigree, coach 24h SLA,
 * published funnel, sponsored seats, exception-only admin.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('tsx/cjs');
const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const {
  cohortSeatDecision, clampCohortCap, podsNeeded, podHasRoom,
  assessReadiness, feedbackSlaState, atRiskReasons,
  outcomesFunnel, sponsoredAvailability, cohortPacing,
} = require('../src/lib/dss/cohort-system.ts');
const { placeEnrollment } = require('../src/lib/dss/cohort-service.ts');

test('cohort cap 30-45 with honest waitlist', () => {
  assert.equal(clampCohortCap(100), 45);
  assert.equal(cohortSeatDecision(44, 45).status, 'ACTIVE');
  const full = cohortSeatDecision(45, 45);
  assert.equal(full.status, 'WAITLISTED');
  assert.match(full.message, /waitlist/i);
  assert.equal(podsNeeded(45), 3);
  assert.equal(podsNeeded(30), 2);
  assert.equal(podHasRoom(14), true);
  assert.equal(podHasRoom(15), false);
});

test('readiness check: support plan, never pedigree rejection', () => {
  const ready = assessReadiness({
    comprehension: 'A setter starts conversations, asks short questions and books a call with the closer.',
    device: 'smartphone', internet: 'reliable', powerPlan: 'yes', weeklyHours: 7, goal: 'Book calls',
  });
  assert.equal(ready.result, 'READY');
  const support = assessReadiness({
    comprehension: 'setter books calls for closer to sell', device: 'shared',
    internet: 'sometimes', powerPlan: 'partial', weeklyHours: 5, goal: 'Remote job',
  });
  assert.equal(support.result, 'READY_WITH_SUPPORT');
  assert.ok(support.nextSteps.length > 0);
  const notYet = assessReadiness({ comprehension: '', device: 'none', weeklyHours: 1 });
  assert.equal(notYet.result, 'NOT_YET');
  assert.match(notYet.headline, /not a rejection/i);
});

test('coach feedback SLA 24h + at-risk reasons', () => {
  const submitted = new Date('2027-01-12T10:00:00Z');
  assert.equal(feedbackSlaState(submitted, new Date('2027-01-13T09:00:00Z')).state, 'DONE_ON_TIME');
  assert.equal(feedbackSlaState(submitted, null, new Date('2027-01-14T10:00:00Z')).state, 'OVERDUE');
  assert.equal(feedbackSlaState(submitted, null, new Date('2027-01-13T05:00:00Z')).state, 'DUE_SOON');
  const reasons = atRiskReasons({
    lastActiveAt: new Date('2027-01-10T10:00:00Z'), completionPercent: 10,
    expectedPercent: 50, recentAveragePercent: 40, now: new Date('2027-01-14T10:00:00Z'),
  });
  assert.equal(reasons.length, 3);
});

test('outcomes funnel publishes Week-1 denominator', () => {
  const students = Array.from({ length: 10 }, (_, i) => ({
    enrolled: true, week1Started: i < 8, completionPercent: i < 6 ? 100 : 40,
    certified: i < 5, placed: i < 3,
  }));
  const f = outcomesFunnel(students, 40, 12);
  assert.equal(f.week1Starters, 8);
  assert.equal(f.finished, 6);
  assert.equal(f.completionRatePercent, 75);
  assert.equal(f.completionTargetPercent, 80);
  assert.match(f.definition, /Week 1/);
});

test('sponsored seats config-driven: zero is closed, never claimed', () => {
  assert.equal(sponsoredAvailability(0, 0).state, 'CLOSED');
  assert.equal(sponsoredAvailability(5, 2).available, 3);
  assert.equal(sponsoredAvailability(5, 5).state, 'WAITLIST');
});

test('pacing: countdown, on-track, catch-up without shame', () => {
  const before = cohortPacing({ startDate: new Date('2027-01-11'), completionPercent: 0, now: new Date('2027-01-04') });
  assert.equal(before.phase, 'BEFORE_START');
  assert.match(before.headline, /7 days/);
  const behind = cohortPacing({
    startDate: new Date('2027-01-11'), endDate: new Date('2027-02-08'),
    completionPercent: 10, now: new Date('2027-01-25'),
  });
  assert.match(behind.headline, /Catch-up/);
});

test('self-serve placement on payment: cohort + pod automatic, waitlist at cap', async () => {
  const state = {
    cohort: { id: 'c1', organizationId: 'org1', programme: 'SPRINT', cap: 2, status: 'OPEN', startDate: new Date() },
    enrollments: new Map([
      ['e1', { id: 'e1', status: 'ACTIVE', cohortId: 'c1', podId: null }],
      ['e2', { id: 'e2', status: 'ACTIVE', cohortId: 'c1', podId: null }],
      ['e3', { id: 'e3', status: 'ACTIVE', cohortId: 'old', podId: null }],
    ]),
    pods: [],
  };
  const db = {
    enrollment: {
      findUnique: async ({ where }) => state.enrollments.get(where.id) || null,
      count: async ({ where }) => [...state.enrollments.values()].filter((e) =>
        (!where.cohortId || e.cohortId === where.cohortId) &&
        (!where.podId || e.podId === where.podId) &&
        (!where.status || e.status === where.status) &&
        (!where.id?.not || e.id !== where.id.not)).length,
      update: async ({ where, data }) => Object.assign(state.enrollments.get(where.id), data),
    },
    cohort: { findMany: async () => [state.cohort] },
    dssPod: {
      findMany: async () => state.pods,
      create: async ({ data }) => { const pod = { id: `p${state.pods.length + 1}`, ...data }; state.pods.push(pod); return pod; },
    },
    auditLog: { create: async () => ({}) },
  };
  // e1 placed into a new pod automatically.
  state.enrollments.get('e2').cohortId = 'old';
  const placed = await placeEnrollment(db, { enrollmentId: 'e1', organizationId: 'org1', programme: 'SPRINT' });
  assert.equal(placed.status, 'ACTIVE');
  assert.ok(placed.podId, 'pod auto-assigned');
  // Fill cap, then e3 waitlists honestly.
  state.enrollments.get('e2').cohortId = 'c1';
  const waitlisted = await placeEnrollment(db, { enrollmentId: 'e3', organizationId: 'org1', programme: 'SPRINT' });
  assert.equal(waitlisted.status, 'WAITLISTED');
});

test('surfaces wired: admin cohorts, apply readiness, dashboard cohort, outcomes', () => {
  assert.match(read('src/app/dss/admin/DSSAdminNav.tsx'), /Cohorts/);
  assert.match(read('src/app/dss/apply/page.tsx'), /Readiness check/);
  assert.match(read('src/app/dss/apply/page.tsx'), /sponsored seat/i);
  assert.match(read('src/app/dss/(trainee)/dashboard/page.tsx'), /Your cohort/);
  assert.match(read('src/app/dss/outcomes/page.tsx'), /denominators/);
  assert.match(read('src/lib/dss/paid-enrolment.ts'), /placeEnrollment/);
  const migration = read('prisma/migrations/20261211_dss_january_cohort/migration.sql');
  assert.match(migration, /CREATE TABLE IF NOT EXISTS "DssPod"/);
  assert.match(migration, /ADD COLUMN IF NOT EXISTS "cap"/);
});

test('weekend live masterclass: Meet/Zoom label, question queue, replay wired', () => {
  const { liveJoinLabel } = require('../src/lib/dss/cohort-system.ts');
  assert.equal(liveJoinLabel('https://meet.google.com/abc-defg-hij'), 'Join on Google Meet');
  assert.equal(liveJoinLabel('https://us02web.zoom.us/j/123'), 'Join on Zoom');
  assert.match(read('src/app/dss/(trainee)/dashboard/LiveClassCard.tsx'), /Ask a question before class/);
  assert.match(read('src/app/api/dss/live-session/route.ts'), /dssLiveAttendance/);
  assert.match(read('prisma/migrations/20261211_dss_january_cohort/migration.sql'), /DssLiveSession/);
});
