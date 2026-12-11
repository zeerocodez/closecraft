/**
 * DSS enquiry follow-up sequence (11 Dec 2026): templates DSS-17..21,
 * step timing, stop rules, dedupe keys, cron + enquiry wiring.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('tsx/cjs');
const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const { renderDSSEmail } = require('../src/lib/email/templates/dss.ts');
const { FOLLOWUP_STEPS, nextFollowupStep, isSequenceStopped, followupDedupeKey } =
  require('../src/lib/dss/followup-sequence.ts');

const DATA = {
  first_name: 'Adeola', programme_name: 'Digital Sales School',
  route_name: '4-Week Career Sprint', readiness_label: 'Ready, with support',
  seats_line: 'January 2027 cohort is capped at 45 students and 38 places remain at the time of writing.',
  cta_url: 'https://www.closecrafthq.com/dss/apply',
  whatsapp_url: 'https://wa.me/2349026365853',
  unsubscribe_url: 'https://www.closecrafthq.com/api/dss/email-optout?email=a@b.c&token=x',
};

test('follow-up templates render html+text, one CTA, unsubscribe, no fake claims', () => {
  for (const id of ['DSS-17', 'DSS-18', 'DSS-19', 'DSS-20', 'DSS-21']) {
    const r = renderDSSEmail(id, DATA);
    assert.equal(r.templateId, id);
    assert.ok(r.subject.length > 10 && r.html.includes('Adeola') && r.text.includes('Adeola'));
    assert.ok(r.html.includes('Stop these emails'), `${id} unsubscribe`);
    assert.ok(!/guaranteed job|guarantee you a job|testimonial/i.test(r.text), `${id} no fake claims`);
    assert.ok(!r.text.includes('undefined'), `${id} no undefined`);
  }
  assert.match(renderDSSEmail('DSS-18', DATA).text, /\$800–\$1,800/);
  assert.match(renderDSSEmail('DSS-18', DATA).text, /not a promise/);
  assert.match(renderDSSEmail('DSS-19', DATA).text, /₦20,000 Starter/);
  assert.match(renderDSSEmail('DSS-19', DATA).text, /30-day money-back/);
  assert.match(renderDSSEmail('DSS-20', DATA).text, /do not guarantee anyone a job/i);
});

test('step timing: day1/3/5/10, earliest unsent only, ends after day 10 step', () => {
  const created = new Date('2026-12-01T09:00:00Z');
  assert.equal(nextFollowupStep(created, new Date('2026-12-01T20:00:00Z'), []), null);
  assert.equal(nextFollowupStep(created, new Date('2026-12-02T10:00:00Z'), []).step, 1);
  assert.equal(nextFollowupStep(created, new Date('2026-12-05T10:00:00Z'), [1]).step, 2);
  assert.equal(nextFollowupStep(created, new Date('2026-12-12T10:00:00Z'), [1, 2, 3]).step, 4);
  assert.equal(nextFollowupStep(created, new Date('2026-12-20T10:00:00Z'), [1, 2, 3, 4]), null);
  assert.deepEqual(FOLLOWUP_STEPS.map((s) => s.dayOffset), [1, 3, 5, 10]);
});

test('stop rules: converted, unsubscribed, closed, archived', () => {
  assert.equal(isSequenceStopped({ status: 'NEW' }, true, false), 'converted');
  assert.equal(isSequenceStopped({ status: 'NEW', optedOutOfMarketing: true }, false, false), 'unsubscribed');
  assert.equal(isSequenceStopped({ status: 'NEW' }, false, true), 'unsubscribed');
  assert.equal(isSequenceStopped({ status: 'WON' }, false, false), 'closed');
  assert.equal(isSequenceStopped({ status: 'NEW', isArchived: true }, false, false), 'archived');
  assert.equal(isSequenceStopped({ status: 'NEW' }, false, false), null);
  assert.equal(followupDedupeKey('lead1', 2), 'dss-followup-lead1-step2');
});

test('wiring: daily cron runs sequence, enquiry sends immediate confirmation, gallery lists templates', () => {
  assert.match(read('src/lib/dss/reminders.ts'), /runDssFollowupSequence/);
  assert.match(read('src/app/api/dss/enquiry/route.ts'), /sendEnquiryConfirmation/);
  const gallery = read('src/app/dss/admin/emails/EmailPreviewClient.tsx');
  for (const id of ['DSS-17', 'DSS-18', 'DSS-19', 'DSS-20', 'DSS-21']) assert.ok(gallery.includes(id));
  assert.match(read('src/app/dss/admin/emails/page.tsx'), /Enquiry follow-up sequence/);
  // Sequence stops on enrolment + respects opt-out in the runner.
  const seq = read('src/lib/dss/followup-sequence.ts');
  assert.match(seq, /enrolledEmails/);
  assert.match(seq, /isEmailOptedOut/);
});
