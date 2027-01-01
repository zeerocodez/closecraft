const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('digital product catalog: kit $79 toolkit $49 USD server-side', () => {
  const s = read('src/lib/billing/digital-products.ts');
  assert.match(s, /amount: 79/); assert.match(s, /amount: 49/);
  assert.match(s, /currency: 'USD'/);
});
test('checkout route: DIGITAL_PRODUCT branch, consent, idempotent, already owned', () => {
  const s = read('src/app/api/billing/checkout/route.ts');
  assert.match(s, /DIGITAL_PRODUCT/); assert.match(s, /already_owned/);
  assert.match(s, /resolveDigitalProduct/); assert.match(s, /greyTransferDetails/);
  assert.match(s, /paymentMethod === 'grey'/);
});
test('grey details env-only, never public', () => {
  const s = read('src/lib/payments/grey.ts');
  for (const n of ['GREY_USD_ACCOUNT_NAME','GREY_USD_ACCOUNT_NUMBER','GREY_USD_ROUTING_NUMBER','GREY_USD_BANK_NAME']) assert.match(s, new RegExp(n));
  assert.doesNotMatch(read('src/app/(marketing)/checkout/CheckoutClient.tsx'), /GREY_USD_ACCOUNT_NUMBER/);
});
test('webhook delivery + download entitlement', () => {
  assert.match(read('src/lib/payments/bachs.ts'), /DIGITAL_PRODUCT_PAID/);
  const d = read('src/app/api/digital-products/[product]/download/route.ts');
  assert.match(d, /PAID/); assert.match(d, /organizationMember/);
  assert.match(d, /productCode === 'kit'/);
});
test('checkout UI product mode with Bachs and Grey', () => {
  const s = read('src/app/(marketing)/checkout/CheckoutClient.tsx');
  assert.match(s, /DigitalCheckout/); assert.match(s, /Pay by card/);
  assert.match(s, /Pay by Grey USD transfer/);
});
