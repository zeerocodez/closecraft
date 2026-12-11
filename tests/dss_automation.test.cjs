/**
 * DSS full automation (11 Dec 2026): registry/kill switches, decision
 * helpers, templates DSS-30..30, digest exception-first, cron wiring.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('tsx/cjs');
const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const { renderDSSEmail } = require('../src/lib/email/templates/dss.ts');
const {
  AUTOMATIONS, isAutomationEnabled, abandonedCheckoutStep,
  scholarshipExpiryAction, instalmentEscalationStage, helpRoomAutoHide,
  buildDigestLines,
} = require('../src/lib/dss/automation.ts');

const DAY = 86400_000;
const NOW = new Date('2026-12-20T09:00:00Z');
const daysAgo = (n) => new Date(NOW.getTime() - n * DAY);

test('registry: every automation has a kill switch, default on, off honoured', () => {
  assert.equal(AUTOMATIONS.length, 6);
  for (const a of AUTOMATIONS) {
    assert.match(a.env, /^DSS_AUTO_/);
    assert.equal(isAutomationEnabled(a.key, {}), true);
    assert.equal(isAutomationEnabled(a.key, { [a.env]: 'off' }), false);
    assert.equal(isAutomationEnabled(a.key, { [a.env]: 'OFF' }), false);
    assert.equal(isAutomationEnabled(a.key, { [a.env]: 'on' }), true);
  }
});

test('abandoned checkout: day 1/3/7 steps, stops after day 14', () => {
  assert.equal(abandonedCheckoutStep(daysAgo(0.5), NOW), null);
  assert.equal(abandonedCheckoutStep(daysAgo(1), NOW), 1);
  assert.equal(abandonedCheckoutStep(daysAgo(3), NOW), 2);
  assert.equal(abandonedCheckoutStep(daysAgo(7), NOW), 3);
  assert.equal(abandonedCheckoutStep(daysAgo(14), NOW), null);
});

test('scholarship expiry: unpaid 14d releases seat, stuck reservation 3d returns', () => {
  assert.equal(scholarshipExpiryAction({ status: 'ACCEPTED', createdAt: daysAgo(13) }, NOW), null);
  assert.equal(scholarshipExpiryAction({ status: 'ACCEPTED', createdAt: daysAgo(14) }, NOW), 'EXPIRE');
  assert.equal(scholarshipExpiryAction({ status: 'OFFERED', createdAt: daysAgo(20) }, NOW), 'EXPIRE');
  assert.equal(scholarshipExpiryAction({ status: 'RESERVED', createdAt: daysAgo(20), updatedAt: daysAgo(2) }, NOW), null);
  assert.equal(scholarshipExpiryAction({ status: 'RESERVED', createdAt: daysAgo(20), updatedAt: daysAgo(3) }, NOW), 'RELEASE_RESERVATION');
  assert.equal(scholarshipExpiryAction({ status: 'REDEEMED', createdAt: daysAgo(30) }, NOW), null);
});

test('instalment ladder: 35d escalation email, 45d human exception, never auto-pause by default', () => {
  assert.equal(instalmentEscalationStage(daysAgo(34), NOW), 'NONE');
  assert.equal(instalmentEscalationStage(daysAgo(35), NOW), 'ESCALATION_EMAIL');
  assert.equal(instalmentEscalationStage(daysAgo(45), NOW), 'EXCEPTION');
  const src = read('src/lib/dss/automation.ts');
  assert.match(src, /DSS_INSTALMENT_ACCESS_PAUSE/);
  assert.match(src, /Nothing was paused automatically/);
});

test('help room auto-hide at 3 distinct reporters', () => {
  assert.equal(helpRoomAutoHide(2), false);
  assert.equal(helpRoomAutoHide(3), true);
  const src = read('src/lib/dss/automation.ts');
  assert.match(src, /reporterStudentId/);
  assert.match(src, /DSS_HELPROOM_AUTOHIDE/);
});

test('digest is exception-first and honest when quiet', () => {
  const quiet = buildDigestLines({
    dateLabel: '2026-12-20', newApplications24h: 0, acceptances24h: 0,
    payments24h: 0, paymentsAmountNGN: 0, atRiskStudents: 0,
    feedbackOverdue: 0, feedbackCritical: 0,
    scholarshipSeatsRemaining: 25, scholarshipSeatsTotal: 25,
    emailFailures24h: 0, automationActions: [], exceptions: [],
    placementSuggestions: [],
  });
  assert.match(quiet[0], /Nothing needs your decision/);
  assert.match(quiet.join(' '), /25 of 25 seats remain/);

  const busy = buildDigestLines({
    dateLabel: '2026-12-20', newApplications24h: 4, acceptances24h: 2,
    payments24h: 1, paymentsAmountNGN: 25000, atRiskStudents: 3,
    feedbackOverdue: 2, feedbackCritical: 1,
    scholarshipSeatsRemaining: 20, scholarshipSeatsTotal: 25,
    emailFailures24h: 1, automationActions: ['2 abandoned-checkout reminder(s)'],
    exceptions: ['Instalment 45+ days outstanding: Ada owes ₦25,000'],
    placementSuggestions: ['Bola is certified (13/16) — suggested match: Example Agency'],
    weeklyLines: ['Active enrolments: 12'],
  });
  assert.match(busy[0], /Needs your decision \(1\)/);
  assert.match(busy.join(' '), /over 48 hours/);
  assert.match(busy.join(' '), /Health:/);
  assert.match(busy.join(' '), /Weekly outcomes snapshot/);
  assert.match(busy.join(' '), /intro sends stay your approval/);
});

test('templates DSS-30..30 render, plain copy, no fake claims', () => {
  const data = {
    first_name: 'Adeola', programme_name: '4-Week Career Sprint',
    amount_line: 'First instalment ₦25,000 of ₦50,000 total',
    step_line: 'Your checkout is saved.',
    price_line: 'Full tuition ₦100,000 · With 50% scholarship you pay ₦50,000 · You save ₦50,000',
    balance_amount: '₦25,000', date_label: '2026-12-20',
    digest_lines: ['<strong>Nothing needs your decision today.</strong>'],
    pay_url: 'https://www.closecrafthq.com/dss/apply',
    apply_url: 'https://www.closecrafthq.com/dss/scholarship',
    dashboard_url: 'https://www.closecrafthq.com/dss/dashboard',
    unsubscribe_url: 'https://www.closecrafthq.com/dss/help',
  };
  for (const id of ['DSS-30', 'DSS-31', 'DSS-32', 'DSS-33', 'DSS-34']) {
    const r = renderDSSEmail(id, data);
    assert.equal(r.templateId, id);
    assert.ok(r.subject.length > 10 && r.html.length > 100 && r.text.length > 50, id);
    assert.ok(!r.text.includes('undefined'), `${id} no undefined`);
    assert.ok(!/guaranteed job|guarantee you a job/i.test(r.text), `${id} no fake claims`);
  }
  assert.match(renderDSSEmail('DSS-30', data).text, /Stop these emails/);
  assert.match(renderDSSEmail('DSS-31', data).text, /Full tuition ₦100,000/);
  assert.match(renderDSSEmail('DSS-31', data).text, /not a rejection/);
  assert.match(renderDSSEmail('DSS-34', data).text, /not failed/);
});

test('wiring: cron runs automation failure-isolated, gallery lists templates, opt-out respected', () => {
  const cron = read('src/app/api/cron/dss-reminders/route.ts');
  assert.match(cron, /runDssAutomation/);
  assert.match(cron, /dispatchNotificationAlert/);
  const gallery = read('src/app/dss/admin/emails/EmailPreviewClient.tsx');
  for (const id of ['DSS-30', 'DSS-31', 'DSS-32', 'DSS-33', 'DSS-34']) assert.ok(gallery.includes(id), id);
  const src = read('src/lib/dss/automation.ts');
  assert.match(src, /isEmailOptedOut/);
  assert.match(src, /deduplicationKey: `dss-abandoned-/);
  assert.match(src, /deduplicationKey: `dss-digest-/);
  assert.match(src, /getNotificationRecipients\('DSS'\)/);
});
