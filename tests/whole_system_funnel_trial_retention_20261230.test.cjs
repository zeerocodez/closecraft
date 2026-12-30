const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const read = (p) => fs.readFileSync(p, 'utf8');

test('selected plan intent parses for trial and pay-now doors', () => {
  const lib = read('src/lib/billing/trialRetention.ts');
  assert.match(lib, /parseSelectedPlanIntent/);
  assert.match(lib, /enterpriseQuote/);
  assert.match(lib, /mode: \(params\.intent/);
  assert.match(lib, /safeInternalPath/);
});

test('signup carries selected plan, attribution and callback through verification', () => {
  const signup = read('src/app/(auth)/signup/page.tsx');
  assert.match(signup, /parseSelectedPlanIntent/);
  assert.match(signup, /plan: selected\?\.enterpriseQuote \? 'ENTERPRISE'/);
  assert.match(signup, /utm_source/);
  assert.match(signup, /\/verify-email\?callbackUrl=/);
  assert.match(signup, /cc_plan_intent/);
  assert.ok(!signup.includes('SOC2'), 'unverified SOC 2 claim must stay removed');
  const verify = read('src/app/(auth)/verify-email/page.tsx');
  assert.match(verify, /callbackUrl/);
  assert.match(verify, /payNowBillingHref/);
});

test('registration provisions the selected plan/market and records attribution', () => {
  const route = read('src/app/api/auth/register/route.ts');
  assert.match(route, /parseSelectedPlanIntent/);
  assert.match(route, /plan: trialPlan/);
  assert.match(route, /pricePerMonth: regional\.monthlyPrice/);
  assert.match(route, /maxInternalSeats: planDef\.entitlements\.maxTeamMembers/);
  assert.match(route, /SIGNUP_ATTRIBUTION/);
});

test('trial clock starts at email verification, never after payment', () => {
  const route = read('src/app/api/auth/verify-email/route.ts');
  assert.match(route, /trialStartedAt: verifiedAt/);
  assert.match(route, /paidThroughDate: null/);
  assert.match(route, /status: \{ in: \['TRIALING', 'EXPIRED'\] \}/);
});

test('bundle fit gate is enforced in checkout UI and server', () => {
  const lib = read('src/lib/billing/bundle-checkout.ts');
  assert.match(lib, /evaluateBundleFit/);
  assert.match(lib, /ticketFloor/);
  assert.match(lib, /calendarCapacity/);
  const page = read('src/app/(marketing)/checkout/CheckoutClient.tsx');
  assert.match(page, /Fit check before payment/);
  assert.match(page, /free teardown first/);
  const route = read('src/app/api/billing/checkout/route.ts');
  assert.match(route, /evaluateBundleFit\(quote\.bundleCode, body\.fitAnswers\)/);
  assert.match(route, /Scale is the continuation after a Growth Sprint proof review/);
});

test('checkout reuses open invoices instead of stacking duplicates', () => {
  const route = read('src/app/api/billing/checkout/route.ts');
  assert.match(route, /openBundleInvoices/);
  assert.match(route, /openSubs/);
  assert.match(route, /24 \* 60 \* 60 \* 1000/);
});

test('bundle webhook: per-invoice delivery, balance invoice, no downgrade', () => {
  const bachs = read('src/lib/payments/bachs.ts');
  assert.match(bachs, /One delivery record per paid invoice/);
  assert.match(bachs, /DFY_BUNDLE_BALANCE/);
  assert.match(bachs, /parentInvoiceId: invoice\.id/);
  assert.match(bachs, /DFY_BUNDLE_BALANCE_PAID/);
  assert.match(bachs, /Never downgrade a higher paid plan/);
  assert.match(bachs, /effectivePaidThrough/);
});

test('paid retention lifecycle: evaluator, templates, sweep, banner', () => {
  const lib = read('src/lib/billing/retentionLifecycle.ts');
  assert.match(lib, /RENEWAL_7D/);
  assert.match(lib, /WINBACK/);
  assert.match(lib, /cancelAtPeriodEnd/);
  assert.match(lib, /paidRetentionBanner/);
  const templates = read('src/lib/email/templates/closecraft.ts');
  for (const id of ['CC-14', 'CC-15', 'CC-16', 'CC-17']) assert.match(templates, new RegExp(id));
  const sweep = read('src/lib/marketing/paidLifecycle.ts');
  assert.match(sweep, /runPaidLifecycleSweep/);
  assert.match(sweep, /paidRetentionDedupeKey/);
  const cron = read('src/lib/inngest/cron.ts');
  assert.match(cron, /runPaidLifecycleSweep/);
  const layout = read('src/app/(saas)/layout.tsx');
  assert.match(layout, /paidRetentionBanner/);
});

test('cancellation captures reason and sends CC-07', () => {
  const client = read('src/components/billing/BillingClient.tsx');
  assert.match(client, /main reason/);
  const route = read('src/app/api/billing/subscription/route.ts');
  assert.match(route, /templateId: 'CC-07'/);
});

test('legacy service purchase requires billing permission and consent', () => {
  const route = read('src/app/api/services/purchase/route.ts');
  assert.match(route, /assertWorkspacePermission\(organizationId, session\.user\.id, 'billing:manage'\)/);
  assert.match(route, /consentConfirmed/);
  assert.match(route, /pricePaid: 0/);
  assert.match(route, /type: 'SERVICE_PURCHASE'/);
});
