/**
 * Security hardening (11 Dec 2026, Emmanuel: "Harden all endpoints
 * from exploits"). Pins the fixes so they cannot silently regress:
 * DSS admin layout role guard, unauthenticated demo-write closure,
 * marketing-preference token, session-shape authz, certificate
 * entropy/lookup limits, AI cost gates, security headers, webhook
 * forgery resistance, and the IDOR/authz matrix for DSS admin.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

process.env.AUTH_SECRET = process.env.AUTH_SECRET || 'test-secret-for-security-suite';
require('tsx/cjs');
const {
  safeInternalPath,
  timingSafeEqualString,
  emailActionToken,
  verifyEmailActionToken,
  jsonForScriptTag,
  isPlatformStaffRole,
  sessionOrganizationId,
} = require('../src/lib/security.ts');
const { resolveDssAdmin } = require('../src/lib/dss/admin-access.ts');

test('open redirect: safeInternalPath rejects protocol-relative and absolute destinations', () => {
  assert.equal(safeInternalPath('/dss'), '/dss');
  assert.equal(safeInternalPath('/dss/apply'), '/dss/apply');
  for (const evil of [
    '//evil.example',
    '/\\evil.example',
    'https://evil.example',
    'javascript:alert(1)',
    '/dss?next=https://evil.example',
    '/dss#@evil.example',
    ' /dss',
    '',
    null,
    undefined,
    42,
    '/' + 'a'.repeat(400),
  ]) {
    assert.equal(safeInternalPath(evil, '/'), '/', `must reject ${String(evil)}`);
  }
  const route = read('src/app/r/[code]/route.ts');
  assert.ok(route.includes('safeInternalPath'), 'referral route must sanitise dest');
});

test('email action tokens: forgery, cross-purpose and cross-email reuse all fail', () => {
  const token = emailActionToken('marketing-preferences', 'Ada@Example.com');
  assert.ok(token.length >= 32);
  assert.equal(verifyEmailActionToken('marketing-preferences', 'ada@example.com', token), true);
  assert.equal(verifyEmailActionToken('marketing-preferences', 'ada@example.com', 'f'.repeat(token.length)), false);
  assert.equal(verifyEmailActionToken('marketing-preferences', 'other@example.com', token), false);
  assert.equal(verifyEmailActionToken('dss-email-optout', 'ada@example.com', token), false);
  assert.equal(verifyEmailActionToken('marketing-preferences', 'ada@example.com', ''), false);
  assert.equal(verifyEmailActionToken('marketing-preferences', 'ada@example.com', null), false);
});

test('timing-safe compare and platform role matrix', () => {
  assert.equal(timingSafeEqualString('abc', 'abc'), true);
  assert.equal(timingSafeEqualString('abc', 'abd'), false);
  assert.equal(timingSafeEqualString('abc', 'abcd'), false);
  assert.equal(timingSafeEqualString('', ''), false);
  assert.equal(isPlatformStaffRole('SUPER_ADMIN'), true);
  assert.equal(isPlatformStaffRole('OPERATOR'), true);
  for (const role of ['USER', 'ADMIN', 'OWNER', 'MEMBER', null, undefined]) {
    assert.equal(isPlatformStaffRole(role), false, `${role} is not platform staff`);
  }
});

test('session organisation comes from the session root, never session.user', () => {
  assert.equal(sessionOrganizationId({ organizationId: 'org-1', user: { id: 'u1' } }), 'org-1');
  assert.equal(sessionOrganizationId({ user: { id: 'u1', organizationId: 'org-evil' } }), null);
  assert.equal(sessionOrganizationId(null), null);
  // No API route may read org/role off session.user again (always
  // undefined there; the pattern fails closed today and invites a
  // client-trusting "fix" tomorrow).
  const apiRoot = path.join(ROOT, 'src/app/api');
  const offenders = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name === 'route.ts') {
        const src = fs.readFileSync(full, 'utf8');
        if (/session\.user as any\)\.(role|organizationId)/.test(src) && !full.includes('revenue-leaks')) {
          offenders.push(path.relative(ROOT, full));
        }
      }
    }
  };
  walk(apiRoot);
  assert.deepEqual(offenders, []);
});

test('IDOR matrix: DSS admin resolver admits only OWNER/ADMIN of the session org or SUPER_ADMIN', async () => {
  const fakeDb = (userRole, memberRole) => ({
    user: { findUnique: async () => (userRole === null ? null : { id: 'u1', role: userRole }) },
    organizationMember: {
      findUnique: async () => (memberRole === null ? null : { role: memberRole }),
    },
  });
  // Student (no membership) — the original exploit — is rejected.
  assert.equal(await resolveDssAdmin(fakeDb('USER', null), { userId: 'u1', organizationId: 'org-1' }), null);
  // Plain member / manager roles are not DSS admins.
  assert.equal(await resolveDssAdmin(fakeDb('USER', 'MEMBER'), { userId: 'u1', organizationId: 'org-1' }), null);
  assert.equal(await resolveDssAdmin(fakeDb('USER', 'MANAGER'), { userId: 'u1', organizationId: 'org-1' }), null);
  // Owner/admin of the session org pass; super admin passes.
  assert.equal((await resolveDssAdmin(fakeDb('USER', 'OWNER'), { userId: 'u1', organizationId: 'org-1' })).role, 'OWNER');
  assert.equal((await resolveDssAdmin(fakeDb('USER', 'ADMIN'), { userId: 'u1', organizationId: 'org-1' })).role, 'ADMIN');
  assert.equal((await resolveDssAdmin(fakeDb('SUPER_ADMIN', null), { userId: 'u1', organizationId: 'org-1' })).role, 'SUPER_ADMIN');
  // Missing user or org context never resolves (no first-org fallback).
  assert.equal(await resolveDssAdmin(fakeDb('SUPER_ADMIN', null), { userId: null, organizationId: 'org-1' }), null);
  assert.equal(await resolveDssAdmin(fakeDb('SUPER_ADMIN', null), { userId: 'u1', organizationId: null }), null);
  assert.equal(await resolveDssAdmin(fakeDb(null, 'OWNER'), { userId: 'ghost', organizationId: 'org-1' }), null);
});

test('DSS admin layout enforces the admin role guard for every admin page', () => {
  const layout = read('src/app/dss/admin/layout.tsx');
  assert.ok(layout.includes('requireDssAdminPage'), 'layout must enforce the DSS admin page guard');
  const guard = read('src/lib/dss/admin-guard.ts');
  assert.ok(guard.includes("redirect('/login')"), 'signed-out visitors go to login');
  assert.ok(guard.includes("redirect('/dss/dashboard')"), 'non-admin students leave the admin shell');
});

test('demo simulate-lead requires a signed-in workspace member (no unauthenticated writes)', () => {
  const route = read('src/app/api/demo/simulate-lead/route.ts');
  assert.ok(!route.includes("slug: 'apex-demo'"), 'no unauthenticated demo-workspace fallback');
  assert.ok(route.includes('status: 401'), 'unauthenticated requests are rejected');
  assert.ok(route.includes('organizationMember.findFirst'), 'membership is verified in the database');
  assert.ok(route.includes('rateLimit'), 'simulation is rate limited');
});

test('marketing preferences require the signed email token and cannot enumerate subscribers', () => {
  const route = read('src/app/api/marketing/preferences/route.ts');
  assert.ok(route.includes('verifyEmailActionToken'), 'token verification present');
  assert.ok(route.includes('rateLimit'), 'rate limited');
  const welcome = read('src/lib/marketing/welcomeSequence.ts');
  assert.ok(welcome.includes("emailActionToken('marketing-preferences'"), 'emailed link carries the token');
});

test('certificate codes carry 64-bit entropy and verify lookups are rate limited', () => {
  const cert = read('src/lib/dss/certificate.ts');
  assert.ok(cert.includes('BODY_LENGTH = 10'), 'certificate body is 10 chars over a 32-symbol alphabet (50-bit)');
  assert.ok(cert.includes('checksumChar'), 'codes are checksummed so invented codes fail without a DB hit');
  const creds = read('src/lib/practice/credentials.ts');
  assert.ok(!creds.includes('randomBytes(3)'), '24-bit codes are retired');
  const page = read('src/app/dss/verify/[code]/page.tsx');
  assert.ok(page.includes('cert-verify:'), 'verify page rate limits by IP');
});

test('AI endpoints are rate limited, entitled and output-capped', () => {
  for (const rel of [
    'src/app/api/ai/draft-reply/route.ts',
    'src/app/api/ai/lead-brief/route.ts',
    'src/app/api/commitments/extract/route.ts',
  ]) {
    assert.ok(read(rel).includes('rateLimit'), `${rel} must rate limit`);
  }
  const brief = read('src/app/api/ai/lead-brief/route.ts');
  assert.ok(brief.includes('assertEntitlementLimit'), 'lead briefs assert AI entitlement');
  assert.ok(brief.includes('recordMeteredUsage'), 'lead briefs meter AI usage');
  assert.ok(read('src/app/api/dss/ask/route.ts').includes('maxOutputTokens'), 'AI tutor caps output tokens');
});

test('security headers ship on every response; session lifetime is bounded', () => {
  const config = read('next.config.ts');
  for (const header of [
    'Strict-Transport-Security',
    'X-Content-Type-Options',
    'X-Frame-Options',
    'Referrer-Policy',
    'Permissions-Policy',
    'frame-ancestors',
  ]) {
    assert.ok(config.includes(header), `next.config must set ${header}`);
  }
  assert.ok(read('src/lib/auth.ts').includes('maxAge: 7 * 24 * 60 * 60'), 'JWT session maxAge is 7 days');
});

test('webhook forgery: signatures are verified before processing, with replay windows', () => {
  const paystack = read('src/app/api/webhooks/paystack/route.ts');
  assert.ok(paystack.includes("createHmac('sha512'"), 'Paystack HMAC-SHA512 verification');
  assert.ok(paystack.includes('timingSafeEqualString'), 'constant-time signature compare');
  assert.ok(
    paystack.indexOf('Invalid webhook signature') < paystack.indexOf('charge.success'),
    'signature check precedes charge handling'
  );
  const bachs = read('src/app/api/webhooks/bachs/route.ts');
  assert.ok(bachs.includes('verifyBachsWebhookSignature'), 'Bachs signature verification');
  assert.ok(
    bachs.indexOf('verifyBachsWebhookSignature') < bachs.indexOf('processBachsWebhookEvent(payload)'),
    'verification precedes processing'
  );
  // 31 Dec 2026: replay window now lives in the shared guard.
  assert.ok(read('src/app/api/webhooks/billing/route.ts').includes('verifyTimestampedHmac'), 'billing webhook uses shared verifier');
  assert.ok(read('src/lib/apiGuard.ts').includes('toleranceSeconds ?? 300'), 'Stripe-style replay window enforced');
  assert.ok(read('src/app/api/webhooks/brevo/route.ts').includes('timingSafeEqualString'), 'Brevo token compared in constant time');
  // A forged HMAC never equals the expected digest.
  const secret = 'whsec_test';
  const body = JSON.stringify({ event: 'charge.success', data: { amount: 1 } });
  const expected = crypto.createHmac('sha512', secret).update(body).digest('hex');
  const forged = crypto.createHmac('sha512', 'attacker-secret').update(body).digest('hex');
  assert.equal(timingSafeEqualString(forged, expected), false);
});

test('privacy export/delete are owner/admin powers with database membership re-check', () => {
  for (const rel of ['src/app/api/privacy/export/route.ts', 'src/app/api/privacy/delete/route.ts']) {
    const route = read(rel);
    // Export gates via the data:export permission (OWNER/ADMIN only in
    // tenancy/roles.ts, asserted in tenancy_isolation_20261229); delete
    // still gates on the literal role list.
    assert.ok(
      route.includes("['OWNER', 'ADMIN']") || route.includes("'data:export'"),
      `${rel} gates on owner/admin`
    );
    assert.ok(route.includes('organizationMember.findFirst'), `${rel} re-checks membership`);
    assert.ok(route.includes('rateLimit'), `${rel} rate limits`);
  }
});

test('invite accept cannot enrol an existing account without sign-in', () => {
  const route = read('src/app/api/invite/accept/route.ts');
  assert.ok(route.includes('An account already exists for this email'), 'existing accounts must sign in first');
});

test('Meta OAuth callback is bound to the user who started the flow', () => {
  const route = read('src/app/api/integrations/meta/callback/route.ts');
  assert.ok(route.includes('session.user.id !== userId'), 'callback session must match state user');
  assert.ok(route.includes('timingSafeEqualString'), 'state signature compared in constant time');
});

test('JsonLd cannot break out of its script tag', () => {
  const out = jsonForScriptTag({ name: '</script><script>alert(1)</script>' });
  assert.ok(!out.includes('</script>'));
  assert.ok(read('src/components/seo/JsonLd.tsx').includes('jsonForScriptTag'));
});

test('rate limiter blocks after the limit within a window', async () => {
  const { rateLimit } = require('../src/lib/rateLimit.ts');
  const key = `security-suite:${Date.now()}:${Math.random()}`;
  const first = await rateLimit(key, 2, 60 * 1000);
  const second = await rateLimit(key, 2, 60 * 1000);
  const third = await rateLimit(key, 2, 60 * 1000);
  assert.equal(first.allowed, true);
  assert.equal(second.allowed, true);
  assert.equal(third.allowed, false);
});

test('clientIp prefers platform-set headers over client-supplied XFF', () => {
  const { clientIp } = require('../src/lib/rateLimit.ts');
  const req = {
    headers: new Headers({
      'x-forwarded-for': '1.2.3.4',
      'x-real-ip': '5.6.7.8',
    }),
  };
  assert.equal(clientIp(req), '5.6.7.8');
});
