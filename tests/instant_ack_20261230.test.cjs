// Instant acknowledgement + feasible human SLA (30 Dec 2026).
// Emmanuel: "Under a minute is not feasible for human." Promise is
// now instant pre-approved ack, named human reply within 15 minutes
// in coverage. No surface may promise a human under a minute again.
const { describe, it: test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const { shouldSendInstantAck, instantAckText, HUMAN_REPLY_SLA_MINUTES } = require(
  path.join(ROOT, 'src/lib/whatsapp/instantAck.ts')
);
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

describe('Instant ack decision: one per episode, never on STOP/off', () => {
  const base = { optedOut: false, enabled: true, priorOutboundCount: 0, minutesSincePreviousProspectMessage: null };
  test('first-ever enquiry acks instantly', () => {
    assert.equal(shouldSendInstantAck(base), true);
  });
  test('follow-up messages in the same episode do not re-ack', () => {
    assert.equal(shouldSendInstantAck({ ...base, priorOutboundCount: 1, minutesSincePreviousProspectMessage: 5 }), false);
    assert.equal(shouldSendInstantAck({ ...base, priorOutboundCount: 3, minutesSincePreviousProspectMessage: 300 }), false);
  });
  test('returning customer after 12h+ is a new episode', () => {
    assert.equal(shouldSendInstantAck({ ...base, priorOutboundCount: 3, minutesSincePreviousProspectMessage: 12 * 60 }), true);
  });
  test('STOP and tenant toggle off never ack', () => {
    assert.equal(shouldSendInstantAck({ ...base, optedOut: true }), false);
    assert.equal(shouldSendInstantAck({ ...base, enabled: false }), false);
  });
  test('wording sets expectation, quotes no price, makes no promise', () => {
    const t = instantAckText('Apex Clinic');
    assert.match(t, /Apex Clinic/);
    assert.match(t, new RegExp(`within ${HUMAN_REPLY_SLA_MINUTES} minutes during our coverage hours`));
    assert.doesNotMatch(t, /₦|\$|guarantee|discount/i);
  });
});

describe('Wiring: ack cannot clear the human clock or bypass gates', () => {
  test('webhook sends AI_ACK via the gated sender, failure-isolated', () => {
    const hook = read('src/app/api/webhooks/whatsapp/route.ts');
    assert.match(hook, /senderType: 'AI_ACK'/);
    assert.match(hook, /shouldSendInstantAck/);
    assert.match(hook, /human reply within 15 minutes/);
    assert.doesNotMatch(hook, /reply within 1 minute/);
  });
  test('kill switch covers AI_ACK; SLA counts only HUMAN/AI', () => {
    assert.match(read('src/lib/whatsapp.ts'), /senderType === 'AI' \|\| senderType === 'AI_ACK'/);
    assert.match(read('src/app/api/settings/guardrails/route.ts'), /senderType: \{ in: \['HUMAN', 'AI'\] \}/);
  });
  test('tenant toggle exists in settings + guardrails UI', () => {
    assert.match(read('src/lib/ai/settings.ts'), /instantAck: true/);
    assert.match(read('src/app/(saas)/settings/GuardrailsCard.tsx'), /Instant acknowledgement/);
  });
});

describe('No surface promises a human under a minute', () => {
  const surfaces = [
    'src/app/(marketing)/LandingClientWrapper.tsx',
    'src/lib/data/homepage-faqs.ts',
    'src/app/(marketing)/early-access/EarlyAccessClient.tsx',
    'src/app/(marketing)/services/lead-generation/LeadGenClient.tsx',
    'src/components/landing/ProductPackages.tsx',
    'src/lib/services/catalogue.ts',
  ];
  for (const p of surfaces) {
    test(p, () => {
      const s = read(p).replace(/\s+/g, ' ');
      assert.doesNotMatch(s, /under a minute|Respond < 1 min|within 1 minute/i);
      assert.match(s, /instant(ly)? acknowledg|acknowledged instantly/i);
      assert.match(s, /15 minutes in coverage|15 minutes during|within 15/);
    });
  }
});
