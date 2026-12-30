const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('productized packages: fixed scope, dual currency, setters/closers provision', () => {
  const pkg = read('src/components/landing/ProductPackages.tsx');
  for (const name of [
    'Free Lead Leak Teardown',
    'Lead Leak Audit',
    '30-Day Qualified Pipeline Sprint',
    'Continuation',
    'Ads-Only',
    '14-Day Ads Test',
    'Setter Training & System',
    'Closing Coaching',
    'DSS Graduate Placement',
  ]) assert.ok(pkg.includes(name), `missing package ${name}`);
  // current governing prices, Nigeria + international
  for (const price of ['₦50,000', '$149', '₦120,000', '$499', '₦150,000/mo', '$599/mo', '$249'])
    assert.ok(pkg.includes(price), `missing price ${price}`);
  assert.ok(pkg.includes('20 qualified booked calls'));
  assert.ok(pkg.includes('Grey Business'));
  // honest setters/closers framing, never supplied today
  assert.ok(pkg.includes('do not currently supply appointment setters'));
  assert.ok(pkg.includes('do not currently supply closers'));
  assert.ok(pkg.includes('future and conditional'));
  assert.ok(!pkg.includes('₦250,000'), 'stale pilot price must not return');
});

test('packages wired into pricing and setter/closer pages', () => {
  assert.ok(read('src/components/landing/ServicesPricingSection.tsx').includes('<ProductPackages'));
  assert.ok(read('src/app/(marketing)/services/appointment-setting/AppointmentSettingClient.tsx').includes('setter-training'));
  const closing = read('src/app/(marketing)/services/sales-closing/SalesClosingClient.tsx');
  assert.ok(closing.includes('closer-coaching'));
  assert.ok(!closing.includes('₦250,000'), 'stale pilot price on closing page');
  assert.ok(!read('src/app/(marketing)/pricing/services/page.tsx').includes('₦250,000'));
});
