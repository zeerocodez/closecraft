const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const read = (p) => fs.readFileSync(p, 'utf8');

test('three bundle tiers bundle software + service at approved global prices', () => {
  const lib = read('src/lib/pricing-global.ts');
  assert.match(lib, /BUNDLE_PLANS/);
  // Launch = Ads Test price, Growth = Sprint price, Scale = Continuation price.
  assert.match(lib, /code: 'LAUNCH'[\s\S]*?price: GLOBAL_PRICING\.adsTest/);
  assert.match(lib, /code: 'GROWTH'[\s\S]*?price: GLOBAL_PRICING\.sprint/);
  assert.match(lib, /code: 'SCALE'[\s\S]*?price: GLOBAL_PRICING\.continuationMonthly/);
  assert.match(lib, /adsTest: \{ NGN: 60000, USD: 249 \}/);
  assert.match(lib, /sprint: \{ NGN: 120000, USD: 499 \}/);
  assert.match(lib, /continuationMonthly: \{ NGN: 150000, USD: 599 \}/);
  // Each bundle names the included workspace tier.
  assert.match(lib, /Starter workspace included/);
  assert.match(lib, /Growth workspace included/);
  assert.match(lib, /Scale workspace included/);
  // Honest limits: no guarantee on Launch, Scale only after proof.
  assert.match(lib, /No booked-call guarantee/);
  assert.match(lib, /Starts after Sprint proof/);
});

test('bundle cards render on homepage and pricing with currency toggle', () => {
  const component = read('src/components/landing/BundlePricingSection.tsx');
  assert.match(component, /Bundle pricing — software \+ done-for-you service/);
  assert.match(component, /Nigeria ₦/);
  assert.match(component, /International \$/);
  assert.match(component, /Most popular/);
  assert.match(component, /paid by you directly to Meta/);
  assert.match(component, /USD_PAYMENT_NOTE/);
  const home = read('src/app/(marketing)/LandingClientWrapper.tsx');
  assert.match(home, /<BundlePricingSection/);
  assert.match(home, /₦120,000 \/ \$499/);
  const pricing = read('src/app/(marketing)/pricing/page.tsx');
  assert.match(pricing, /<BundlePricingSection \/>/);
  assert.match(pricing, /Launch ₦60,000 \/ \$249, Growth Sprint ₦120,000 \/ \$499, Scale ₦150,000 \/ \$599/);
});
