// DSS admin role guard + verification-gap fixes (11 Dec 2026
// end-to-end audit FAIL: admin server pages checked sign-in only).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const { resolveDssAdmin } = require('../src/lib/dss/admin-access.ts');

function fakeDb(users, members) {
  return {
    user: { findUnique: async ({ where }) => users[where.id] || null },
    organizationMember: {
      findUnique: async ({ where }) => {
        const { organizationId, userId } = where.organizationId_userId;
        const role = members[`${organizationId}:${userId}`];
        return role ? { role } : null;
      },
    },
  };
}

test('student role is blocked, admin allowed, signed-out has no context', async () => {
  const db = fakeDb(
    {
      student: { id: 'student', role: 'USER' },
      owner: { id: 'owner', role: 'USER' },
      admin: { id: 'admin', role: 'USER' },
      root: { id: 'root', role: 'SUPER_ADMIN' },
    },
    {
      'org1:student': 'MEMBER',
      'org1:owner': 'OWNER',
      'org1:admin': 'ADMIN',
    },
  );
  assert.equal(await resolveDssAdmin(db, { userId: 'student', organizationId: 'org1' }), null);
  assert.equal((await resolveDssAdmin(db, { userId: 'owner', organizationId: 'org1' })).role, 'OWNER');
  assert.equal((await resolveDssAdmin(db, { userId: 'admin', organizationId: 'org1' })).role, 'ADMIN');
  assert.equal((await resolveDssAdmin(db, { userId: 'root', organizationId: 'org1' })).role, 'SUPER_ADMIN');
  assert.equal(await resolveDssAdmin(db, { userId: null, organizationId: 'org1' }), null);
  assert.equal(await resolveDssAdmin(db, { userId: 'stranger', organizationId: 'org1' }), null);
});

test('layout guard redirects signed-out to login and non-admin to student dashboard', () => {
  const guard = read('src/lib/dss/admin-guard.ts');
  assert.match(guard, /export async function requireDssAdminPage/);
  assert.match(guard, /if \(!userId\) redirect\('\/login'\)/);
  assert.match(guard, /if \(!context\) redirect\('\/dss\/dashboard'\)/);
  assert.match(guard, /failing closed/);
  const layout = read('src/app/dss/admin/layout.tsx');
  assert.match(layout, /await requireDssAdminPage\(\);/);
  // Guard runs before badges/children data.
  assert.ok(layout.indexOf('await requireDssAdminPage()') < layout.indexOf('badges = await getAdminNavBadges'));
});

test('bundle quote matches charged founding price with full/pay/saved', () => {
  const home = read('src/components/landing/DssHomepageSection.tsx');
  // 13 Dec 2026 density pass: homepage DSS is a bridge card — bundle
  // price detail lives on /dss, so no bundle price is quoted here.
  assert.doesNotMatch(home, /₦130,000/);
  // Scholarship visible on homepage section, full/pay/saved.
  assert.match(home, /First-cohort scholarship \(locked rate\):/);
  assert.match(home, /you pay ₦50,000 · you save ₦100,000/);
  assert.match(home, /you pay ₦75,000 · you save ₦175,000/);
  assert.match(home, /href="\/dss\/scholarship"/);

  const services = read('src/app/(marketing)/services/dss/DSSProductClient.tsx');
  assert.match(services, /₦225,000 for both routes/);
  assert.doesNotMatch(services, /₦250,000 for both routes/);
  assert.doesNotMatch(services, /₦250,000 both routes/);
  assert.match(services, /full tuition ₦250,000 · you pay ₦75,000 · you save ₦175,000/);
  assert.match(services, /2 × ₦112,500 for both routes/);
});

test('verify page makes no cryptographic-ledger claim', () => {
  const verify = read('src/app/dss/verify/page.tsx');
  assert.doesNotMatch(verify, /cryptographic ledger/);
  assert.match(verify, /certificate record held by Zeerocodes Automation Limited/);
});

test('buyer telemetry persists and engine health surfaces in admin', () => {
  const actions = read('src/app/(saas)/practice-actions.ts');
  assert.match(actions, /action: 'DSS_BUYER_TURN'/);
  assert.match(actions, /engineMode: buyerResponse\.engineMode/);
  const analytics = read('src/lib/practice/analytics.ts');
  assert.match(analytics, /buyerModes/);
  assert.match(analytics, /action: 'DSS_BUYER_TURN'/);
  const roleplays = read('src/app/dss/admin/roleplays/page.tsx');
  assert.match(roleplays, /AI engine health/);
  assert.match(roleplays, /getEngineHealthStats\(30\)/);
});

test('failed email retries are bounded under the dedupe key', () => {
  const service = read('src/lib/email/service.ts');
  assert.match(service, /MAX_EMAIL_ATTEMPTS = 3/);
  assert.match(service, /existing\.status === 'FAILED' && attempts < MAX_EMAIL_ATTEMPTS/);
  assert.match(service, /transactionalEmailLog\.update/);
  assert.match(service, /not retrying/);
});
