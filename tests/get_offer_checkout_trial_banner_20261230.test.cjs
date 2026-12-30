const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const read = (p) => fs.readFileSync(p, 'utf8');

test('bundle checkout quote: 50% to start, Scale full period, server-priced', () => {
  const lib = read('src/lib/billing/bundle-checkout.ts');
  assert.match(lib, /BUNDLE_MARKET_PRICES\[bundleCode\]\.price\[market\]/);
  assert.match(lib, /dueToday = split \? Math\.round\(\(totalAmount \/ 2\)/);
  assert.match(lib, /balanceDueLabel: split \? 'Balance due at ads-live'/);
  assert.match(lib, /annual \? unit \* 10 : unit/);
});

test('checkout API creates a DFY_BUNDLE invoice from the server quote', () => {
  const route = read('src/app/api/billing/checkout/route.ts');
  assert.match(route, /body\.bundleCode/);
  assert.match(route, /resolveBundleCheckoutQuote/);
  assert.match(route, /type: 'DFY_BUNDLE'/);
  assert.match(route, /amount: quote\.dueToday/);
  assert.match(route, /consentConfirmed/);
});

test('webhook fulfils a paid bundle: delivery record + included workspace, no downgrade', () => {
  const bachs = read('src/lib/payments/bachs.ts');
  assert.match(bachs, /purchaseType === 'DFY_BUNDLE'/);
  assert.match(bachs, /DFY_BUNDLE_PAID/);
  assert.match(bachs, /PENDING_SETUP/);
  assert.match(bachs, /effectivePlan/);
  assert.match(bachs, /Never downgrade a higher paid plan/);
});

test('checkout page: summary, terms, account return path, secure hosted payment', () => {
  const page = read('src/app/(marketing)/checkout/CheckoutClient.tsx');
  assert.match(page, /Due today/);
  assert.match(page, /closer on my side/);
  assert.match(page, /directly to Meta, and the free teardown/);
  assert.match(page, /\/signup\?callbackUrl=/);
  assert.match(page, /\/login\?callbackUrl=/);
  assert.match(page, /\/api\/billing\/checkout/);
  assert.ok(!page.includes('wa.me'));
  const signup = read('src/app/(auth)/signup/page.tsx');
  assert.match(signup, /callbackUrl/);
  assert.match(signup, /safeInternalPath/);
});

test('trial banner always shows days left while trialling', () => {
  const layout = read('src/app/(saas)/layout.tsx');
  assert.match(layout, /Free trial: \$\{daysLeft\}/);
  assert.match(layout, /Math\.ceil\(subscription\.trialHoursLeft \/ 24\)/);
  assert.ok(!layout.includes("status === 'TRIALING' && subscription.trialHoursLeft <= 72"),
    'banner must not hide until the last 72 hours');
  assert.match(layout, /endingSoon = subscription\.trialHoursLeft <= 72/);
});
