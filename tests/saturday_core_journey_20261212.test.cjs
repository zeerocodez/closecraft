/**
 * Saturday core-journey walk (12 Dec 2026) — regression pins for the
 * small friction fixes shipped that day:
 *  1. Agent #1 approved sends never leave outside 08:00–20:00, and an
 *     in-window cron tick exists to actually send them.
 *  2. /inbox?leadId= deep links land on that enquiry.
 *  3. The website widget embed snippet points at the real domain and
 *     carries data-host so submissions reach CloseCraft, not the
 *     customer's own site.
 *  4. An empty Inbox offers the connect next action.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('agent executor re-checks send hours before dispatching a waiting send', () => {
  const service = read('src/lib/agents/lead-recovery/service.ts');
  const branch = service.slice(service.indexOf("payload.state === 'APPROVED_WAITING_WINDOW'"));
  assert.ok(branch.includes('isWithinSendHours(now, timeZone)'),
    'waiting-window dispatch re-checks the send window');
  assert.ok(branch.includes('deferredOutsideWindow'),
    'out-of-window ticks defer instead of sending');
});

test('follow-ups cron (10:00 Lagos, in-window) ticks the agent executor', () => {
  const route = read('src/app/api/cron/follow-ups/route.ts');
  assert.ok(route.includes('runLeadRecoveryTick'),
    'in-window tick exists so approved sends can leave');
  assert.ok(route.includes("actionType: { not: 'AGENT_TOUCH' }"),
    'legacy follow-up sender still never executes agent timers directly');
  const vercel = JSON.parse(read('vercel.json'));
  assert.equal(vercel.crons.find((c) => c.path === '/api/cron/follow-ups').schedule, '0 9 * * *');
});

test('inbox honours ?leadId= deep links, scoped to the workspace', () => {
  const page = read('src/app/(saas)/inbox/page.tsx');
  assert.ok(page.includes('searchParams'), 'inbox page reads search params');
  assert.ok(page.includes('initialLeadId'), 'inbox page passes the requested lead');
  assert.ok(page.includes('leads.some'), 'requested id is validated against workspace leads');
  const client = read('src/app/(saas)/inbox/InboxClient.tsx');
  assert.ok(client.includes('initialLeadId'), 'inbox client accepts the deep-linked lead');
});

test('widget embed snippet uses the real domain and data-host', () => {
  const settings = read('src/app/(saas)/settings/page.tsx');
  assert.ok(settings.includes('https://www.closecrafthq.com/closecraft.js'),
    'embed script loads from closecrafthq.com');
  assert.ok(settings.includes('data-host="https://www.closecrafthq.com"'),
    'embed posts submissions to CloseCraft, not the host site');
  assert.ok(!settings.includes('app.closecraft.com'),
    'no stale app.closecraft.com embed domain');
});

test('empty inbox offers the connect next action', () => {
  const client = read('src/app/(saas)/inbox/InboxClient.tsx');
  assert.ok(client.includes('No enquiries yet.'), 'day-0 empty state exists');
  assert.ok(client.includes("href: '/settings#whatsapp'"), 'empty state links WhatsApp connect');
  assert.ok(client.includes("href: '/settings#meta-ads'"), 'empty state links Meta Ads connect');
});

test('overview has ONE attention surface (12 Dec decision default)', () => {
  const dash = read('src/app/(saas)/dashboard/page.tsx');
  assert.ok(dash.includes('Needs Attention Now'), 'priority strip is the attention surface');
  assert.ok(!dash.includes('Needs Your Attention'), 'duplicate attention section removed');
  assert.equal((dash.match(/Hot Leads Waiting/g) || []).length, 1, 'hot leads said once');
  assert.ok(!dash.includes('LiveLeadSimulatorModal'), 'header keeps one primary action');
});

test('pipeline defaults to List on mobile, toggle wins', () => {
  const pipe = read('src/app/(saas)/pipeline/PipelineClient.tsx');
  assert.ok(pipe.includes("matchMedia('(max-width: 767px)')"), 'mobile breakpoint checked');
  assert.ok(pipe.includes('viewTouched'), 'manual toggle overrides default');
});

test('recovery revenue label is honest (all won deals, not attributed)', () => {
  const metrics = read('src/components/recovery/RecoveryAttributionMetrics.tsx');
  assert.ok(metrics.includes('Won Deals Value (All Deals)'));
  assert.ok(!metrics.includes('Verified Recovered Revenue'));
  assert.ok(!metrics.includes('100% Attributed'));
});

test('homepage autonomy claim matches Tier-3 act-with-approval', () => {
  const landing = read('src/app/(marketing)/LandingClientWrapper.tsx');
  assert.ok(landing.includes('Nothing sends without your approval'));
  assert.ok(!landing.includes('Agent sends the first response'));
  const page = read('src/app/(marketing)/page.tsx');
  assert.ok(!page.includes('automates follow-up'));
});
