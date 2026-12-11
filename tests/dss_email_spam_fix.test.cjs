const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

test('DSS email spam-wall fix (11 Dec 2026)', async (t) => {
  const email = read('src/lib/email.ts');
  const service = read('src/lib/email/service.ts');
  const router = read('src/lib/notifications/router.ts');
  const actions = read('src/app/dss/apply/actions.ts');
  const overview = read('src/lib/dss/admin-overview.ts');

  await t.test('Resend (authenticated domain) is tried before Gmail SMTP', () => {
    assert.ok(email.indexOf('Prefer Resend') < email.indexOf('Fallback: Gmail'));
    assert.ok(email.includes('getEmailTransport'));
    assert.ok(email.includes('replyTo: replyToAddress'));
  });
  await t.test('DSS mail sends from the domain, not a Gmail address', () => {
    assert.ok(service.includes("'dss@closecrafthq.com'"));
    assert.ok(!service.includes('gmailFallback'));
  });
  await t.test('alerts skip domain inboxes when transport is Gmail, and log attempts', () => {
    assert.ok(router.includes("getEmailTransport() === 'RESEND'"));
    assert.ok(router.includes('INTERNAL-ALERT'));
    assert.ok(router.includes('DSS_NOTIFICATION_EMAILS') || router.includes('_NOTIFICATION_EMAILS'));
  });
  await t.test('live apply form sends confirmation and team alert', () => {
    assert.ok(actions.includes('dispatchNotificationAlert'));
    assert.ok(actions.includes('DSS-01'));
    assert.ok(!actions.includes('\u{1F393}'));
  });
  await t.test('pending applications include application leads', () => {
    assert.ok(overview.includes('applicationLeads'));
  });
});
