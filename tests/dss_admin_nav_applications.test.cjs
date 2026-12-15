/**
 * DSS admin hamburger nav + Applications + failure isolation
 * (11 Dec 2026). Emmanuel: "Put the tabs in a hamburger etc. I can't
 * find the new student" (real applicant Mariam Bala), then the Email
 * tab crashed to the plain error page (ref 1167011925).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

require('tsx/cjs');
const {
  classifyDssLead,
  shapeApplications,
  listDssApplications,
  countNewDssApplications,
  isApplicationAction,
  APPLICATION_ACTION_STATUS,
} = require('../src/lib/dss/admin-applications.ts');
const { getAdminNavBadges, totalNavBadge } = require('../src/lib/dss/admin-nav-badges.ts');
const { safeAdminQuery } = require('../src/lib/dss/admin-safe.ts');
const { pickDominantAction } = require('../src/lib/dss/admin-overview.ts');

const lead = (over) => ({
  id: 'lead-1',
  name: 'Mariam Bala',
  email: 'mariam@example.com',
  phone: '+2348000000000',
  status: 'NEW',
  source: 'DSS Application Form',
  message: 'New DSS Application. Route: Sprint',
  organizationId: 'org-1',
  createdAt: new Date('2026-12-11T15:00:00Z'),
  qualificationData: {
    need: 'Get a remote sales job',
    authority: 'Self-funded',
    customData: JSON.stringify({ preferredRoute: 'Remote Sales Starter', contactRoute: 'WhatsApp' }),
  },
  ...over,
});

test('every apply path classifies as an application; affiliates and other tenants excluded', () => {
  assert.equal(classifyDssLead({ source: 'DSS Application Form' }), 'application');
  assert.equal(classifyDssLead({ source: 'DSS 4-Week Sprint Application' }), 'application');
  assert.equal(classifyDssLead({ source: 'DSS Referral (ABC)' }), 'application');
  assert.equal(classifyDssLead({ source: 'DSS Direct Website' }), 'application');
  assert.equal(classifyDssLead({ source: 'DSS Free Clinic' }), 'clinic');
  assert.equal(
    classifyDssLead({ source: 'DSS Direct Website', message: 'Route: Free Masterclass' }),
    'masterclass',
  );
  assert.equal(classifyDssLead({ source: 'DSS Affiliate Partner Application (X1)' }), null);
  assert.equal(classifyDssLead({ source: 'Meta Ads' }), null);
  assert.equal(classifyDssLead({ source: null }), null);
});

test('a new applicant appears once, with readiness, even with a duplicate enquiry row', () => {
  const rows = shapeApplications(
    [
      lead({}),
      lead({
        id: 'lead-dup',
        source: 'DSS Direct Website',
        message: 'DSS Enrollment Goal: job | Route: Sprint',
        qualificationData: null,
        createdAt: new Date('2026-12-11T15:01:00Z'),
      }),
      lead({ id: 'lead-aff', email: 'partner@example.com', source: 'DSS Affiliate Partner Application (X1)' }),
    ],
    [
      {
        leadId: 'lead-1',
        email: 'mariam@example.com',
        result: 'READY_WITH_SUPPORT',
        supportFlags: JSON.stringify(['power backup']),
        sponsoredInterest: true,
      },
    ],
  );
  assert.equal(rows.length, 1);
  const [mariam] = rows;
  assert.equal(mariam.name, 'Mariam Bala');
  assert.equal(mariam.needsAction, true);
  assert.equal(mariam.statusLabel, 'New — needs review');
  assert.equal(mariam.route, 'Remote Sales Starter');
  assert.equal(mariam.contactRoute, 'WhatsApp');
  assert.equal(mariam.readiness.resultLabel, 'Ready, with support');
  assert.deepEqual(mariam.readiness.supportFlags, ['power backup']);
  assert.equal(mariam.duplicateCount, 1);
});

test('statuses map to plain labels; handled people do not need action', () => {
  const rows = shapeApplications([
    lead({ id: 'a', email: 'a@example.com', status: 'CONTACTED' }),
    lead({ id: 'b', email: 'b@example.com', status: 'QUALIFIED' }),
    lead({ id: 'c', email: 'c@example.com', status: 'LOST' }),
  ]);
  const byEmail = Object.fromEntries(rows.map((r) => [r.email, r]));
  assert.equal(byEmail['a@example.com'].needsAction, false);
  assert.equal(byEmail['b@example.com'].statusLabel, 'Approved — next: enrolment');
  assert.equal(byEmail['c@example.com'].statusLabel, 'Declined');
});

test('list failure degrades to unavailable, never throws; readiness failure still lists', async () => {
  const broken = {
    lead: { findMany: async () => { throw new Error('relation "Lead" does not exist'); } },
  };
  const result = await listDssApplications(broken, 'org-1');
  assert.equal(result.unavailable, true);
  assert.deepEqual(result.applications, []);

  const noReadinessTable = {
    lead: { findMany: async () => [lead({})] },
    dssReadinessCheck: { findMany: async () => { throw new Error('table missing'); } },
  };
  const ok = await listDssApplications(noReadinessTable, 'org-1');
  assert.equal(ok.unavailable, false);
  assert.equal(ok.newCount, 1);
  assert.equal(ok.applications[0].readiness, null);

  assert.equal(await countNewDssApplications(broken, 'org-1'), null);
});

test('nav badges count waiting work and hide on query failure', async () => {
  const db = {
    lead: { findMany: async () => [lead({}), lead({ id: 'x', email: 'x@example.com' })] },
    helpRoomReport: { count: async () => 3 },
    practiceSession: { findMany: async () => [{ id: 's1' }, { id: 's2' }] },
    dssCoachFeedback: { findMany: async () => [{ sessionId: 's1' }] },
    // External purchase claims waiting (15 Dec 2026).
    dssExternalPurchaseClaim: { count: async () => 4 },
  };
  const badges = await getAdminNavBadges(db, 'org-1');
  assert.deepEqual(badges, { applications: 2, helpRoomReports: 3, overdueFeedback: 1, pendingClaims: 4 });
  assert.equal(totalNavBadge(badges), 10);

  const broken = {
    lead: { findMany: async () => { throw new Error('down'); } },
    helpRoomReport: { count: async () => { throw new Error('down'); } },
    practiceSession: { findMany: async () => { throw new Error('down'); } },
    dssCoachFeedback: { findMany: async () => [] },
  };
  const degraded = await getAdminNavBadges(broken, 'org-1');
  assert.deepEqual(degraded, { applications: null, helpRoomReports: null, overdueFeedback: null, pendingClaims: null });
  assert.equal(totalNavBadge(degraded), 0);
});

test('safeAdminQuery isolates failures with a fallback', async () => {
  const ok = await safeAdminQuery('x', [], async () => [1]);
  assert.deepEqual(ok, { value: [1], unavailable: false });
  const bad = await safeAdminQuery('x', [], async () => { throw new Error('P2021'); });
  assert.deepEqual(bad, { value: [], unavailable: true });
});

test('application actions are a closed set mapping to Lead statuses', () => {
  assert.equal(isApplicationAction('contacted'), true);
  assert.equal(isApplicationAction('delete'), false);
  assert.equal(APPLICATION_ACTION_STATUS.approve, 'QUALIFIED');
  assert.equal(APPLICATION_ACTION_STATUS.decline, 'LOST');
  assert.equal(APPLICATION_ACTION_STATUS.reopen, 'NEW');
});

test('overview dominant action deep-links to Applications, not Students', () => {
  const base = {
    newEnquiries: 0, newMasterclass: 0, pendingApplications: 0, staleBalances: 0,
    outstandingKobo: 0, certifiedReadyForPlacement: 0, activeEmployers: 0,
    sprintPublished: true, flagshipPublished: true, totalStudents: 5, helpRoomReports: 0,
  };
  assert.equal(pickDominantAction({ ...base, newEnquiries: 1 }).href, '/dss/admin/applications');
  assert.equal(pickDominantAction({ ...base, newMasterclass: 1 }).href, '/dss/admin/applications');
  assert.equal(pickDominantAction({ ...base, pendingApplications: 1 }).href, '/dss/admin/applications');
});

test('hamburger nav: menu button, current section, badges, closes on select; desktop chips kept', () => {
  const nav = read('src/app/dss/admin/DSSAdminNav.tsx');
  assert.match(nav, /aria-expanded=\{open\}/);
  assert.match(nav, /md:hidden/);
  assert.match(nav, /hidden flex-wrap items-center gap-2 pb-3 md:flex/);
  assert.match(nav, /onClick=\{\(\) => setOpen\(false\)\}/);
  assert.match(nav, /Escape/);
  assert.match(nav, /min-h-\[48px\]/);
  assert.match(nav, /min-h-\[56px\]/);
  assert.match(nav, /\/dss\/admin\/applications/);
  assert.match(nav, /badgeKey: 'applications'/);
  assert.match(nav, /badgeKey: 'helpRoomReports'/);
  assert.match(nav, /badgeKey: 'overdueFeedback'/);
  // No horizontal chip scroll on phones any more.
  assert.doesNotMatch(nav, /overflow-x-auto/);
});

test('students page: applications strip first, list before comp form, search present', () => {
  const page = read('src/app/dss/admin/students/page.tsx');
  assert.match(page, /New applications \(/);
  assert.ok(page.indexOf('/dss/admin/applications') < page.indexOf('<StudentsTable'));
  assert.ok(page.indexOf('<StudentsTable') < page.indexOf('<CompEnrolmentPanel'));
  const table = read('src/app/dss/admin/students/StudentsTable.tsx');
  assert.match(table, /Search students by name or email/);
  const client = read('src/app/dss/admin/applications/ApplicationsClient.tsx');
  assert.match(client, /Search applicants by name, email or phone/);
  assert.match(client, /Mark contacted/);
  assert.match(client, /Decline kindly/);
  assert.match(client, /Enrol \/ grant access/);
});

test('every admin page failure-isolates its queries (no unguarded page query)', () => {
  const guarded = [
    'src/app/dss/admin/emails/page.tsx',
    'src/app/dss/admin/students/page.tsx',
    'src/app/dss/admin/assessments/page.tsx',
    'src/app/dss/admin/resources/page.tsx',
    'src/app/dss/admin/roleplays/page.tsx',
    'src/app/dss/admin/applications/page.tsx',
  ];
  for (const file of guarded) {
    const src = read(file);
    assert.match(src, /safeAdminQuery|listDssApplications/, file);
    assert.match(src, /AdminNotAvailable/, file);
    assert.doesNotMatch(src, /Error: No organization found/, file);
  }
  // The Email tab crasher specifically: log query guarded, raw render
  // errors never shown.
  const emails = read('src/app/dss/admin/emails/page.tsx');
  assert.match(emails, /safeAdminQuery\('email delivery log'/);
  assert.doesNotMatch(emails, /Error rendering/);
  // Help room was already guarded; cohorts/courses/placement are
  // client pages with error states over guarded APIs.
  assert.match(read('src/app/dss/admin/help-room/page.tsx'), /loadError/);
  assert.match(read('src/app/dss/admin/cohorts/page.tsx'), /setError/);
  assert.match(read('src/app/dss/admin/courses/page.tsx'), /setError/);
  assert.match(read('src/app/dss/admin/placement/PlacementBoard.tsx'), /setError/);
  // Overview aggregates were already failure-isolated per section.
  assert.match(read('src/lib/dss/admin-overview.ts'), /unavailableSet/);
});

test('applications API is admin-guarded and DSS-namespace-scoped', () => {
  const route = read('src/app/api/dss/admin/applications/route.ts');
  assert.match(route, /requireDssAdmin/);
  assert.match(route, /classifyDssLead/);
  assert.doesNotMatch(route, /organizationId: body/);
  // The org stamp on DSS leads is an unordered findFirst guess from the
  // public apply paths; rejecting cross-org DSS leads hid real
  // applicants (Mariam Bala, 11 Dec 2026). Classification is the gate.
  assert.doesNotMatch(route, /lead\.organizationId !== admin\.organizationId/);
});

test('TransactionalEmailLog migration is idempotent and additive', () => {
  const sql = read('prisma/migrations/20261211_transactional_email_log/migration.sql');
  assert.match(sql, /CREATE TABLE IF NOT EXISTS "TransactionalEmailLog"/);
  assert.doesNotMatch(sql, /DROP|DELETE|ALTER TABLE .* DROP/);
});

test('Mariam test: lead-only applicant from the older path, no readiness check, still appears by name', async () => {
  // Older apply path (POST /api/dss/apply): Lead + qualification, NO
  // DssReadinessCheck row. She must surface in Applications + Overview
  // with contact route and a next action — never invisible.
  const olderPathLead = lead({
    source: 'DSS 4-Week Sprint Application',
    message: 'Flagship 4-Week Sprint Application | Route: Remote Sales Starter | Experience: None | Timezone: Africa/Lagos | Goal: remote job | Sponsorship: Self-funded',
    qualificationData: {
      need: 'remote job',
      authority: 'Self-funded',
      customData: JSON.stringify({
        programme: 'DSS Four-Week Remote Sales Sprint',
        route: 'Remote Sales Starter',
        salesExperience: 'None',
        timezone: 'Africa/Lagos',
        stage: 'APPLICATION_RECEIVED',
      }),
    },
  });
  const db = {
    lead: { findMany: async () => [olderPathLead] },
    dssReadinessCheck: { findMany: async () => [] },
  };
  const result = await listDssApplications(db, 'org-1');
  assert.equal(result.applications.length, 1);
  const [mariam] = result.applications;
  assert.equal(mariam.name, 'Mariam Bala');
  assert.equal(mariam.readiness, null);
  assert.equal(mariam.needsAction, true);
  assert.equal(mariam.phone, '+2348000000000');
  assert.equal(mariam.programme, 'DSS Four-Week Remote Sales Sprint');

  const client = read('src/app/dss/admin/applications/ApplicationsClient.tsx');
  assert.match(client, /Readiness check not taken yet — invite them/);
  assert.match(client, /Invite to readiness check/);
  const overview = read('src/app/dss/admin/page.tsx');
  assert.match(overview, /People waiting for you/);
  assert.match(overview, /waitingPeople\.map/);
  assert.match(overview, /person\.name/);
});

test('readiness-only person (no Lead row) is unioned in, deduped by email', () => {
  const rows = shapeApplications(
    [lead({})],
    [
      { id: 'r1', leadId: null, email: 'mariam@example.com', name: 'Mariam Bala', result: 'READY', supportFlags: '[]', sponsoredInterest: false, createdAt: new Date() },
      { id: 'r2', leadId: null, email: 'solo@example.com', name: 'Solo Applicant', result: 'NOT_YET', supportFlags: '[]', sponsoredInterest: false, createdAt: new Date() },
    ],
  );
  assert.equal(rows.length, 2);
  const solo = rows.find((r) => r.email === 'solo@example.com');
  assert.equal(solo.readinessOnly, true);
  assert.equal(solo.needsAction, true);
  assert.equal(solo.readiness.resultLabel, 'Not yet ready');
});

test('cohorts: at-risk deduped per student, feedback/forms collapsed, readiness points to Applications', () => {
  const api = read('src/app/api/dss/admin/cohorts/route.ts');
  assert.match(api, /atRiskByStudent/);
  const page = read('src/app/dss/admin/cohorts/page.tsx');
  assert.match(page, /<details className=\{card\} open=\{data\.slaQueue\.some/);
  assert.match(page, /Coach feedback queue — \{data\.slaQueue\.length\} waiting/);
  assert.match(page, /Create a cohort \(form\)/);
  assert.match(page, /\/dss\/admin\/applications/);
  assert.doesNotMatch(page, /None yet — they arrive with applications/);
});

test('chart shaping: weekly buckets, funnel percents, score bands are exact', () => {
  const { weeklyTrend, funnelSteps, scoreBuckets, sharePercent } = require('../src/lib/dss/admin-charts.ts');
  const now = new Date('2026-12-11T12:00:00Z'); // Friday
  const weekly = weeklyTrend(
    [new Date('2026-12-11T10:00:00Z'), new Date('2026-12-08T10:00:00Z'), new Date('2026-11-20T10:00:00Z')],
    [new Date('2026-12-10T10:00:00Z')],
    now,
    4,
  );
  assert.equal(weekly.length, 4);
  assert.equal(weekly[3].applications, 2);
  assert.equal(weekly[3].enrolments, 1);
  assert.equal(weekly.reduce((n, w) => n + w.applications, 0), 3);

  const funnel = funnelSteps({ applied: 10, enrolled: 4, started: 3, finished: 2, certified: 1, placed: 1 });
  assert.deepEqual(funnel.map((f) => f.label), ['Applied', 'Enrolled', 'Started lessons', 'Finished lessons', 'Certified', 'Placed']);
  assert.equal(funnel[1].percentOfTop, 40);

  assert.deepEqual(scoreBuckets([10, 55, 72, 90, 100]).map((b) => b.count), [1, 1, 1, 2]);
  assert.equal(sharePercent(1, 0), null);
  assert.equal(sharePercent(3, 4), 75);
});

test('graphical home: charts with numbers beside visuals, honest empties, tap-throughs', () => {
  const charts = read('src/app/dss/admin/OverviewCharts.tsx');
  for (const title of [
    'From application to placement',
    'Completion vs 80% target',
    'Applications & enrolments by week',
    'Money in vs money still to come',
    'Programme mix',
    'Practice drill scores',
    'Cohort seats filled',
  ]) assert.ok(charts.includes(title), title);
  assert.match(charts, /No data yet — the first application will appear here/);
  assert.match(charts, /aria-label/);
  assert.doesNotMatch(charts, /recharts|chart\.js|victory|nivo/);
  const page = read('src/app/dss/admin/page.tsx');
  assert.match(page, /The school in pictures/);
  // People stay above the charts.
  assert.ok(page.indexOf('People waiting for you') < page.indexOf('The school in pictures'));
  // Admissions email button lands on the working Applications surface.
  const apply = read('src/app/api/dss/apply/route.ts');
  assert.match(apply, /Open Admissions Queue/);
  assert.match(apply, /closecrafthq\.com\/dss\/admin\/applications/);
  assert.doesNotMatch(apply, /closecrafthq\.com\/dss\/admin\/students/);
});

/* ---- Manual accept / scholarship (11 Dec 2026) ---- */
const { acceptApplication, getScholarshipSeats } = require('../src/lib/dss/admin-accept.ts');

function fakeDb(seed = {}) {
  const store = {
    user: [], studentProfile: [], cohort: [], enrollment: [], lead: [],
    auditLog: [], revenueAction: [], dssPod: [], dssClaimToken: [],
    course: [], module: [], lesson: [], modulePrerequisite: [],
    ...seed,
  };
  let seq = 0;
  const match = (row, where = {}) =>
    Object.entries(where).every(([key, cond]) => {
      if (key === 'OR') return cond.some((w) => match(row, w));
      if (key === 'NOT') return !match(row, cond);
      if (cond && typeof cond === 'object' && !(cond instanceof Date)) {
        if ('in' in cond) return cond.in.includes(row[key]);
        if ('not' in cond) return row[key] !== cond.not;
        if ('contains' in cond) return String(row[key] || '').includes(cond.contains);
        if ('startsWith' in cond) return String(row[key] || '').startsWith(cond.startsWith);
        if ('gte' in cond) return new Date(row[key]) >= cond.gte;
        return true; // nested relation filters unused in these tests
      }
      return row[key] === cond;
    });
  const table = (name) => ({
    findUnique: async ({ where }) => {
      const key = Object.keys(where)[0];
      if (key === 'studentId_cohortId') {
        return store[name].find((r) => r.studentId === where[key].studentId && r.cohortId === where[key].cohortId) || null;
      }
      return store[name].find((r) => r[key] === where[key]) || null;
    },
    findFirst: async ({ where } = {}) => store[name].find((r) => match(r, where)) || null,
    findMany: async ({ where } = {}) => store[name].filter((r) => match(r, where)),
    count: async ({ where } = {}) => store[name].filter((r) => match(r, where)).length,
    create: async ({ data }) => {
      const row = { id: `${name}-${++seq}`, createdAt: new Date(), ...data };
      store[name].push(row);
      return row;
    },
    update: async ({ where, data }) => {
      const row = store[name].find((r) => r.id === where.id);
      Object.assign(row, data);
      return row;
    },
    updateMany: async ({ where, data }) => {
      const rows = store[name].filter((r) => match(r, where));
      rows.forEach((r) => Object.assign(r, data));
      return { count: rows.length };
    },
  });
  const db = { _store: store };
  for (const name of Object.keys(store)) db[name] = table(name);
  return db;
}

const mariamLead = { id: 'lead-mariam', name: 'Mariam Bala', email: 'mariam@example.com' };
const acceptInput = (over = {}) => ({
  lead: mariamLead, organizationId: 'org-1', actorUserId: 'admin-1',
  actorRole: 'OWNER', programme: 'SPRINT', mode: 'standard', ...over,
});

test('accept: account created via claim flow, enrolled, status WON, audit-logged; double-tap idempotent', async () => {
  const db = fakeDb({
    lead: [{ ...mariamLead, status: 'NEW' }],
    cohort: [{ id: 'cohort-1', name: 'January 2027 Cohort 1', organizationId: 'org-1', programme: 'SPRINT', status: 'OPEN', cap: 45, sponsoredSeats: 2, startDate: new Date('2027-01-11') }],
  });
  const result = await acceptApplication(db, acceptInput());
  assert.equal(result.ok, true);
  assert.equal(result.alreadyAccepted, false);
  assert.equal(result.accountCreated, true);
  assert.ok(result.claimToken, 'claim token issued for the welcome email');
  assert.equal(db._store.enrollment.length, 1);
  assert.equal(db._store.enrollment[0].source, 'COMP');
  assert.equal(db._store.enrollment[0].funding, 'SELF');
  assert.equal(db._store.lead[0].status, 'WON');
  assert.ok(db._store.auditLog.some((a) => a.action === 'DSS_APPLICATION_ACCEPTED'));

  const again = await acceptApplication(db, acceptInput());
  assert.equal(again.ok, true);
  assert.equal(again.alreadyAccepted, true);
  assert.equal(again.claimToken, null);
  assert.equal(db._store.enrollment.length, 1, 'never double-enrols');
  assert.equal(db._store.user.length, 1, 'never duplicates the account');
});

test('scholarship: seat allocated + decrements honestly; no seats refuses plainly, writes nothing', async () => {
  const db = fakeDb({
    lead: [{ ...mariamLead, status: 'NEW' }],
    cohort: [{ id: 'cohort-1', name: 'January 2027 Cohort 1', organizationId: 'org-1', programme: 'SPRINT', status: 'OPEN', cap: 45, sponsoredSeats: 1, startDate: new Date('2027-01-11') }],
  });
  const before = await getScholarshipSeats(db, 'org-1', 'SPRINT');
  assert.equal(before.available, 1);

  const result = await acceptApplication(db, acceptInput({ mode: 'scholarship-full' }));
  assert.equal(result.ok, true);
  assert.equal(result.funding, 'SPONSORED_FULL');
  assert.equal(result.seatsRemaining, 0);
  assert.equal(db._store.enrollment[0].cohortId, 'cohort-1', 'stays in the sponsored cohort');
  const after = await getScholarshipSeats(db, 'org-1', 'SPRINT');
  assert.equal(after.available, 0);
  assert.equal(after.allocated, 1);

  // Double-tap on scholarship: already accepted, seat not double-used.
  const again = await acceptApplication(db, acceptInput({ mode: 'scholarship-full' }));
  assert.equal(again.alreadyAccepted, true);
  assert.equal((await getScholarshipSeats(db, 'org-1', 'SPRINT')).allocated, 1);

  // Next applicant: no seats left → plain refusal, nothing written.
  const db2 = fakeDb({
    lead: [{ id: 'lead-2', name: 'Second Applicant', email: 'second@example.com', status: 'NEW' }],
    cohort: [{ id: 'cohort-1', name: 'January 2027 Cohort 1', organizationId: 'org-1', programme: 'SPRINT', status: 'OPEN', cap: 45, sponsoredSeats: 1, startDate: new Date('2027-01-11') }],
    enrollment: [{ id: 'e1', studentId: 's1', cohortId: 'cohort-1', courseId: 'c1', status: 'ACTIVE', funding: 'SPONSORED_FULL' }],
  });
  const refused = await acceptApplication(db2, acceptInput({
    lead: { id: 'lead-2', name: 'Second Applicant', email: 'second@example.com' },
    mode: 'scholarship-partial',
  }));
  assert.equal(refused.ok, false);
  assert.equal(refused.reason, 'NO_SCHOLARSHIP_SEATS');
  assert.match(refused.message, /sponsored seats .* are taken/);
  assert.equal(db2._store.enrollment.length, 1, 'nothing written on refusal');
  assert.equal(db2._store.lead[0].status, 'NEW');
});

test('accept UI: confirm dialog summarises, already-accepted disabled, decline toggle', () => {
  const client = read('src/app/dss/admin/applications/ApplicationsClient.tsx');
  assert.match(client, /Accept application/);
  assert.match(client, /Accept with scholarship/);
  assert.match(client, /Yes, accept/);
  assert.match(client, /account is created for/);
  assert.match(client, /sponsored seat/);
  assert.match(client, /Accepted and enrolled/);
  assert.match(client, /Open a kind decline email draft/);
  const route = read('src/app/api/dss/admin/applications/route.ts');
  assert.match(route, /acceptApplication/);
  assert.match(route, /sendClaimWelcomeEmail/);
  assert.doesNotMatch(route, /charity/i);
});


test('REGRESSION: applicant stamped with findFirst org appears for admin in a different org', async () => {
  // Production shape 11 Dec 2026 (screenshot 17:32 WAT, "No
  // applications yet"): POST /api/dss/apply stamped Mariam's lead with
  // db.organization.findFirst() — some other organisation — while the
  // admin session carried Emmanuel's membership org. The read query
  // succeeded and returned zero. This fake APPLIES the where clause
  // (the previous fake ignored it, which is how this shipped).
  const mariam = lead({
    source: 'DSS 4-Week Sprint Application',
    organizationId: 'org-first-in-table',
    message: 'Flagship 4-Week Sprint Application | Route: Remote Sales Starter | Experience: None | Sponsorship: Nil',
    qualificationData: {
      need: 'learn sales',
      authority: 'Self-funded',
      customData: JSON.stringify({ programme: 'DSS Four-Week Remote Sales Sprint', route: 'Remote Sales Starter' }),
    },
  });
  const tenantLead = lead({ id: 'lead-tenant', email: 'tenant@example.com', source: 'Meta Ads', organizationId: 'org-admin-session' });
  const rows = [mariam, tenantLead];
  const applyWhere = (where) => rows.filter((r) => {
    if (where.source?.startsWith && !String(r.source).startsWith(where.source.startsWith)) return false;
    if (where.status && r.status !== where.status) return false;
    if (where.OR && !where.OR.some((c) => r.organizationId === c.organizationId)) return false;
    if ('organizationId' in where && r.organizationId !== where.organizationId) return false;
    return true;
  });
  const db = {
    lead: {
      findMany: async ({ where }) => applyWhere(where),
      count: async ({ where }) => applyWhere(where).length,
    },
    dssReadinessCheck: { findMany: async () => [] },
  };
  const result = await listDssApplications(db, 'org-admin-session');
  assert.equal(result.unavailable, false);
  assert.equal(result.applications.length, 1);
  assert.equal(result.applications[0].name, 'Mariam Bala');
  assert.equal(result.newCount, 1);
  assert.equal(await countNewDssApplications(db, 'org-admin-session'), 1);

  // Overview admissions counts use the same namespace scope.
  const overview = read('src/lib/dss/admin-overview.ts');
  assert.doesNotMatch(overview, /organizationId, status: 'NEW', source: \{ startsWith: 'DSS' \}/);
  assert.doesNotMatch(overview, /OR: \[\{ organizationId \}, \{ organizationId: null \}\]/);
  // Write paths stamp the deterministic DSS home org, not findFirst.
  for (const file of [
    'src/app/api/dss/apply/route.ts',
    'src/app/dss/apply/actions.ts',
    'src/app/dss/clinic/actions.ts',
    'src/lib/dss/affiliate-store.ts',
  ]) {
    const src = read(file);
    assert.match(src, /resolveDssOrganizationId/, file);
    assert.doesNotMatch(src, /organization\.findFirst/, file);
  }
  // Empty state still distinguishes query failure from nobody waiting.
  const page = read('src/app/dss/admin/applications/page.tsx');
  assert.match(page, /result\.unavailable \? \(\s*<AdminNotAvailable/);
});
