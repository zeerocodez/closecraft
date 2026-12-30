// SLA clock + qualification metrics (30 Dec 2026, competitor standard:
// Respond.io escalation, Gallabox seconds/minutes, Podium book).
const { describe, it: test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const { responseSla, slaPriority, qualificationMetrics, formatWaiting } = require(
  path.join(ROOT, 'src/lib/inbox/sla.ts')
);
const NOW = new Date('2026-12-30T10:00:00Z');
const msg = (senderType, minutesAgo) => ({
  senderType,
  createdAt: new Date(NOW.getTime() - minutesAgo * 60000).toISOString(),
});
const lead = (messages, over = {}) => ({ status: 'ENGAGED', conversations: [{ messages }], ...over });

describe('Response SLA: instant ack + 15-minute human promise, visible escalation', () => {
  test('inside promise, due, overdue, escalate', () => {
    assert.equal(responseSla(lead([msg('PROSPECT', 0.5)]), NOW).level, 'ok');
    assert.match(responseSla(lead([msg('PROSPECT', 3)]), NOW).label, /human reply within 15 min/);
    assert.match(responseSla(lead([msg('PROSPECT', 12)]), NOW).label, /backup alerted, reply now/);
    assert.match(responseSla(lead([msg('PROSPECT', 40)]), NOW).label, /manager take over/);
  });
  test('answered, closed and opted-out are not waiting', () => {
    assert.equal(responseSla(lead([msg('PROSPECT', 30), msg('HUMAN', 29)]), NOW).waiting, false);
    assert.equal(responseSla(lead([msg('PROSPECT', 30)], { status: 'WON' }), NOW).waiting, false);
    assert.equal(responseSla(lead([msg('PROSPECT', 30)], { optedOutOfMarketing: true }), NOW).waiting, false);
    assert.equal(responseSla(lead([]), NOW).waiting, false);
  });
  test('AI draft note does not count as a reply — human must send', () => {
    assert.equal(responseSla(lead([msg('PROSPECT', 30), msg('INTERNAL_NOTE', 29)]), NOW).waiting, true);
  });
  test('instant acknowledgement does not clear the human SLA clock', () => {
    const s = responseSla(lead([msg('PROSPECT', 20), msg('AI_ACK', 19.9)]), NOW);
    assert.equal(s.waiting, true);
    assert.match(s.label, /manager take over/);
  });
  test('priority: longest waiting first', () => {
    const a = { ...lead([msg('PROSPECT', 2)]), id: 'a' };
    const b = { ...lead([msg('PROSPECT', 20)]), id: 'b' };
    const c = { ...lead([msg('PROSPECT', 60), msg('HUMAN', 59)]), id: 'c' };
    assert.deepEqual(slaPriority([a, c, b], NOW).map((l) => l.id), ['b', 'a', 'c']);
  });
  test('formatWaiting', () => {
    assert.equal(formatWaiting(0.2), 'under 1m');
    assert.equal(formatWaiting(75), '1h 15m');
  });
});

describe('Qualification metrics: need, budget, timeline, decision-maker', () => {
  test('counts known, names missing', () => {
    const q = qualificationMetrics({ qualificationData: { need: 'Implants', budget: '₦150k', timeline: '', authority: null } });
    assert.equal(q.answered, 2);
    assert.deepEqual(q.missing, ['Timeline', 'Decision-maker']);
  });
  test('legacy placeholders/inferences never count as known (false 4/4 fix)', () => {
    const q = qualificationMetrics({ qualificationData: {
      need: 'Hi, I run a clinic and need booked calls. Ticket ₦150,000.',
      budget: '₦150,000', timeline: '1-3 months', authority: 'Contact / Pending Discovery',
    } });
    assert.equal(q.answered, 2);
    assert.deepEqual(q.missing, ['Timeline', 'Decision-maker']);
    const all = qualificationMetrics({ qualificationData: {
      need: 'General inquiry', budget: 'Stated in notes', timeline: 'Flexible', authority: 'Individual',
    } });
    assert.equal(all.answered, 0);
  });
  test('no data = 0/4, never guessed', () => {
    assert.equal(qualificationMetrics({}).answered, 0);
  });
});

describe('Inbox wiring: SLA + metrics visible, no card', () => {
  const client = fs.readFileSync(path.join(ROOT, 'src/app/(saas)/inbox/InboxClient.tsx'), 'utf8');
  test('list priority + SLA chip, header pill + qualified x/4', () => {
    assert.ok(client.includes('slaPriority(filteredLeads, nowTick)'));
    assert.ok(client.includes('responseSla(lead, nowTick)'));
    assert.ok(client.includes('Known {q.answered}/{q.total}'));
    assert.ok(!client.includes('Your next step'));
  });
});
