/**
 * DSS Stage 5 placement acceptance (11 Dec 2026).
 *
 * Behavioural tests with an in-memory fake db for the hard gate:
 * only certified students (12/16) enter the talent pool or get
 * placed — enforced in the service layer, so the API cannot place
 * an uncertified student. Plus employer CRUD guards, placement
 * lifecycle transitions, org isolation, and the plain-language
 * student view at every stage. Static checks pin the surfaces.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('tsx/cjs');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const {
  PlacementError,
  createEmployer,
  updateEmployer,
  createPlacement,
  updatePlacementStatus,
  listTalentPool,
  getStudentPlacementView,
  getCertificationState,
} = require('../src/lib/dss/placement.ts');

function matches(row, where) {
  return Object.entries(where || {}).every(([key, cond]) => {
    if (cond && typeof cond === 'object' && !Array.isArray(cond) && !(cond instanceof Date)) {
      if (Array.isArray(cond.in)) return cond.in.includes(row[key]);
      return Object.entries(cond).every(([subKey, subVal]) => row[subKey] === subVal);
    }
    return row[key] === cond;
  });
}

function makeDb(seed = {}) {
  const tables = {
    studentProfile: seed.students || [],
    verifiableCredential: seed.credentials || [],
    certificationAttempt: seed.attempts || [],
    placementEmployer: seed.employers || [],
    placement: seed.placements || [],
    auditLog: [],
  };
  let seq = 0;
  const table = (name) => ({
    findUnique: async ({ where }) => tables[name].find((r) => matches(r, where)) || null,
    findFirst: async ({ where } = {}) => tables[name].find((r) => matches(r, where)) || null,
    findMany: async ({ where } = {}) => tables[name].filter((r) => matches(r, where)),
    create: async ({ data }) => {
      const row = { id: `${name}-${++seq}`, createdAt: new Date(), ...data };
      tables[name].push(row);
      return row;
    },
    update: async ({ where, data }) => {
      const row = tables[name].find((r) => matches(r, where));
      Object.assign(row, data);
      return row;
    },
  });
  return {
    tables,
    studentProfile: table('studentProfile'),
    verifiableCredential: table('verifiableCredential'),
    certificationAttempt: table('certificationAttempt'),
    placementEmployer: table('placementEmployer'),
    placement: table('placement'),
    auditLog: table('auditLog'),
  };
}

const ORG = 'org-1';
const certifiedStudent = {
  id: 'stu-cert',
  userId: 'user-cert',
  organizationId: ORG,
  track: 'CLOSER',
  user: { id: 'user-cert', name: 'Adaeze Certified', email: 'adaeze@example.com' },
  portfolio: [{ id: 'p1', title: 'Call recording', url: 'https://example.com/a' }],
  placements: [],
};
const uncertifiedStudent = {
  id: 'stu-new',
  userId: 'user-new',
  organizationId: ORG,
  track: 'SETTER',
  user: { id: 'user-new', name: 'New Student', email: 'new@example.com' },
  portfolio: [],
  placements: [],
};
const credential = {
  id: 'cred-1',
  userId: 'user-cert',
  status: 'ACTIVE',
  verifiedScore: 14,
};
const employer = {
  id: 'emp-1',
  organizationId: ORG,
  name: 'Lekki Homes Realty',
  type: 'CLOSECRAFT_CLIENT',
  rolesNeeded: 'BOTH',
  status: 'ACTIVE',
};

function seedDb() {
  return makeDb({
    students: [structuredClone(certifiedStudent), structuredClone(uncertifiedStudent)],
    credentials: [structuredClone(credential)],
    employers: [structuredClone(employer)],
  });
}

test('certification gate: credential at/above 12 passes, below or revoked does not', async () => {
  const db = seedDb();
  const state = await getCertificationState(db, certifiedStudent);
  assert.equal(state.certified, true);
  assert.equal(state.score, 14);

  const below = makeDb({
    credentials: [{ id: 'c', userId: 'user-cert', status: 'ACTIVE', verifiedScore: 11 }],
  });
  assert.equal((await getCertificationState(below, certifiedStudent)).certified, false);

  const revoked = makeDb({
    credentials: [{ id: 'c', userId: 'user-cert', status: 'REVOKED', verifiedScore: 15 }],
  });
  assert.equal((await getCertificationState(revoked, certifiedStudent)).certified, false);

  const attempt = makeDb({
    attempts: [{ id: 'a', studentId: 'stu-cert', status: 'PASSED' }],
  });
  const attemptState = await getCertificationState(attempt, certifiedStudent);
  assert.equal(attemptState.certified, true);
  assert.equal(attemptState.source, 'attempt');
});

test('talent pool contains certified students only', async () => {
  const db = seedDb();
  const pool = await listTalentPool(db, ORG);
  assert.equal(pool.length, 1);
  assert.equal(pool[0].studentId, 'stu-cert');
  assert.equal(pool[0].score, 14);
  assert.equal(pool[0].portfolioCount, 1);
});

test('uncertified student cannot be placed, even via the service/API path', async () => {
  const db = seedDb();
  await assert.rejects(
    createPlacement(db, {
      organizationId: ORG,
      studentId: 'stu-new',
      employerId: 'emp-1',
      role: 'SETTER',
    }),
    (err) => err instanceof PlacementError && err.code === 'STUDENT_NOT_CERTIFIED',
  );
  assert.equal(db.tables.placement.length, 0);
});

test('certified student can be placed; pay recorded, employer pays directly', async () => {
  const db = seedDb();
  const placement = await createPlacement(db, {
    organizationId: ORG,
    actorUserId: 'admin-1',
    studentId: 'stu-cert',
    employerId: 'emp-1',
    role: 'CLOSER',
    startDate: '2027-02-01',
    endDate: '2027-02-26',
    payAmount: 200000,
    payCurrency: 'NGN',
  });
  assert.equal(placement.status, 'PROPOSED');
  assert.equal(placement.payAmount, 200000);
  assert.ok(db.tables.auditLog.some((row) => row.action === 'DSS_PLACEMENT_CREATED'));

  // A second live placement for the same student is refused.
  await assert.rejects(
    createPlacement(db, {
      organizationId: ORG,
      studentId: 'stu-cert',
      employerId: 'emp-1',
      role: 'SETTER',
    }),
    (err) => err.code === 'STUDENT_ALREADY_PLACED',
  );
});

test('placement lifecycle: proposed → active → completed; terminal states locked', async () => {
  const db = seedDb();
  const placement = await createPlacement(db, {
    organizationId: ORG,
    studentId: 'stu-cert',
    employerId: 'emp-1',
    role: 'SETTER',
  });
  const active = await updatePlacementStatus(db, {
    organizationId: ORG,
    placementId: placement.id,
    status: 'ACTIVE',
  });
  assert.ok(active.startDate instanceof Date);
  const completed = await updatePlacementStatus(db, {
    organizationId: ORG,
    placementId: placement.id,
    status: 'COMPLETED',
  });
  assert.ok(completed.endDate instanceof Date);
  await assert.rejects(
    updatePlacementStatus(db, {
      organizationId: ORG,
      placementId: placement.id,
      status: 'ACTIVE',
    }),
    (err) => err.code === 'PLACEMENT_TRANSITION_INVALID',
  );
});

test('org isolation: employer and student from another org are refused', async () => {
  const db = seedDb();
  await assert.rejects(
    createPlacement(db, {
      organizationId: 'org-other',
      studentId: 'stu-cert',
      employerId: 'emp-1',
      role: 'SETTER',
    }),
    (err) => err.code === 'EMPLOYER_NOT_FOUND',
  );
  await assert.rejects(
    updateEmployer(db, { organizationId: 'org-other', employerId: 'emp-1', status: 'PAUSED' }),
    (err) => err.code === 'EMPLOYER_NOT_FOUND',
  );
});

test('paused employer cannot receive a placement; employer CRUD validates', async () => {
  const db = seedDb();
  await updateEmployer(db, { organizationId: ORG, employerId: 'emp-1', status: 'PAUSED' });
  await assert.rejects(
    createPlacement(db, {
      organizationId: ORG,
      studentId: 'stu-cert',
      employerId: 'emp-1',
      role: 'SETTER',
    }),
    (err) => err.code === 'EMPLOYER_NOT_ACTIVE',
  );
  await assert.rejects(
    createEmployer(db, { organizationId: ORG, name: '  ' }),
    (err) => err.code === 'EMPLOYER_NAME_REQUIRED',
  );
  const created = await createEmployer(db, {
    organizationId: ORG,
    name: 'New Agency',
    type: 'EXTERNAL',
    rolesNeeded: 'SETTER',
  });
  assert.equal(created.status, undefined); // DB default ACTIVE in production
});

test('student view: plain-language next step at every stage, no dead ends', async () => {
  const db = seedDb();
  const notCertified = await getStudentPlacementView(db, 'user-new');
  assert.equal(notCertified.stage, 'NOT_CERTIFIED');
  assert.match(notCertified.whatToExpect, /12 of 16/);
  assert.ok(notCertified.nextStepHref);

  const inPool = await getStudentPlacementView(db, 'user-cert');
  assert.equal(inPool.stage, 'IN_POOL');
  assert.match(inPool.whatToExpect, /not guaranteed/);
  assert.match(inPool.whoseMove, /Our move/);

  await createPlacement(db, {
    organizationId: ORG,
    studentId: 'stu-cert',
    employerId: 'emp-1',
    role: 'CLOSER',
    payAmount: 200000,
    payCurrency: 'NGN',
  });
  // Fake db has no relations; attach employer the way Prisma include would.
  db.tables.placement[0].employer = { id: 'emp-1', name: 'Lekki Homes Realty' };
  const proposed = await getStudentPlacementView(db, 'user-cert');
  assert.equal(proposed.stage, 'PROPOSED');
  assert.match(proposed.headline, /Lekki Homes Realty/);
  assert.match(proposed.whatToExpect, /paid to you directly/);
});

test('surfaces are wired: admin board, student page, nav, honest public copy', () => {
  const api = read('src/app/api/dss/admin/placement/route.ts');
  assert.match(api, /requireDssAdmin/);
  const adminNav = read('src/app/dss/admin/DSSAdminNav.tsx');
  assert.match(adminNav, /\/dss\/admin\/placement/);
  const traineeNav = read('src/app/dss/(trainee)/TraineeNavClient.tsx');
  assert.match(traineeNav, /\/dss\/placement/);
  assert.match(traineeNav, /Work Placement/);
  const studentPage = read('src/app/dss/(trainee)/placement/page.tsx');
  assert.match(studentPage, /getStudentPlacementView/);
  // Public placement copy must stay honest: not guaranteed.
  // Re-pinned 11 Dec 2026: pricing-ladder landing rewrite replaced the
  // old FAQ wording with this line; same honest meaning.
  const landing = read('src/app/dss/DSSLandingClient.tsx');
  assert.match(landing, /We do not guarantee jobs, placements or client work\./);
  // Schema + migration are additive.
  const schema = read('prisma/schema.prisma');
  assert.match(schema, /model PlacementEmployer/);
  assert.match(schema, /model Placement \{/);
  const migration = read('prisma/migrations/20261211_dss_stage5_placement/migration.sql');
  assert.match(migration, /CREATE TABLE IF NOT EXISTS "PlacementEmployer"/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS "Placement"/);
  assert.doesNotMatch(migration, /DROP TABLE|DROP COLUMN/);
});
