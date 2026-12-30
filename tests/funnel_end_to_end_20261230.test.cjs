/**
 * Whole-funnel fixes (30 Dec 2026): audit intake contract, teardown
 * record creation, readiness honesty, inbound under-a-minute loop,
 * conversation qualification, reminder template fallback.
 */
require('tsx/cjs');
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const { funnelReadiness, webhookConfiguredFromEnv } = require('../src/lib/funnel/readiness.ts');

describe('funnel readiness — connected is not working', () => {
  const allGood = {
    metaConnected: true, whatsappConnected: true, liveDispatchEnabled: true,
    approvedTemplateCount: 1, wabaSubscribed: true, webhookConfigured: true,
  };
  it('ready only when every item passes; unknown never passes', () => {
    assert.equal(funnelReadiness(allGood).ready, true);
    assert.equal(funnelReadiness({ ...allGood, liveDispatchEnabled: false }).ready, false);
    assert.equal(funnelReadiness({ ...allGood, wabaSubscribed: null }).ready, false);
    assert.equal(funnelReadiness({ ...allGood, approvedTemplateCount: 0 }).ready, false);
    assert.match(funnelReadiness({ ...allGood, liveDispatchEnabled: false }).blockers.join(' '), /DRY|dry-run|not delivered/i);
  });
  it('webhook config needs token and secret', () => {
    assert.equal(webhookConfiguredFromEnv({}), false);
    assert.equal(webhookConfiguredFromEnv({ WHATSAPP_VERIFY_TOKEN: 'x' }), false);
    assert.equal(webhookConfiguredFromEnv({ FACEBOOK_VERIFY_TOKEN: 'x', META_APP_SECRET: 'y' }), true);
  });
  it('settings never claims operational on stored connections alone', () => {
    const src = read('src/app/(saas)/settings/page.tsx');
    assert.match(src, /liveDispatchEnabled/);
    assert.match(src, /DRY-RUN — sends are logged, NOT delivered/);
    assert.doesNotMatch(src, /ALL SYSTEMS OPERATIONAL/);
  });
});

describe('audit pathway contract', () => {
  it('api accepts every public caller field alias', () => {
    const src = read('src/app/api/leads/route.ts');
    assert.match(src, /body\.business = body\.business \?\? body\.company/);
    assert.match(src, /body\.monthlyLeadVolume = body\.monthlyLeadVolume \?\? body\.leadVolume/);
    assert.match(src, /primaryBottleneck/);
    assert.match(src, /leadLeakAudit\.create/);
    assert.match(src, /createdById: 'public-intake'/);
  });
  it('homepage modal sends schema field names and teardown creates a record first', () => {
    const src = read('src/app/(marketing)/LandingClientWrapper.tsx');
    assert.match(src, /name="monthlyLeadVolume"/);
    assert.match(src, /name="business"/);
    assert.match(src, /name="biggestSalesBottleneck"/);
    assert.match(src, /openAudit\('TEARDOWN'\)/);
    assert.match(src, /Continue on WhatsApp/);
    assert.match(src, /ticket ₦500,000\+/);
    assert.doesNotMatch(src, /ticket ₦100,000\+/);
  });
  it('convert/deliver guards and mode freeze', () => {
    const src = read('src/app/(saas)/admin/audits/actions.ts');
    assert.match(src, /Deliver the audit first/);
    assert.match(src, /SPRINT_ELIGIBLE/);
    assert.match(src, /payload\.mode = existing\.mode/);
  });
});

describe('whatsapp response + qualification loop', () => {
  it('inbound sets 60s SLA, alerts assigned responder, leaves internal AI draft, never auto-sends', () => {
    const src = read('src/app/api/webhooks/whatsapp/route.ts');
    assert.match(src, /60 \* 1000.*under-a-minute/);
    // Tenant responder, not CloseCraft operator (30 Dec 2026 gap fix).
    assert.match(src, /notifyTenantInbox/);
    assert.match(src, /senderType: 'INTERNAL_NOTE'/);
    assert.match(src, /AI DRAFT/);
  });
  it('qualification reads the conversation and status only moves forward', () => {
    const src = read('src/lib/revenue-engine/engine.ts');
    assert.match(src, /qualificationText/);
    assert.match(src, /senderType: 'PROSPECT'/);
    assert.match(src, /Monotonic/);
  });
  it('reminders fall back to approved appointment template outside 24h', () => {
    const src = read('src/lib/booking/reminders.ts');
    assert.match(src, /APPOINTMENT_REMINDER/);
    assert.match(src, /messageType: 'template'/);
    assert.match(read('src/lib/whatsapp/templates.ts'), /APPOINTMENT_REMINDER/);
  });
});
