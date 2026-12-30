const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const read = (p) => fs.readFileSync(p, 'utf8');

// Emmanuel, 30 Dec 2026: "also add the done for you pricing, in the pricing
// page. clearly label and differentiate both plans"
test('/pricing carries both plan types, clearly labelled and differentiated', () => {
  const pricing = read('src/app/(marketing)/pricing/page.tsx');
  // Both sections render on the pricing page.
  assert.match(pricing, /<BundlePricingSection \/>/);
  assert.match(pricing, /<HomepagePricingSection \/>/);
  // Labelled plan types with anchors.
  assert.match(pricing, /Plan type 1 · Done-for-you bundles/);
  assert.match(pricing, /Plan type 2 · Software only/);
  assert.match(pricing, /id="done-for-you-pricing"/);
  assert.match(pricing, /id="software-pricing"/);
  // Differentiation stated plainly.
  assert.match(pricing, /We run it for you/);
  assert.match(pricing, /You run it — Revenue Engine workspace only/);
  assert.match(pricing, /run your own ads/);
  assert.match(pricing, /Done-for-you vs software-only — the difference in one table/);
  assert.match(pricing, /Who runs your ads\?/);
  assert.match(pricing, /Who closes the sale\?/);
  // Current prices for both plan types in the intro/metadata.
  assert.match(pricing, /Launch ₦90,000 \/ \$349/);
  assert.match(pricing, /Growth ₦150,000 \/ \$599/);
  assert.match(pricing, /Scale ₦200,000 \/ \$799/);
  assert.match(pricing, /Starter ₦25,000\/mo/);
  assert.match(pricing, /Growth ₦50,000\/mo/);
  assert.match(pricing, /Scale ₦100,000\/mo/);
  // Done-for-you section comes before software-only.
  assert.ok(pricing.indexOf('id="done-for-you-pricing"') < pricing.indexOf('id="software-pricing"'));
});
