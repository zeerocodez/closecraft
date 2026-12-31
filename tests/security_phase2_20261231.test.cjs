/**
 * Security phase 2 close-out (31 Dec 2026).
 * Pins: membership revocation/demotion takes effect immediately on
 * session-only mutating routes, generic 5xx errors (no raw
 * err.message), OTP hash-at-rest, demo-email alias removed, CSP
 * report-only script-src, PII-free logs on swept routes.
 */
require('tsx/cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const guard = require('../src/lib/apiGuard.ts');

const fakeDb = (members) => ({
  organizationMember: {
    findFirst: async ({ where }) =>
      members.find((m) => m.userId === where.userId && m.organizationId === where.organizationId) || null,
  },
});
const sessionFor = (userId, organizationId) => ({ user: { id: userId }, organizationId });

test('membership revocation: removed member loses mutating access immediately', async () => {
  const members = [{ userId: 'u1', organizationId: 'orgA', role: 'MANAGER' }];
  const db = fakeDb(members);
  const before = await guard.requireWorkspaceMember(db, sessionFor('u1', 'orgA'), guard.MUTATING_MEMBER_ROLES);
  assert.equal(before.ok, true);
  members.length = 0; // removed from workspace; JWT claim unchanged
  const after = await guard.requireWorkspaceMember(db, sessionFor('u1', 'orgA'), guard.MUTATING_MEMBER_ROLES);
  assert.equal(after.ok, false);
  assert.equal(after.status, 403);
});

test('demotion: MANAGER -> VIEWER / READ_ONLY_REVIEWER loses mutating + manager access', async () => {
  for (const role of ['VIEWER', 'READ_ONLY_REVIEWER', 'READ_ONLY']) {
    const db = fakeDb([{ userId: 'u1', organizationId: 'orgA', role }]);
    const mut = await guard.requireWorkspaceMember(db, sessionFor('u1', 'orgA'), guard.MUTATING_MEMBER_ROLES);
    assert.equal(mut.ok, false, role);
    const mgr = await guard.requireWorkspaceMember(db, sessionFor('u1', 'orgA'), guard.MANAGER_MEMBER_ROLES);
    assert.equal(mgr.ok, false, role);
    const readOnly = await guard.requireWorkspaceMember(db, sessionFor('u1', 'orgA'));
    assert.equal(readOnly.ok, true, role);
    assert.equal(readOnly.role, 'VIEWER');
  }
});

test('legacy role aliases canonicalise; unknown roles fail closed under a gate', async () => {
  const db = fakeDb([
    { userId: 'sm', organizationId: 'orgA', role: 'SALES_MANAGER' },
    { userId: 'im', organizationId: 'orgA', role: 'INTERNAL_MEMBER' },
    { userId: 'xx', organizationId: 'orgA', role: 'SUPERUSER_X' },
  ]);
  assert.equal((await guard.requireWorkspaceMember(db, sessionFor('sm', 'orgA'), guard.MANAGER_MEMBER_ROLES)).ok, true);
  assert.equal((await guard.requireWorkspaceMember(db, sessionFor('im', 'orgA'), guard.MUTATING_MEMBER_ROLES)).ok, true);
  assert.equal((await guard.requireWorkspaceMember(db, sessionFor('xx', 'orgA'), guard.MUTATING_MEMBER_ROLES)).ok, false);
});

test('session-only mutating routes re-read membership (source pins)', () => {
  const guarded = [
    'ai/draft-reply', 'ai/lead-brief', 'close-retain/cadence', 'commitments',
    'commitments/extract', 'leads/import', 'messages/read', 'privacy/consent',
    'recovery/campaigns', 'recovery/import', 'recovery/response',
    'revenue-leaks/remediate', 'growth/milestones/[id]',
  ];
  for (const route of guarded) {
    const src = read(`src/app/api/${route}/route.ts`);
    assert.match(src, /requireWorkspaceMember\(db, session/, route);
  }
  // Manager-gated workspace-wide operations.
  assert.match(read('src/app/api/recovery/import/route.ts'), /MANAGER_MEMBER_ROLES/);
  assert.match(read('src/app/api/recovery/campaigns/route.ts'), /MANAGER_MEMBER_ROLES/);
});

test('generic errors: 5xx never returns raw Prisma/provider detail', () => {
  const prismaErr = new Error('Invalid `prisma.lead.create()` invocation: Unique constraint failed on the fields: (`email`)');
  assert.equal(guard.safePublicError(prismaErr, 'Failed to create lead', 500), 'Failed to create lead');
  const dbErr = new Error('connect ECONNREFUSED 10.0.0.5:5432 database closecraft');
  assert.equal(guard.safePublicError(dbErr, 'Something went wrong', 500), 'Something went wrong');
  const piiErr = new Error('No account for person@example.com with phone 08031234567');
  assert.equal(guard.safePublicError(piiErr, 'Failed', 400), 'Failed');
  const tokenErr = new Error('Invalid token sk-live-1234567890abcdef');
  assert.equal(guard.safePublicError(tokenErr, 'Failed', 400), 'Failed');
});

test('generic errors: deliberate 4xx business messages survive; 5xx allowlist is narrow', () => {
  assert.equal(
    guard.safePublicError(new Error('Monthly AI allowance exhausted. Upgrade your plan.'), 'AI unavailable', 403),
    'Monthly AI allowance exhausted. Upgrade your plan.'
  );
  assert.equal(
    guard.safePublicError(new Error('Campaign needs customer approval before dispatch'), 'Failed', 500),
    'Campaign needs customer approval before dispatch'
  );
  assert.equal(guard.safePublicError(new Error('Lead not found in this workspace'), 'Failed', 500),
    'Lead not found in this workspace');
  assert.equal(guard.safePublicError(null, 'Fallback', 500), 'Fallback');
  assert.equal(guard.safePublicError(new Error('x'.repeat(300)), 'Fallback', 400), 'Fallback');
});

test('no raw err.message returns remain in API routes', () => {
  const apiRoot = path.join(ROOT, 'src/app/api');
  const offenders = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name === 'route.ts') {
        const src = fs.readFileSync(full, 'utf8');
        // Returned to the client: { error: err.message ... }
        if (/\{\s*error:\s*(err|error|e)\??\.message/.test(src)) offenders.push(full);
        if (/error:\s*(err|error)\??\.message\s*\|\|/.test(src)) offenders.push(full);
      }
    }
  };
  walk(apiRoot);
  assert.deepEqual(offenders, []);
});

test('log redaction strips emails, phones and secret-shaped values', () => {
  const line = guard.redactForLog(new Error('charge failed for person@example.com phone +2348031234567 key sk-live-abcdefgh12345678'));
  assert.ok(!line.includes('person@example.com'));
  assert.ok(!line.includes('08031234567'));
  assert.ok(!line.includes('sk-live'));
});

test('OTP hash-at-rest: stored value is a hash, verifies, is email-bound', () => {
  const stored = guard.hashOtp('123456', 'Person@Example.com');
  assert.match(stored, /^sha256:[0-9a-f]{64}$/);
  assert.ok(!stored.includes('123456'));
  assert.equal(guard.verifyOtp(stored, '123456', 'person@example.com'), true);
  assert.equal(guard.verifyOtp(stored, '123456', 'other@example.com'), false);
  assert.equal(guard.verifyOtp(stored, '654321', 'person@example.com'), false);
  // Legacy plaintext rows still verify once during transition.
  assert.equal(guard.verifyOtp('123456', '123456', 'person@example.com'), true);
  assert.equal(guard.verifyOtp(null, '123456', 'person@example.com'), false);
  // Routes store hashes, never the plaintext code.
  assert.match(read('src/app/api/auth/register/route.ts'), /emailVerificationCode: hashOtp\(verificationCode, cleanEmail\)/);
  assert.match(read('src/app/api/auth/verify-email/route.ts'), /emailVerificationCode: hashOtp\(newCode, user\.email\)/);
  assert.match(read('src/app/api/auth/verify-email/route.ts'), /verifyOtp\(user\.emailVerificationCode, cleanCode, user\.email\)/);
});

test('demo-email alias removed from credentials auth; /demo page untouched', () => {
  const auth = read('src/lib/auth.ts');
  assert.ok(!auth.includes("email === 'operator@company.com'"));
  assert.ok(!auth.includes("email === 'demo@closecrafthq.com'"));
  assert.ok(!/email = 'demo\.owner@/.test(auth));
});

test('CSP report-only script-src models Meta/Google without enforcing', () => {
  const config = read('next.config.ts');
  assert.match(config, /Content-Security-Policy-Report-Only/);
  assert.match(config, /script-src 'self' https:\/\/connect\.facebook\.net https:\/\/www\.googletagmanager\.com/);
  // Enforcing policy unchanged (no script-src that could break embeds).
  assert.match(config, /frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action/);
});

test('PII log lines scrubbed on swept webhook/cron routes', () => {
  for (const route of ['webhooks/paystack', 'webhooks/whatsapp', 'webhooks/facebook', 'cron/follow-ups']) {
    const src = read(`src/app/api/${route}/route.ts`);
    assert.ok(!/console\.(log|warn|error)\(`[^`]*\$\{(lead\.phone|lead\.name|email|fromPhone|contactName)\}/.test(src), route);
  }
});
