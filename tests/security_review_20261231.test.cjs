/**
 * Security review + endpoint hardening (31 Dec 2026).
 * Regression pins per endpoint class: unauthenticated rejected,
 * wrong role rejected, cross-tenant rejected, invalid input
 * rejected, bad webhook signature rejected — plus the specific
 * findings fixed in this pass (commitments cross-tenant IDOR,
 * negative order payment, billing-webhook secret-as-signature
 * fallback, login lockout-by-spam, Math.random OTP/temp password,
 * media upload before membership + declared-MIME trust, suspended
 * workspace embed intake).
 */
require('tsx/cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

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

test('unauthenticated: no session / no org claim is 401', async () => {
  const db = fakeDb([]);
  for (const session of [null, {}, { user: {} }, { user: { id: 'u1' } }, { organizationId: 'org1' }]) {
    const res = await guard.requireWorkspaceMember(db, session);
    assert.equal(res.ok, false);
    assert.equal(res.status, 401);
  }
});

test('cross-tenant: member of org A is rejected for org B (removed-member JWT)', async () => {
  const db = fakeDb([{ userId: 'u1', organizationId: 'orgA', role: 'OWNER' }]);
  const res = await guard.requireWorkspaceMember(db, sessionFor('u1', 'orgB'));
  assert.equal(res.ok, false);
  assert.equal(res.status, 403);
  const own = await guard.requireWorkspaceMember(db, sessionFor('u1', 'orgA'));
  assert.equal(own.ok, true);
  assert.equal(own.role, 'OWNER');
});

test('wrong role: viewer cannot mutate, setter cannot dispatch', async () => {
  const db = fakeDb([
    { userId: 'viewer', organizationId: 'orgA', role: 'VIEWER' },
    { userId: 'setter', organizationId: 'orgA', role: 'SETTER' },
  ]);
  const viewer = await guard.requireWorkspaceMember(db, sessionFor('viewer', 'orgA'), guard.MUTATING_MEMBER_ROLES);
  assert.equal(viewer.ok, false);
  assert.equal(viewer.status, 403);
  const setter = await guard.requireWorkspaceMember(db, sessionFor('setter', 'orgA'), ['OWNER', 'ADMIN', 'MANAGER']);
  assert.equal(setter.ok, false);
});

test('guard fails closed when the membership lookup throws', async () => {
  const db = { organizationMember: { findFirst: async () => { throw new Error('db down'); } } };
  const res = await guard.requireWorkspaceMember(db, sessionFor('u1', 'orgA'));
  assert.equal(res.ok, false);
  assert.equal(res.status, 403);
});

test('invalid input: commitment update validation + mass-assignment dropped', () => {
  assert.equal(guard.validateCommitmentUpdate({ status: 'HACKED' }).ok, false);
  assert.equal(guard.validateCommitmentUpdate({ priority: 'URGENT!!' }).ok, false);
  assert.equal(guard.validateCommitmentUpdate({ title: '' }).ok, false);
  assert.equal(guard.validateCommitmentUpdate({ title: 'x'.repeat(201) }).ok, false);
  assert.equal(guard.validateCommitmentUpdate({ dueDate: 'not-a-date' }).ok, false);
  assert.equal(guard.validateCommitmentUpdate({}).ok, false);
  assert.equal(guard.validateCommitmentUpdate('nope').ok, false);
  const ok = guard.validateCommitmentUpdate({
    title: 'Deliver proposal', status: 'IN_PROGRESS', organizationId: 'orgB', leadId: 'leadX',
  });
  assert.equal(ok.ok, true);
  assert.deepEqual(Object.keys(ok.value).sort(), ['status', 'title']);
});

test('invalid input: money amounts reject negative/NaN/Infinity tricks', () => {
  for (const bad of [-1, -0.01, NaN, Infinity, 'abc', null, undefined, 2_000_000_000]) {
    assert.equal(guard.moneyAmount(bad, 'amount', { min: 0.01 }).ok, false, String(bad));
  }
  assert.equal(guard.moneyAmount(150000, 'amount', { min: 0.01 }).ok, true);
  assert.equal(guard.currencyCode('XXX').ok, false);
  assert.equal(guard.currencyCode('ngn').value, 'NGN');
});

test('bad webhook signature rejected; secret-as-signature never accepted', () => {
  const secret = 'whsec_test_secret';
  const body = JSON.stringify({ type: 'checkout.session.completed' });
  const good = crypto.createHmac('sha256', secret).update(body).digest('hex');
  assert.equal(guard.verifyTimestampedHmac({ rawBody: body, signatureHeader: good, secret }), true);
  assert.equal(guard.verifyTimestampedHmac({ rawBody: body, signatureHeader: `sha256=${good}`, secret }), true);
  assert.equal(guard.verifyTimestampedHmac({ rawBody: body, signatureHeader: 'deadbeef', secret }), false);
  assert.equal(guard.verifyTimestampedHmac({ rawBody: body, signatureHeader: secret, secret }), false);
  assert.equal(guard.verifyTimestampedHmac({ rawBody: body, signatureHeader: null, secret }), false);
  assert.equal(guard.verifyTimestampedHmac({ rawBody: body + 'x', signatureHeader: good, secret }), false);
  // Stripe-style with replay window
  const ts = Math.floor(Date.now() / 1000);
  const sig = crypto.createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex');
  assert.equal(guard.verifyTimestampedHmac({ rawBody: body, signatureHeader: `t=${ts},v1=${sig}`, secret }), true);
  const old = ts - 3600;
  const oldSig = crypto.createHmac('sha256', secret).update(`${old}.${body}`).digest('hex');
  assert.equal(guard.verifyTimestampedHmac({ rawBody: body, signatureHeader: `t=${old},v1=${oldSig}`, secret }), false);
  // Meta-style prefixed HMAC
  const meta = 'sha256=' + crypto.createHmac('sha256', secret).update(body).digest('hex');
  assert.equal(guard.verifyHmacHex({ rawBody: body, signature: meta, secret, prefix: 'sha256=' }), true);
  assert.equal(guard.verifyHmacHex({ rawBody: body, signature: meta, secret: 'wrong', prefix: 'sha256=' }), false);
});

test('upload sniffing: bytes must match declared MIME', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const pdf = new TextEncoder().encode('%PDF-1.7 rest');
  const exe = new Uint8Array([0x4d, 0x5a, 0x90, 0x00]);
  assert.equal(guard.mediaBytesMatchMime(jpeg, 'image/jpeg'), true);
  assert.equal(guard.mediaBytesMatchMime(exe, 'image/jpeg'), false);
  assert.equal(guard.mediaBytesMatchMime(png, 'image/jpeg'), false);
  assert.equal(guard.mediaBytesMatchMime(pdf, 'application/pdf'), true);
  assert.equal(guard.mediaBytesMatchMime(pdf, 'image/png'), false);
  assert.equal(guard.mediaBytesMatchMime(jpeg, 'application/x-msdownload'), false);
});

test('secure OTP / temp password shape and uniqueness', () => {
  const codes = new Set(Array.from({ length: 200 }, () => guard.secureOtp()));
  for (const code of codes) assert.match(code, /^\d{6}$/);
  assert.ok(codes.size > 190);
  assert.ok(guard.secureTempPassword().length >= 32);
  assert.notEqual(guard.secureTempPassword(), guard.secureTempPassword());
});

test('capped JSON body rejects oversize and non-object payloads', async () => {
  const big = new Request('https://example.test/', {
    method: 'POST', body: JSON.stringify({ x: 'y'.repeat(5000) }),
    headers: { 'content-type': 'application/json' },
  });
  assert.equal((await guard.readJsonBody(big, 1024)).ok, false);
  const arr = new Request('https://example.test/', { method: 'POST', body: '[1,2]' });
  assert.equal((await guard.readJsonBody(arr, 1024)).ok, false);
  const fine = new Request('https://example.test/', { method: 'POST', body: '{"a":1}' });
  const parsed = await guard.readJsonBody(fine, 1024);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.value.a, 1);
});

test('source pins: commitments route is org-scoped, orders validate money', () => {
  const commitments = read('src/app/api/commitments/[id]/route.ts');
  assert.match(commitments, /requireWorkspaceMember/);
  assert.match(commitments, /where: \{ id: commitmentId, organizationId \}/);
  assert.doesNotMatch(commitments, /err\.message/);
  const orders = read('src/app/api/orders/route.ts');
  assert.match(orders, /requireWorkspaceMember/);
  assert.match(orders, /moneyAmount\(body\.paymentAmount/);
  assert.doesNotMatch(orders, /err\.message/);
  const orderService = read('src/lib/commitments/orderService.ts');
  assert.match(orderService, /paymentAmount <= 0/);
});

test('source pins: billing webhook has no secret-as-signature fallback', () => {
  const billing = read('src/app/api/webhooks/billing/route.ts');
  assert.match(billing, /verifyTimestampedHmac/);
  assert.doesNotMatch(billing, /timingSafeEqualString\(signature/);
  assert.match(billing, /BILLING_WEBHOOK_PLANS/);
  assert.match(billing, /id: eventId/);
});

test('source pins: login counts failures only, platform IP, no error detail in URL', () => {
  const auth = read('src/lib/auth.ts');
  assert.match(auth, /rateLimitPeek\(`auth-login-account:/);
  assert.match(auth, /recordLoginFailure/);
  assert.doesNotMatch(auth, /details=\$\{encodeURIComponent\(errMsg/);
});

test('source pins: no Math.random OTP or temp password remains', () => {
  for (const rel of [
    'src/app/api/auth/register/route.ts',
    'src/app/api/auth/verify-email/route.ts',
    'src/app/(saas)/actions/teamActions.ts',
  ]) {
    const src = read(rel);
    assert.doesNotMatch(src, /Math\.random\(\) \* 900000/, rel);
    assert.doesNotMatch(src, /hash\(Math\.random/, rel);
  }
});

test('source pins: media membership-before-upload, embed suspended-org + generic error', () => {
  const media = read('src/app/api/inbox/media/route.ts');
  assert.match(media, /requireWorkspaceMember\(db, session, MUTATING_MEMBER_ROLES\)/);
  assert.match(media, /mediaBytesMatchMime/);
  assert.ok(
    media.indexOf('requireWorkspaceMember') < media.indexOf('request.formData()'),
    'membership check must precede upload handling'
  );
  const embed = read('src/app/api/leads/embed/route.ts');
  assert.match(embed, /org\.status === 'SUSPENDED'/);
  assert.doesNotMatch(embed, /error: err\.message/);
});

test('source pins: recovery dispatch is manager-only + rate limited', () => {
  const dispatch = read('src/app/api/recovery/campaigns/[id]/dispatch/route.ts');
  assert.match(dispatch, /\['OWNER', 'ADMIN', 'MANAGER'\]/);
  assert.match(dispatch, /rateLimit\(`recovery-dispatch:/);
});
