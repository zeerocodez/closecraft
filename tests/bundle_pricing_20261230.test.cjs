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

test('bundle cards render on homepage and pricing page, USD default, both currencies visible', () => {
  const component = read('src/components/landing/BundlePricingSection.tsx');
  assert.match(component, /Bundle pricing — software \+ done-for-you service/);
  // Uniform design (30 Dec, later): same market selector + monthly/annual
  // toggle as the software plans, via the shared PricingControls.
  assert.match(component, /PricingControls/);
  const controls = read('src/components/landing/PricingControls.tsx');
  assert.match(controls, /Nigeria \(NGN\)/);
  assert.match(controls, /United States \(USD\)/);
  assert.match(controls, /United Kingdom \(GBP\)/);
  assert.match(controls, /Canada \(CAD\)/);
  assert.match(controls, /Monthly Billing/);
  assert.match(controls, /Annual Billing/);
  assert.match(component, /Flagship/);
  assert.doesNotMatch(component, /Most popular/);
  assert.match(component, /useState<MarketCode>\('US'\)/);
  assert.match(component, /paid by you directly to Meta/);
  assert.match(component, /USD_PAYMENT_NOTE/);
  const home = read('src/app/(marketing)/LandingClientWrapper.tsx');
  assert.match(home, /<BundlePricingSection/);
  assert.match(home, /₦150,000 \/ \$599/);
  const pricing = read('src/app/(marketing)/pricing/page.tsx');
  // Emmanuel, 30 Dec (later): done-for-you bundle pricing also belongs on
  // /pricing, clearly labelled and differentiated from software-only plans.
  assert.match(pricing, /<BundlePricingSection \/>/);
  assert.match(pricing, /HomepagePricingSection/);
  assert.match(pricing, /Plan type 1 · Done-for-you/);
  assert.match(pricing, /Plan type 2 · Software only/);
  assert.match(pricing, /Done-for-you vs software-only/);
  assert.match(pricing, /Starter ₦25,000\/mo/);
});
