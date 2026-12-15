const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
require('tsx/cjs');
const {
  scholarshipPriceUSDFor, formatUSD, fulfilDssBachsInvoice, parseDssBachsMetadata,
} = require('../src/lib/dss/bachs-tuition.ts');

test('USD pricing: Sprint $199 scholarship locked $74.50, bundle $250 -> $75, full/pay/saved', () => {
  const sprint = scholarshipPriceUSDFor('dss-career-sprint');
  assert.equal(sprint.fullTuitionUSD, 199);
  assert.equal(sprint.scholarshipPayableUSD, 74.5);
  assert.equal(sprint.savedUSD, 124.5);
  assert.match(sprint.line, /Full tuition \$199 · First-cohort scholarship \(locked rate\): you pay \$74\.50 · You save \$124\.50/);
  const bundle = scholarshipPriceUSDFor('dss-both-routes');
  assert.equal(bundle.fullTuitionUSD, 250);
  assert.equal(bundle.scholarshipPayableUSD, 75);
  assert.equal(scholarshipPriceUSDFor('dss-starter'), null);
  assert.equal(formatUSD(74.5), '$74.50');
});

function invoice(overrides = {}) {
  const meta = {
    product: 'DSS', entity: 'Zeerocodes Automation Limited',
    purpose: 'DSS tuition (diaspora USD)', currency: 'USD',
    reference: 'DSS-USD-1', orderReference: 'DSS-USD-1',
    productSlug: 'dss-career-sprint', programmeName: '4-Week Career Sprint',
    learnerEmail: 'ada@example.com', learnerName: 'Ada',
    scholarshipAwardId: 'award1', paymentPlan: 'FULL',
    fullTuitionUSD: 149, payableUSD: 74.5, savedUSD: 74.5,
  };
  return {
    type: 'DSS_TUITION', currency: 'USD', amount: 74.5,
    customerEmail: 'ada@example.com', metadata: JSON.stringify(meta),
    ...overrides,
  };
}
function deps(calls) {
  return {
    activate: async (input) => { calls.push(['activate', input]); return { activated: true, created: true, enrollmentId: 'enr1', accountCreated: true, claimToken: 'tok', placement: null }; },
    confirmScholarship: async (i) => calls.push(['scholarship', i]),
    confirmStarterCredit: async (i) => calls.push(['starter', i]),
    grantStarterCredit: async (i) => calls.push(['grant', i]),
    markTuitionPlanFirstPaid: async (i) => calls.push(['plan', i]),
    sendClaim: async (i) => calls.push(['claim', i]),
    sendPlacement: async (i) => calls.push(['placement', i]),
  };
}

test('fulfilment: verified USD invoice enrols, confirms scholarship, claim email', async () => {
  const calls = [];
  const result = await fulfilDssBachsInvoice(invoice(), deps(calls));
  assert.equal(result.fulfilled, true);
  assert.equal(calls[0][0], 'activate');
  assert.equal(calls[0][1].amountKobo, 7450);
  assert.equal(calls[0][1].metadata.payableNGN, undefined);
  assert.ok(calls.some(([k]) => k === 'scholarship'));
  assert.ok(calls.some(([k]) => k === 'claim'));
});

test('fulfilment refuses amount/currency mismatch and untagged invoices', async () => {
  const calls = [];
  assert.equal((await fulfilDssBachsInvoice(invoice({ amount: 149 }), deps(calls))).reason, 'AMOUNT_MISMATCH');
  assert.equal((await fulfilDssBachsInvoice(invoice({ currency: 'NGN' }), deps(calls))).reason, 'CURRENCY_MISMATCH');
  assert.equal((await fulfilDssBachsInvoice(invoice({ metadata: '{}' }), deps(calls))).reason, 'MISSING_TAGS');
  assert.equal(calls.length, 0);
});

test('NGN instalment invoice fulfils and marks tuition plan first paid', async () => {
  const meta = {
    product: 'DSS', entity: 'Zeerocodes Automation Limited', currency: 'NGN',
    reference: 'DSS-NGN-1', orderReference: 'DSS-NGN-1',
    productSlug: 'dss-both-routes', programmeName: 'Both Routes',
    learnerEmail: 'bola@example.com', learnerName: 'Bola',
    scholarshipAwardId: null, paymentPlan: 'INSTALMENTS_2',
    originalFeeNGN: 150000, payableNGN: 130000, discountNGN: 20000,
    instalmentAmountKobo: 6500000, totalPayableKobo: 13000000,
  };
  const calls = [];
  const result = await fulfilDssBachsInvoice(
    { type: 'DSS_TUITION', currency: 'NGN', amount: 65000, metadata: JSON.stringify(meta) },
    deps(calls),
  );
  assert.equal(result.fulfilled, true);
  assert.ok(calls.some(([k]) => k === 'plan'));
  assert.equal(parseDssBachsMetadata({ metadata: JSON.stringify(meta) }).reference, 'DSS-NGN-1');
});

test('wiring pins: checkout defaults Bachs, webhook fulfils DSS, no invented fees', () => {
  const checkout = fs.readFileSync(path.join(ROOT, 'src/app/api/dss/checkout/route.ts'), 'utf8');
  assert.match(checkout, /provider !== 'paystack'/);
  assert.match(checkout, /dssBachsReference\('USD'\)/);
  assert.match(checkout, /dssBachsReference\('NGN'\)/);
  const webhook = fs.readFileSync(path.join(ROOT, 'src/lib/payments/bachs.ts'), 'utf8');
  assert.match(webhook, /invoice\.type === 'DSS_TUITION'/);
  assert.match(webhook, /fulfilDssBachsInvoice/);
  const ui = fs.readFileSync(path.join(ROOT, 'src/app/dss/DSSLandingClient.tsx'), 'utf8');
  assert.match(ui, /Outside Nigeria/);
  assert.match(ui, /Bachs \(recommended\)/);
});
