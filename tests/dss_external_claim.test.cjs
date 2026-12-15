const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
require('tsx/cjs');
const {
  validateExternalClaimInput,
  normalizeOrderReference,
  submitExternalClaim,
  approveExternalClaim,
  rejectExternalClaim,
  countPendingExternalClaims,
} = require('../src/lib/dss/external-claim.ts');
const { renderDSSEmail } = require('../src/lib/email/templates/dss.ts');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

function fakeDb() {
  const claims = [];
  const users = [];
  let seq = 0;
  const db = {
    claims,
    users,
    dssExternalPurchaseClaim: {
      findUnique: async ({ where }) => {
        if (where.id) return claims.find((c) => c.id === where.id) || null;
        const { provider, orderReference } = where.provider_orderReference;
        return claims.find((c) => c.provider === provider && c.orderReference === orderReference) || null;
      },
      create: async ({ data }) => {
        if (claims.some((c) => c.provider === data.provider && c.orderReference === data.orderReference)) {
          const err = new Error('unique'); err.code = 'P2002'; throw err;
        }
        const row = { id: `claim_${++seq}`, createdAt: new Date(), updatedAt: new Date(), duplicateEnrolment: false, ...data };
        claims.push(row);
        return row;
      },
      update: async ({ where, data }) => {
        const row = claims.find((c) => c.id === where.id);
        Object.assign(row, data);
        return row;
      },
      updateMany: async ({ where, data }) => {
        const row = claims.find((c) => c.id === where.id);
        if (!row) return { count: 0 };
        const statuses = where.status?.in || [where.status];
        if (!statuses.includes(row.status)) return { count: 0 };
        Object.assign(row, data);
        return { count: 1 };
      },
      findMany: async () => [...claims],
      count: async ({ where }) => claims.filter((c) => c.status === where.status).length,
    },
    user: {
      findUnique: async ({ where }) => users.find((u) => u.email === where.email) || null,
      create: async ({ data }) => {
        const row = { id: `user_${users.length + 1}`, ...data };
        users.push(row);
        return row;
      },
    },
  };
  return db;
}

const baseInput = {
  provider: 'nestuge',
  email: ' Adeola@Example.com ',
  name: 'Adeola Bello',
  orderReference: ' nst-1001 ',
  programmeSlug: 'dss-career-sprint',
};

test('validation normalizes provider, email and reference; rejects bad input', () => {
  const ok = validateExternalClaimInput(baseInput);
  assert.equal(ok.ok, true);
  assert.equal(ok.value.provider, 'NESTUGE');
  assert.equal(ok.value.email, 'adeola@example.com');
  assert.equal(ok.value.orderReference, 'NST-1001');
  assert.equal(normalizeOrderReference('# ab 12 '), 'AB12');
  assert.equal(validateExternalClaimInput({ ...baseInput, provider: 'gumroad' }).ok, false);
  assert.equal(validateExternalClaimInput({ ...baseInput, email: 'not-an-email' }).ok, false);
  assert.equal(validateExternalClaimInput({ ...baseInput, orderReference: 'x' }).ok, false);
  assert.equal(validateExternalClaimInput({ ...baseInput, programmeSlug: 'dss-nope' }).ok, false);
});

test('submit creates one pending claim; resubmit returns it, never a second', async () => {
  const db = fakeDb();
  const first = await submitExternalClaim(db, baseInput);
  assert.equal(first.ok, true);
  assert.equal(first.duplicate, false);
  assert.equal(first.claim.status, 'PENDING');
  const again = await submitExternalClaim(db, { ...baseInput, orderReference: 'NST-1001' });
  assert.equal(again.ok, true);
  assert.equal(again.duplicate, true);
  assert.equal(again.claim.id, first.claim.id);
  assert.equal(db.claims.length, 1);
  assert.equal(await countPendingExternalClaims(db), 1);
});

test('same reference under different email is a conflict, details not revealed', async () => {
  const db = fakeDb();
  await submitExternalClaim(db, baseInput);
  const clash = await submitExternalClaim(db, { ...baseInput, email: 'other@example.com' });
  assert.equal(clash.ok, false);
  assert.equal(clash.reason, 'CONFLICT');
  assert.ok(!clash.error.includes('adeola@example.com'));
  assert.equal(db.claims.length, 1);
});

test('rejected claim reopens on resubmit with same details', async () => {
  const db = fakeDb();
  const first = await submitExternalClaim(db, baseInput);
  const rejected = await rejectExternalClaim(db, { claimId: first.claim.id, adminId: 'admin1', reason: 'Reference not found' });
  assert.equal(rejected.ok, true);
  assert.equal(rejected.claim.status, 'REJECTED');
  const reopened = await submitExternalClaim(db, baseInput);
  assert.equal(reopened.ok, true);
  assert.equal(reopened.reopened, true);
  assert.equal(reopened.claim.status, 'PENDING');
  assert.equal(reopened.claim.rejectionReason, null);
});

test('approve enrols once, issues magic token, second approve is a no-op', async () => {
  const db = fakeDb();
  db.users.push({ id: 'user_1', email: 'adeola@example.com', name: 'Adeola Bello' });
  const { claim } = await submitExternalClaim(db, baseInput);
  let activations = 0;
  const deps = {
    activate: async (input) => {
      activations += 1;
      assert.equal(input.email, 'adeola@example.com');
      assert.equal(input.productSlug, 'dss-career-sprint');
      assert.equal(input.reference, 'NESTUGE-NST-1001');
      assert.equal(input.paymentProviderLabel, 'Nestuge');
      return { activated: true, created: true, enrollmentId: 'enr_1' };
    },
    issueClaimToken: async () => 'magic-token',
  };
  const approved = await approveExternalClaim(db, { claimId: claim.id, adminId: 'admin1' }, deps);
  assert.equal(approved.ok, true);
  assert.equal(approved.claim.status, 'APPROVED');
  assert.equal(approved.enrollmentId, 'enr_1');
  assert.equal(approved.claimToken, 'magic-token');
  assert.equal(approved.alreadyEnrolled, false);

  const again = await approveExternalClaim(db, { claimId: claim.id, adminId: 'admin1' }, deps);
  assert.equal(again.ok, true);
  assert.equal(again.alreadyApproved, true);
  assert.equal(again.claimToken, null);
  assert.equal(activations, 1, 'enrolment activation runs exactly once');

  const rejectApproved = await rejectExternalClaim(db, { claimId: claim.id, adminId: 'admin1' });
  assert.equal(rejectApproved.ok, false);
});

test('already-enrolled buyer is flagged for duplicate-refund check', async () => {
  const db = fakeDb();
  db.users.push({ id: 'user_1', email: 'adeola@example.com' });
  const { claim } = await submitExternalClaim(db, { ...baseInput, provider: 'SELAR', orderReference: 'SLR-9' });
  const approved = await approveExternalClaim(db, { claimId: claim.id, adminId: 'admin1' }, {
    activate: async () => ({ activated: true, created: false, enrollmentId: 'enr_existing' }),
    issueClaimToken: async () => 'tok',
  });
  assert.equal(approved.ok, true);
  assert.equal(approved.alreadyEnrolled, true);
  assert.equal(approved.claim.duplicateEnrolment, true);
});

test('activation failure returns claim to pending, never loses it', async () => {
  const db = fakeDb();
  const { claim } = await submitExternalClaim(db, baseInput);
  const failed = await approveExternalClaim(db, { claimId: claim.id, adminId: 'admin1' }, {
    activate: async () => ({ activated: false, reason: 'NO_ORGANISATION' }),
    issueClaimToken: async () => 'tok',
  });
  assert.equal(failed.ok, false);
  assert.equal(db.claims[0].status, 'PENDING');
});

test('starter approval enrols into the Starter course and grants credit once', async () => {
  const db = fakeDb();
  const { claim } = await submitExternalClaim(db, { ...baseInput, programmeSlug: 'dss-starter' });
  const grants = [];
  const activations = [];
  const deps = {
    activate: async (input) => {
      activations.push(input);
      // activatePaidEnrolment creates the account + enrolment.
      if (!db.users.some((u) => u.email === input.email)) {
        db.users.push({ id: 'user_starter', email: input.email });
      }
      return { activated: true, created: true, enrollmentId: 'enroll_starter' };
    },
    grantCredit: async (dbArg, input) => { grants.push(input); return { id: 'credit_1' }; },
    issueClaimToken: async () => 'starter-token',
  };
  const approved = await approveExternalClaim(db, { claimId: claim.id, adminId: 'admin1' }, deps);
  assert.equal(approved.ok, true);
  assert.equal(approved.enrollmentId, 'enroll_starter', 'Starter approval enrols, like every programme');
  assert.equal(activations.length, 1);
  assert.equal(activations[0].productSlug, 'dss-starter');
  assert.equal(db.users.length, 1);
  assert.equal(grants.length, 1, 'external Starter purchase is a full purchase: credit granted');
  assert.equal(grants[0].sourceOrderReference, 'NESTUGE-NST-1001');
  assert.equal(grants[0].learnerEmail, 'adeola@example.com');
  // Second approval is a no-op: no second enrolment, no second credit.
  const again = await approveExternalClaim(db, { claimId: claim.id, adminId: 'admin1' }, deps);
  assert.equal(again.alreadyApproved, true);
  assert.equal(activations.length, 1);
  assert.equal(grants.length, 1);
});

test('claim emails render with honest next steps', () => {
  const received = renderDSSEmail('DSS-35', {
    first_name: 'Adeola', programme_name: '4-Week Career Sprint', provider_name: 'Nestuge',
    order_reference: 'NST-1001', help_url: 'https://www.closecrafthq.com/dss/help',
  });
  assert.match(received.text, /do not need to enrol or pay again/i);
  const approved = renderDSSEmail('DSS-36', {
    first_name: 'Adeola', programme_name: '4-Week Career Sprint', provider_name: 'Nestuge',
    claim_url: 'https://www.closecrafthq.com/dss/claim?token=x', already_enrolled: true,
  });
  assert.match(approved.text, /already enrolled/i);
  assert.match(approved.text, /refund of the duplicate/i);
  const rejected = renderDSSEmail('DSS-37', {
    first_name: 'Adeola', programme_name: '4-Week Career Sprint', provider_name: 'Nestuge',
    reason: 'Reference not found.', claim_url: 'https://www.closecrafthq.com/dss/claim?provider=nestuge',
  });
  assert.match(rejected.text, /Do not pay again/i);
  const admin = renderDSSEmail('DSS-38', {
    programme_name: '4-Week Career Sprint', provider_name: 'Nestuge', order_reference: 'NST-1001',
    buyer_email: 'adeola@example.com', admin_url: 'https://www.closecrafthq.com/dss/admin/claims',
  });
  assert.match(admin.subject, /NST-1001/);
});

test('surfaces: public form, admin queue, nav badge, migration guard', () => {
  const page = read('src/app/dss/claim/page.tsx');
  assert.match(page, /do not pay or enrol again/);
  assert.match(page, /\/api\/dss\/external-claim/);
  assert.match(page, /PasswordClaim/, 'token set-password flow preserved');
  const adminPage = read('src/app/dss/admin/claims/page.tsx');
  assert.match(adminPage, /Verified — approve and enrol/);
  assert.match(adminPage, /Waiting for you/);
  const nav = read('src/app/dss/admin/DSSAdminNav.tsx');
  assert.match(nav, /pendingClaims/);
  const migration = read('prisma/migrations/20261215_dss_external_purchase_claim/migration.sql');
  assert.match(migration, /CREATE UNIQUE INDEX IF NOT EXISTS "DssExternalPurchaseClaim_provider_orderReference_key"/);
  assert.match(migration, /ENABLE ROW LEVEL SECURITY/);
  const schema = read('prisma/schema.prisma');
  assert.match(schema, /model DssExternalPurchaseClaim/);
  assert.match(schema, /@@unique\(\[provider, orderReference\]\)/);
});
