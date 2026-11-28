// Phase 4 (proof of value): the "Your results" panel on the Overview —
// enquiries received, first-reply time, replies sent, deals closed and
// their value over the last 30 days, all computed from real records by
// an org-scoped DAL. Pins: tenant isolation on every query, the honest
// won-date proxy, plain-language labels, and no fabricated numbers.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

const dal = read('src/lib/dal/results.ts');
const metrics = read('src/lib/results/metrics.ts');
const panel = read('src/components/dashboard/ResultsPanel.tsx');
const page = read('src/app/(saas)/dashboard/page.tsx');

test('results DAL is tenant-scoped on every query', () => {
  assert.ok(dal.includes('export async function getResultsSummary'));
  assert.ok(dal.includes('where: { organizationId, isArchived: false'), 'period leads scoped to the org');
  assert.ok(dal.includes("where: { organizationId, status: 'WON'"), 'won leads scoped to the org');
  assert.ok(dal.includes('conversation: { organizationId }'), 'message count scoped via the conversation');
  assert.ok(dal.includes('organizationId,'), 'conversations scoped to the org');
});

test('results window is the last 30 days and the won-date proxy is documented', () => {
  assert.ok(dal.includes('const PERIOD_DAYS = 30'));
  assert.ok(dal.includes('PERIOD_DAYS * 24 * 60 * 60 * 1000'));
  // Lead has no wonAt; the DAL must say plainly that updatedAt is a proxy.
  assert.ok(dal.includes('wonAt'), 'the wonAt limitation is documented in the DAL');
  assert.ok(dal.includes("status: 'WON'"));
});

test('enquiry sources are classified with the inbox rules', () => {
  assert.ok(dal.includes("includes('FACEBOOK')"));
  assert.ok(dal.includes("includes('INSTAGRAM')"));
  assert.ok(dal.includes("includes('WEBSITE')"));
  assert.ok(dal.includes("includes('WHATSAPP')"));
  assert.ok(dal.includes("return 'OTHER'"), 'unclassifiable sources are OTHER, never guessed');
});

test('first-reply math: median + first inbound -> first outbound', () => {
  assert.ok(metrics.includes('export function median'));
  assert.ok(metrics.includes('export function firstReplyMinutes'));
  assert.ok(metrics.includes("m.senderType === 'PROSPECT'"), 'anchored on the first inbound message');
  assert.ok(metrics.includes('export function formatReplyTime'));
  assert.ok(metrics.includes("return '—'"), 'no data renders an honest dash, not a zero');
});

test('panel uses plain loop language and only summary-driven numbers', () => {
  for (const label of [
    'Your results',
    'Enquiries received',
    'First reply (median)',
    'Replies & follow-ups sent',
    'Deals closed',
    'Value of deals closed',
  ]) {
    assert.ok(panel.includes(label), `missing label: ${label}`);
  }
  assert.ok(panel.includes('enquiries.total'));
  assert.ok(panel.includes('dealsClosed.valueNgn'));
  assert.ok(panel.includes('formatReplyTime(firstReply.medianMinutes)'));
  assert.ok(!/₦\d/.test(panel), 'no hardcoded naira amounts — every number comes from the summary');
  assert.ok(panel.includes('/dashboard/analytics'), 'links onward to the full analytics view');
});

test('dashboard computes the summary from the session org and mounts the panel', () => {
  assert.ok(page.includes('const resultsSummary = await getResultsSummary(organizationId, now)'));
  assert.ok(page.includes('<ResultsPanel summary={resultsSummary} />'));
});
