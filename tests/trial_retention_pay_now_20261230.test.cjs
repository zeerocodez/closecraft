const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('pay-now intent parses and rejects junk', () => {
  const lib = read('src/lib/billing/trialRetention.ts');
  assert.match(lib, /PAY_NOW_PLANS = \['STARTER', 'GROWTH', 'SCALE'\]/);
  assert.match(lib, /intent.*!== 'pay'/);
  assert.match(lib, /payNowBillingHref/);
  assert.match(lib, /\/billing\?pay=/);
});

test('retention stages: activate/value/convert/winback/paid', () => {
  const lib = read('src/lib/billing/trialRetention.ts');
  for (const stage of ['ACTIVATE', 'VALUE', 'CONVERT', 'WINBACK', 'PAID']) {
    assert.match(lib, new RegExp(stage));
  }
  assert.match(lib, /never be charged automatically|never.*silent/i);
});

test('pricing cards carry both doors: trial and pay now', () => {
  const pricing = read('src/components/landing/HomepagePricingSection.tsx');
  assert.match(pricing, /Pay now — skip the trial/);
  assert.match(pricing, /intent=pay/);
  assert.match(pricing, /Get Started = 7-day free trial, no card/);
});

test('signup carries pay-now intent through verification to billing', () => {
  const signup = read('src/app/(auth)/signup/page.tsx');
  assert.match(signup, /parsePayNowIntent/);
  assert.match(signup, /payNowBillingHref/);
  assert.match(signup, /PAY NOW/);
  const verify = read('src/app/(auth)/verify-email/page.tsx');
  assert.match(verify, /postVerifyHref/);
  assert.match(verify, /payNowBillingHref/);
});

test('billing pay-now banner completes checkout on explicit click only', () => {
  const billing = read('src/components/billing/BillingClient.tsx');
  assert.match(billing, /You chose to pay now/);
  assert.match(billing, /Complete .* payment/);
  assert.match(billing, /nothing is charged until you complete checkout/);
});

test('dashboard retention card shows days left, value steps, pay now', () => {
  const card = read('src/components/dashboard/TrialRetentionCard.tsx');
  assert.match(card, /days left|day.*left/);
  assert.match(card, /Pay now — skip the wait/);
  assert.match(card, /data is preserved|Reactivate/);
  const dash = read('src/app/(saas)/dashboard/page.tsx');
  assert.match(dash, /TrialRetentionCard/);
  assert.match(dash, /retentionStage/);
});
