const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
require('tsx/cjs');
const {
  PAYMENT_ENTITY, paymentTagMetadata, classifyBachsInvoice, classifyPaystackRecord,
  summarizePaymentSplit, paymentRowsToCsv, bachsInvoiceToRow, paystackEventToRow,
  loadPaymentRows, filterPaymentRows,
} = require('../src/lib/payments/payment-tags.ts');

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('tag metadata carries product/entity/purpose', () => {
  assert.deepEqual(paymentTagMetadata('DSS', 'DSS tuition'), {
    product: 'DSS', entity: 'Zeerocodes Automation Limited', purpose: 'DSS tuition',
  });
  assert.equal(PAYMENT_ENTITY, 'Zeerocodes Automation Limited');
});

test('Bachs classification: stored tags win, type/reference provable, else UNCLASSIFIED', () => {
  assert.equal(classifyBachsInvoice({
    type: 'DSS_TUITION', invoiceNumber: 'DSS-USD-1',
    metadata: JSON.stringify({ product: 'DSS', entity: PAYMENT_ENTITY, purpose: 'DSS tuition (diaspora USD)' }),
  }).classification, 'TAGGED');
  const legacyDss = classifyBachsInvoice({ type: 'DSS_TUITION', invoiceNumber: 'DSS-NGN-2', metadata: '{}' });
  assert.equal(legacyDss.product, 'DSS');
  assert.equal(legacyDss.classification, 'LEGACY_PROVABLE');
  const legacySaas = classifyBachsInvoice({ type: 'SOFTWARE_SUBSCRIPTION', invoiceNumber: 'INV-9', metadata: null });
  assert.equal(legacySaas.product, 'CLOSECRAFT_SAAS');
  assert.equal(legacySaas.purpose, 'CloseCraft SaaS subscription');
  assert.equal(classifyBachsInvoice({ type: 'USAGE_CREDIT', invoiceNumber: 'CC-INV-CR-1' }).product, 'CLOSECRAFT_SAAS');
  const unknown = classifyBachsInvoice({ type: 'MYSTERY', invoiceNumber: 'INV-1', metadata: '{}' });
  assert.equal(unknown.product, 'UNCLASSIFIED');
  assert.equal(unknown.entity, 'Unclassified');
});

test('Paystack classification: DSS metadata/reference provable, bare charge unclassified', () => {
  assert.equal(classifyPaystackRecord({
    reference: 'DSS-ORD-1', metadata: { product: 'DSS', entity: PAYMENT_ENTITY, purpose: 'DSS tuition' },
  }).classification, 'TAGGED');
  assert.equal(classifyPaystackRecord({
    reference: 'abc', metadata: { productSlug: 'dss-career-sprint', orderReference: 'DSS-ORD-2' },
  }).product, 'DSS');
  assert.equal(classifyPaystackRecord({ reference: 'CC-INV-1', metadata: {} }).product, 'CLOSECRAFT_SAAS');
  assert.equal(classifyPaystackRecord({ reference: 'randomref', metadata: {} }).product, 'UNCLASSIFIED');
});

test('split totals by product+entity+currency; currencies never mix; refunds/outstanding separate', () => {
  const rows = [
    bachsInvoiceToRow({ invoiceNumber: 'DSS-USD-1', type: 'DSS_TUITION', currency: 'USD', amount: 74.5, status: 'PAID', metadata: JSON.stringify({ product: 'DSS', entity: PAYMENT_ENTITY, purpose: 'DSS tuition (diaspora USD)' }) }),
    bachsInvoiceToRow({ invoiceNumber: 'DSS-NGN-1', type: 'DSS_TUITION', currency: 'NGN', amount: 50000, status: 'PAID', metadata: '{}' }),
    bachsInvoiceToRow({ invoiceNumber: 'CC-INV-SUB-1', type: 'SOFTWARE_SUBSCRIPTION', currency: 'NGN', amount: 15000, status: 'PAID', metadata: '{}' }),
    bachsInvoiceToRow({ invoiceNumber: 'CC-INV-SUB-2', type: 'SOFTWARE_SUBSCRIPTION', currency: 'NGN', amount: 35000, status: 'APPROVED', metadata: '{}' }),
    bachsInvoiceToRow({ invoiceNumber: 'INV-?', type: 'MYSTERY', currency: 'NGN', amount: 999, status: 'PAID', metadata: '{}' }),
    paystackEventToRow({
      eventType: 'refund.processed', processedAt: new Date('2026-12-11T10:00:00Z'),
      payload: JSON.stringify({
        event: 'refund.processed',
        data: { reference: 'DSS-ORD-9', amount: 2500000, currency: 'NGN', metadata: { productSlug: 'dss-starter' } },
        paymentTag: { product: 'DSS', entity: PAYMENT_ENTITY, purpose: 'DSS tuition', classification: 'TAGGED' },
      }),
    }),
  ];
  const buckets = summarizePaymentSplit(rows);
  const dssUsd = buckets.find((b) => b.product === 'DSS' && b.currency === 'USD');
  assert.equal(dssUsd.collected, 74.5);
  const dssNgn = buckets.find((b) => b.product === 'DSS' && b.currency === 'NGN');
  assert.equal(dssNgn.collected, 50000);
  assert.equal(dssNgn.refunded, 25000);
  const saas = buckets.find((b) => b.product === 'CLOSECRAFT_SAAS');
  assert.equal(saas.collected, 15000);
  assert.equal(saas.outstanding, 35000);
  const un = buckets.find((b) => b.product === 'UNCLASSIFIED');
  assert.equal(un.unclassifiedCount, 1);
  assert.equal(un.collected, 999); // shown as unclassified, never allocated to a product
});

test('CSV export: header, tagged rows, quoting', () => {
  const csv = paymentRowsToCsv([
    bachsInvoiceToRow({
      invoiceNumber: 'DSS-NGN-1', type: 'DSS_TUITION', currency: 'NGN', amount: 50000,
      status: 'PAID', customerEmail: 'ada@example.com', createdAt: new Date('2026-12-11T09:00:00Z'),
      paidAt: new Date('2026-12-11T09:05:00Z'),
      metadata: JSON.stringify({ product: 'DSS', entity: PAYMENT_ENTITY, purpose: 'DSS tuition, scholarship' }),
    }),
  ]);
  const lines = csv.trim().split('\n');
  assert.match(lines[0], /^reference,provider,product,entity,purpose,classification,currency,amount,status,payer_email,created_at,paid_at$/);
  assert.match(lines[1], /DSS-NGN-1,BACHS,DSS,Zeerocodes Automation Limited,"DSS tuition, scholarship",TAGGED,NGN,50000\.00,PAID,ada@example\.com/);
});

test('loadPaymentRows merges rails and filters; unreadable source throws (no partial)', async () => {
  const db = {
    bachsInvoice: { findMany: async () => [{ invoiceNumber: 'CC-INV-1', type: 'SOFTWARE_SUBSCRIPTION', currency: 'NGN', amount: 15000, status: 'PAID', metadata: '{}', createdAt: new Date() }] },
    webhookEvent: { findMany: async () => [{
      eventType: 'charge.success', processedAt: new Date(),
      payload: JSON.stringify({ event: 'charge.success', data: { reference: 'DSS-ORD-1', amount: 5000000, currency: 'NGN', metadata: { product: 'DSS', entity: PAYMENT_ENTITY, purpose: 'DSS tuition' } }, paymentTag: { product: 'DSS', entity: PAYMENT_ENTITY, purpose: 'DSS tuition', classification: 'TAGGED' } }),
    }] },
  };
  const rows = await loadPaymentRows(db);
  assert.equal(rows.length, 2);
  assert.equal(filterPaymentRows(rows, { product: 'DSS' }).length, 1);
  assert.equal(filterPaymentRows(rows, { provider: 'BACHS' })[0].product, 'CLOSECRAFT_SAAS');
  const broken = { bachsInvoice: { findMany: async () => { throw new Error('down'); } }, webhookEvent: db.webhookEvent };
  await assert.rejects(() => loadPaymentRows(broken));
});

test('every initiation site tags product/entity/purpose with DSS-/CC- references', () => {
  const dssCheckout = read('src/app/api/dss/checkout/route.ts');
  assert.match(dssCheckout, /paymentTagMetadata\('DSS', 'DSS tuition \(naira, Paystack fallback\)'\)/);
  const payBalance = read('src/app/api/dss/tuition/pay-balance/route.ts');
  assert.match(payBalance, /paymentTagMetadata\('DSS', 'DSS tuition instalment balance'\)/);
  const billing = read('src/app/api/billing/checkout/route.ts');
  assert.ok((billing.match(/paymentTagMetadata\('CLOSECRAFT_SAAS'/g) || []).length >= 4, 'SaaS invoice creates tagged');
  assert.match(billing, /classifyBachsInvoice\(invoice\)/);
  const bachs = read('src/lib/payments/bachs.ts');
  assert.match(bachs, /`CC-INV-\$\{Date\.now\(\)\}/, 'generic Bachs invoices get CC- prefix');
  assert.match(bachs, /paymentTagMetadata\(paymentTag\.product, paymentTag\.purpose\)/, 'checkout payload tagged centrally');
  assert.match(read('src/app/(saas)/billing/page.tsx'), /paymentTagMetadata\('CLOSECRAFT_SAAS', 'CloseCraft SaaS subscription'\)/);
});

test('webhooks persist tags: Bachs invoice metadata + Paystack tagged event record', () => {
  const bachs = read('src/lib/payments/bachs.ts');
  assert.match(bachs, /metadata: taggedInvoiceMetadata\(invoice, metadata\)/);
  const paystack = read('src/app/api/webhooks/paystack/route.ts');
  assert.match(paystack, /recordTaggedPaystackEvent/);
  assert.match(paystack, /eventId: `paystack:\$\{reference\}:\$\{event\.event\}`/);
  assert.match(paystack, /payload: JSON\.stringify\(\{ \.\.\.event, paymentTag \}\)/);
});

test('admin Money split page + CSV export guarded; DSS overview money stays DSS-only', () => {
  const page = read('src/app/dss/admin/money/page.tsx');
  assert.match(page, /summarizePaymentSplit/);
  assert.match(page, /Download payments CSV/);
  assert.match(page, /Unclassified/);
  const exp = read('src/app/api/dss/admin/money/export/route.ts');
  assert.match(exp, /requireDssAdmin/);
  assert.match(exp, /refusing partial CSV|No partial export/);
  const overview = read('src/lib/dss/admin-overview.ts');
  assert.match(overview, /where: \{ type: 'DSS_TUITION', status: 'PAID' \}/, 'Bachs card DSS tuition only');
  assert.match(overview, /db\.dssTuitionPlan\.findMany/, 'collected from DSS tuition plans only');
  assert.match(read('src/app/dss/admin/DSSAdminNav.tsx'), /\/dss\/admin\/money/);
});
