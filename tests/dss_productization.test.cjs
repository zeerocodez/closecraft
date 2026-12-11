/**
 * DSS productization (11 Dec 2026): self-serve checkout account +
 * claim token, email templates, reminders, help centre, funnel wiring.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('tsx/cjs');
const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const { createClaimToken, checkClaimToken, consumeClaimToken, hashClaimToken, emailOptOutToken, verifyEmailOptOutToken } =
  require('../src/lib/dss/account-claim.ts');
const { renderDSSEmail } = require('../src/lib/email/templates/dss.ts');
const { DSS_HELP_GROUPS } = require('../src/lib/dss/help-content.ts');

function fakeClaimDb() {
  const tokens = [];
  const users = [{ id: 'u1', email: 'buyer@example.com', passwordHash: 'claim-pending:x', emailVerified: null }];
  return {
    tokens, users,
    dssClaimToken: {
      create: async ({ data }) => { const r = { id: `t${tokens.length + 1}`, usedAt: null, ...data }; tokens.push(r); return r; },
      findUnique: async ({ where }) => tokens.find((t) => t.tokenHash === where.tokenHash) || null,
      update: async ({ where, data }) => { const r = tokens.find((t) => t.id === where.id); Object.assign(r, data); return r; },
    },
    user: {
      findUnique: async ({ where }) => users.find((u) => u.id === where.id) || null,
      update: async ({ where, data }) => { const u = users.find((x) => x.id === where.id); Object.assign(u, data); return u; },
    },
  };
}

test('claim token: hashed at rest, single use, sets password + verifies email', async () => {
  const db = fakeClaimDb();
  const token = await createClaimToken(db, 'u1');
  assert.ok(token && token.length > 20);
  assert.equal(db.tokens[0].tokenHash, hashClaimToken(token));
  assert.notEqual(db.tokens[0].tokenHash, token);
  assert.equal((await checkClaimToken(db, token)).ok, true);
  assert.equal((await checkClaimToken(db, 'wrong')).ok, false);
  const done = await consumeClaimToken(db, { token, passwordHash: '$2a$10$realhash' });
  assert.equal(done.ok, true);
  assert.equal(db.users[0].passwordHash, '$2a$10$realhash');
  assert.ok(db.users[0].emailVerified instanceof Date);
  const again = await consumeClaimToken(db, { token, passwordHash: '$2a$10$other' });
  assert.equal(again.ok, false);
  assert.equal(again.reason, 'USED');
});

test('claim token expires after 7 days', async () => {
  const db = fakeClaimDb();
  const token = await createClaimToken(db, 'u1', new Date('2026-12-11T00:00:00Z'));
  const late = await checkClaimToken(db, token, new Date('2026-12-19T00:00:01Z'));
  assert.deepEqual(late, { ok: false, reason: 'EXPIRED' });
});

test('email opt-out token verifies only for its email', () => {
  const t = emailOptOutToken('Buyer@Example.com');
  assert.equal(verifyEmailOptOutToken('buyer@example.com', t), true);
  assert.equal(verifyEmailOptOutToken('other@example.com', t), false);
  assert.equal(verifyEmailOptOutToken('buyer@example.com', 'nope'), false);
});

test('new DSS email templates render with plain next steps, no password', () => {
  const claim = renderDSSEmail('DSS-12', { first_name: 'Ade', programme_name: 'Sprint', claim_url: 'https://x/dss/claim?token=t' });
  assert.match(claim.subject, /set your password/i);
  assert.match(claim.text, /Pay → check your email → set password → start Lesson 1/);
  const nudge = renderDSSEmail('DSS-14', { first_name: 'Ade', dashboard_url: 'https://x/d', unsubscribe_url: 'https://x/off' });
  assert.match(nudge.html, /Turn them off/);
  for (const id of ['DSS-13', 'DSS-15', 'DSS-16']) {
    const r = renderDSSEmail(id, {
      first_name: 'Ade', programme_name: 'Sprint', cohort_name: 'Jan', dashboard_url: 'https://x/d',
      balance_amount: '₦50,000', pay_url: 'https://x/d', employer_name: 'Agency', placement_url: 'https://x/p',
    });
    assert.ok(r.subject.length > 5 && r.text.length > 50, id);
  }
});

test('help centre covers required topics with real prices', () => {
  const all = DSS_HELP_GROUPS.flatMap((g) => g.articles.map((a) => `${a.q} ${a.a}`)).join(' ');
  for (const needle of ['₦100,000', '₦20,000', '30-day', '12 of 16', 'weekend', 'readiness', 'instalment', 'dss@closecrafthq.com']) {
    assert.ok(all.toLowerCase().includes(needle.toLowerCase()), needle);
  }
  assert.ok(!/guaranteed job|guarantee you a job/i.test(all));
});

test('wiring: webhook claim email, cron daily, funnel events, help links', () => {
  assert.match(read('src/app/api/webhooks/paystack/route.ts'), /sendClaimWelcomeEmail/);
  assert.match(read('src/app/api/webhooks/paystack/route.ts'), /sendPlacementEmail/);
  const vercel = JSON.parse(read('vercel.json'));
  const cron = vercel.crons.find((c) => c.path === '/api/cron/dss-reminders');
  assert.ok(cron && /^0 \d+ \* \* \*$/.test(cron.schedule), 'daily cron only');
  assert.match(read('src/app/dss/DSSLandingClient.tsx'), /DSS_FUNNEL|api\/dss\/funnel/);
  assert.match(read('src/app/dss/(trainee)/module/[id]/page.tsx'), /DSS_FUNNEL_COMPLETE/);
  assert.match(read('src/lib/practice/credentials.ts'), /DSS_FUNNEL_CERTIFY/);
  assert.match(read('src/app/api/dss/admin/placement/route.ts'), /DSS_FUNNEL_PLACE/);
  assert.match(read('src/app/dss/(trainee)/dashboard/page.tsx'), /\/dss\/help/);
  assert.match(read('src/components/dss/DSSPublicFooter.tsx'), /\/dss\/help/);
  assert.match(read('src/lib/dss/reminders.ts'), /isEmailOptedOut|sendNudgeEmail/);
});
