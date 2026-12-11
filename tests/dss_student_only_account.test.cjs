/**
 * Student-only DSS accounts (Dec 2026) — Emmanuel's decision: "Use a
 * student only account."
 *
 * A registration that arrives through the DSS register flow creates a
 * student account and NO personal CloseCraft workspace. SaaS signup
 * keeps creating workspaces exactly as before. These tests pin:
 *
 *  1. The DSS home-organisation resolver (functional, fake db): the
 *     session org wins for dual-hat users; an org-less student resolves
 *     deterministically to the organisation that owns the published
 *     Sprint course; the pre-existing first-org fallback only applies
 *     before the course exists.
 *  2. Student profile provisioning (functional, fake db): find-or-create
 *     under the DSS home org, idempotent, never re-anchors an existing
 *     profile; the product→track mapping.
 *  3. The registration endpoint's branch (static pins in the repo's
 *     acceptance style): the student branch creates no Organization, no
 *     membership and no trial subscription, records no software
 *     activation, and anchors a StudentProfile instead; the default
 *     workspace path still runs for every other caller.
 *  4. The journey wiring: the DSS form sends the student context, the
 *     SaaS form does not; sign-in lands org-less users in the student
 *     hub; the SaaS layout signposts org-less users to DSS instead of
 *     bouncing them to login; trainee pages resolve through the helper.
 *  5. The payment path carries no workspace dependency: DSS checkout
 *     never touches an organisation, and the Paystack webhook's DSS
 *     branch is metadata-driven and creates no organisation.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('tsx/cjs');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const { SPRINT_COURSE_SLUG } = require('../src/lib/dss/sprint-content.ts');
const { resolveDssOrganizationId } = require('../src/lib/dss/home-org.ts');
const {
  DSS_STUDENT_ACCOUNT_TYPE,
  dssTrackForProductSlug,
  provisionStudentProfile,
} = require('../src/lib/dss/student-account.ts');

// ---------------------------------------------------------------------------
// 1. Home-organisation resolver
// ---------------------------------------------------------------------------
function makeHomeOrgDb({ course = null, firstOrg = null } = {}) {
  return {
    course: {
      findUnique: async ({ where }) =>
        course && where.slug === course.slug ? course : null,
    },
    organization: { findFirst: async () => firstOrg },
  };
}

test('resolver: a session organisation always wins (dual-hat behaviour unchanged)', async () => {
  const db = makeHomeOrgDb({
    course: { slug: SPRINT_COURSE_SLUG, organizationId: 'org_dss_home' },
    firstOrg: { id: 'org_first' },
  });
  const resolved = await resolveDssOrganizationId(db, 'org_business');
  assert.equal(resolved, 'org_business');
});

test('resolver: an org-less student resolves to the Sprint course owner', async () => {
  const db = makeHomeOrgDb({
    course: { slug: SPRINT_COURSE_SLUG, organizationId: 'org_dss_home' },
    firstOrg: { id: 'org_first' },
  });
  assert.equal(await resolveDssOrganizationId(db, null), 'org_dss_home');
  assert.equal(await resolveDssOrganizationId(db, undefined), 'org_dss_home');
});

test('resolver: before the course exists, the legacy first-org fallback applies', async () => {
  const db = makeHomeOrgDb({ course: null, firstOrg: { id: 'org_first' } });
  assert.equal(await resolveDssOrganizationId(db, null), 'org_first');
});

test('resolver: with nothing in the database it resolves to null, never a guess', async () => {
  const db = makeHomeOrgDb({ course: null, firstOrg: null });
  assert.equal(await resolveDssOrganizationId(db, null), null);
});

// ---------------------------------------------------------------------------
// 2. Track mapping + profile provisioning
// ---------------------------------------------------------------------------
test('track mapping: setter route is SETTER, everything else defaults to CLOSER', () => {
  assert.equal(dssTrackForProductSlug('dss-setters-route'), 'SETTER');
  assert.equal(dssTrackForProductSlug('dss-closers-route'), 'CLOSER');
  assert.equal(dssTrackForProductSlug('dss-both-routes'), 'CLOSER');
  assert.equal(dssTrackForProductSlug('dss-live-roleplay-internship'), 'CLOSER');
  assert.equal(dssTrackForProductSlug(null), 'CLOSER');
  assert.equal(dssTrackForProductSlug(undefined), 'CLOSER');
});

function makeProfileDb() {
  const rows = [];
  return {
    rows,
    studentProfile: {
      findUnique: async ({ where }) => rows.find((r) => r.userId === where.userId) || null,
      create: async ({ data }) => {
        const row = { id: `sp_${rows.length + 1}`, ...data };
        rows.push(row);
        return row;
      },
    },
  };
}

test('provisioning: creates the profile under the DSS home org with the mapped track', async () => {
  const db = makeProfileDb();
  const profile = await provisionStudentProfile(db, {
    userId: 'user_1',
    organizationId: 'org_dss_home',
    track: 'SETTER',
  });
  assert.equal(profile.userId, 'user_1');
  assert.equal(profile.organizationId, 'org_dss_home');
  assert.equal(profile.track, 'SETTER');
  assert.equal(db.rows.length, 1);
});

test('provisioning: idempotent and never re-anchors an existing profile', async () => {
  const db = makeProfileDb();
  db.rows.push({ id: 'sp_existing', userId: 'user_2', organizationId: 'org_other', track: 'CLOSER' });
  const profile = await provisionStudentProfile(db, {
    userId: 'user_2',
    organizationId: 'org_dss_home',
    track: 'SETTER',
  });
  assert.equal(profile.id, 'sp_existing');
  assert.equal(profile.organizationId, 'org_other', 'an existing profile must not be moved');
  assert.equal(db.rows.length, 1, 'no duplicate profile may be created');
});

// ---------------------------------------------------------------------------
// 3. Registration endpoint branch
// ---------------------------------------------------------------------------
test('register route: the DSS student branch creates no workspace of any kind', () => {
  const route = read('src/app/api/auth/register/route.ts');
  assert.ok(route.includes('isDssStudent'), 'route must branch on the explicit registration context');
  assert.ok(route.includes('DSS_STUDENT_ACCOUNT_TYPE'), 'route must use the shared account-type constant');
  assert.equal(DSS_STUDENT_ACCOUNT_TYPE, 'DSS_STUDENT');

  const branchStart = route.indexOf('if (isDssStudent)');
  const branchEnd = route.indexOf('// Generate a unique URL slug for the organization');
  assert.ok(branchStart > -1 && branchEnd > branchStart, 'student branch must precede the workspace path');
  const branch = route.slice(branchStart, branchEnd);

  assert.ok(!branch.includes('organization.create'), 'student branch must not create an Organization');
  assert.ok(!branch.includes('workspaceSubscription.create'), 'student branch must not create a trial subscription');
  assert.ok(!branch.includes('memberships'), 'student branch must not create a membership');
  assert.ok(!branch.includes('referralAttribution'), 'student branch must not create org-bound affiliate attribution');
  assert.ok(!branch.includes('SOFTWARE_ACTIVATION'), 'student branch must not record a software activation');
  assert.ok(branch.includes('provisionStudentProfile'), 'student branch must anchor a StudentProfile');
  assert.ok(branch.includes('organizationId: null'), 'student response must carry a null organizationId');
});

test('register route: the default workspace path is preserved after the student branch', () => {
  const route = read('src/app/api/auth/register/route.ts');
  const branchStart = route.indexOf('if (isDssStudent)');
  const orgCreate = route.indexOf('tx.organization.create');
  assert.ok(orgCreate > branchStart, 'workspace creation must remain, after the student branch');
  assert.ok(route.includes('tx.workspaceSubscription.create'), 'trial subscription creation must remain');
  assert.ok(route.includes("recordConversion(cleanEmail, 'SOFTWARE_ACTIVATION')"), 'software conversion must remain on the workspace path');
});

// ---------------------------------------------------------------------------
// 4. Journey wiring
// ---------------------------------------------------------------------------
test('forms: only the DSS register form sends the student context', () => {
  const dssForm = read('src/app/dss/register/page.tsx');
  assert.ok(dssForm.includes("accountType: 'DSS_STUDENT'"), 'DSS form must send the student context');
  assert.ok(dssForm.includes('track,'), 'DSS form must send the selected route as the track');

  const saasForm = read('src/app/(auth)/signup/page.tsx');
  assert.ok(!saasForm.includes('DSS_STUDENT'), 'SaaS signup must not send the student context');
  assert.ok(!saasForm.includes('accountType'), 'SaaS signup must take the default workspace path');
});

test('sign-in: org-less users land in the student hub, workspace users keep the dashboard', () => {
  const login = read('src/app/(auth)/login/page.tsx');
  assert.ok(login.includes("'/dss/dashboard'"), 'login must route org-less users to the student hub');
  assert.ok(login.includes('/api/auth/session'), 'login must probe the session to learn the account type');
  assert.ok(login.includes("searchParams.get('callbackUrl')"), 'an explicit callbackUrl must still win');
});

test('saas layout: org-less signed-in users are signposted to DSS, not bounced to login', () => {
  const layout = read('src/app/(saas)/layout.tsx');
  const guard = layout.indexOf('if (!organizationId)');
  assert.ok(guard > -1, 'the org guard must remain');
  const guardBlock = layout.slice(guard, guard + 600);
  assert.ok(guardBlock.includes('redirect("/dss/dashboard")'), 'org-less users must be sent to the student hub');
  assert.ok(!guardBlock.includes('redirect("/login")'), 'org-less users must not be bounced to login');
});

test('trainee pages: all resolve the organisation through the DSS helper', () => {
  for (const page of [
    'src/app/dss/(trainee)/dashboard/page.tsx',
    'src/app/dss/(trainee)/courses/page.tsx',
    'src/app/dss/(trainee)/courses/[slug]/page.tsx',
    'src/app/dss/(trainee)/examinations/page.tsx',
    'src/app/dss/(trainee)/resources/page.tsx',
  ]) {
    const src = read(page);
    assert.ok(src.includes('resolveDssOrganizationId'), `${page} must use the DSS org resolver`);
    assert.ok(
      !src.includes('db.organization.findFirst())?.id'),
      `${page} must not keep the arbitrary first-org fallback`,
    );
  }
});

// ---------------------------------------------------------------------------
// 5. Payment path: no workspace dependency (the pre-build trace, pinned)
// ---------------------------------------------------------------------------
test('payment path: DSS checkout and the webhook DSS branch never touch an organisation', () => {
  const checkout = read('src/app/api/dss/checkout/route.ts');
  // Re-pinned 11 Dec 2026 (Bachs tuition): BachsInvoice is org-scoped
  // by schema, so checkout resolves the DSS home org server-side —
  // never browser-supplied, never created, no workspace dependency.
  assert.ok(!checkout.includes('db.organization.create'), 'DSS checkout must never create an organisation');
  assert.ok(checkout.includes('resolveDssOrganizationId(db as any, null)'), 'DSS home org resolved server-side for Bachs invoice');

  const webhook = read('src/app/api/webhooks/paystack/route.ts');
  assert.ok(!webhook.includes('organization.create'), 'the webhook must never create an organisation');
  const dssBranch = webhook.indexOf('A: DSS Programme Payment');
  const saasBranch = webhook.indexOf('B: Closecraft Workspace Subscription Payment');
  assert.ok(dssBranch > -1 && saasBranch > dssBranch, 'the metadata-driven DSS branch must run before the workspace branch');
  assert.ok(webhook.includes('received: true, dss: true'), 'the DSS branch must complete on metadata alone');
});
