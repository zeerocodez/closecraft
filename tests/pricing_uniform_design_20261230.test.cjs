const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const read = (p) => fs.readFileSync(p, 'utf8');

test('DFY and software pricing share one uniform design', () => {
  const bundles = read('src/components/landing/BundlePricingSection.tsx');
  const software = read('src/components/landing/HomepagePricingSection.tsx');
  const controls = read('src/components/landing/PricingControls.tsx');
  // Both plan types render the exact same controls component.
  assert.match(bundles, /<PricingControls/);
  assert.match(software, /<PricingControls/);
  // Market selector: all four markets, same labels as software had.
  for (const label of ['Nigeria (NGN)', 'United States (USD)', 'United Kingdom (GBP)', 'Canada (CAD)']) {
    assert.ok(controls.includes(label), label);
  }
  assert.match(controls, /Monthly Billing/);
  assert.match(controls, /Annual Billing/);
  assert.match(controls, /~2 Months Free/);
  // Same card design tokens in both sections.
  for (const token of ['rounded-3xl', 'bg-mkt-card', 'border-mkt-card-line', 'font-mono font-black', 'bg-accent-lime']) {
    assert.ok(bundles.includes(token), `bundles ${token}`);
    assert.ok(software.includes(token), `software ${token}`);
  }
  // No leftover bundle-only currency toggle.
  assert.doesNotMatch(bundles, /Nigeria ₦/);
  assert.doesNotMatch(bundles, /International \$/);
});

test('bundle prices exist in all four markets, annual honest', () => {
  const lib = read('src/lib/pricing-global.ts');
  assert.match(lib, /BUNDLE_MARKET_PRICES/);
  assert.match(lib, /LAUNCH: \{[\s\S]*?price: \{ NG: 90000, US: 349, GB: 279, CA: 469 \}/);
  assert.match(lib, /GROWTH: \{[\s\S]*?price: \{ NG: 150000, US: 599, GB: 479, CA: 799 \}/);
  assert.match(lib, /SCALE: \{[\s\S]*?price: \{ NG: 200000, US: 799, GB: 639, CA: 1069 \}/);
  const bundles = read('src/components/landing/BundlePricingSection.tsx');
  // Scale annual = 10 months; fixed-term bundles never invent annual.
  assert.match(bundles, /annual \? 10 : 1/);
  assert.match(bundles, /Fixed-term bundle — one-time price, no annual version/);
  assert.match(bundles, /Save \{fmt\(prices\.price\[market\] \* 2\)\} \/ year \(2 months free\)/);
});
