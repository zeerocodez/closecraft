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
  assert.match(lib, /adsTest: \{ NGN: 90000, USD: 349 \}/);
  assert.match(lib, /sprint: \{ NGN: 150000, USD: 599 \}/);
  assert.match(lib, /continuationMonthly: \{ NGN: 200000, USD: 799 \}/);
  // Each bundle names the included workspace tier.
  assert.match(lib, /Starter workspace included/);
  assert.match(lib, /Growth workspace included/);
  assert.match(lib, /Scale workspace included/);
  // Honest limits: no guarantee on Launch, Scale only after proof.
  assert.match(lib, /No booked-call guarantee/);
  assert.match(lib, /Starts after Sprint proof/);
});

test('bundle cards render on homepage only, USD default, both currencies visible', () => {
  const component = read('src/components/landing/BundlePricingSection.tsx');
  assert.match(component, /Bundle pricing — software \+ done-for-you service/);
  assert.match(component, /Nigeria ₦/);
  assert.match(component, /International \$/);
  assert.match(component, /Flagship/);
  assert.doesNotMatch(component, /Most popular/);
  assert.match(component, /useState<PricingCurrency>\('USD'\)/);
  assert.match(component, /paid by you directly to Meta/);
  assert.match(component, /USD_PAYMENT_NOTE/);
  const home = read('src/app/(marketing)/LandingClientWrapper.tsx');
  assert.match(home, /<BundlePricingSection/);
  assert.match(home, /₦150,000 \/ \$599/);
  const pricing = read('src/app/(marketing)/pricing/page.tsx');
  // Pricing page carries ONE pricing plan (software); bundles were removed
  // from /pricing at Emmanuel's direction (30 Dec) and live on the homepage.
  assert.doesNotMatch(pricing, /BundlePricingSection/);
  assert.match(pricing, /HomepagePricingSection/);
  assert.match(pricing, /Starter ₦25,000 \/ \$29 monthly/);
});
