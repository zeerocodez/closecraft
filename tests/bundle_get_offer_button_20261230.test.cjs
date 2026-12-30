const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const read = (p) => fs.readFileSync(p, 'utf8');

test('bundle pricing buttons say Get Offer (Emmanuel, 30 Dec 2026)', () => {
  const component = read('src/components/landing/BundlePricingSection.tsx');
  // Both CTA variants: modal button (homepage) and WhatsApp link (/pricing).
  const getOfferButtons = component.match(/<span>Get Offer<\/span>/g) || [];
  assert.strictEqual(getOfferButtons.length, 2);
  assert.ok(!component.includes('Start With the Free Teardown'));
  // WhatsApp prefill matches the button instead of asking for the teardown.
  assert.match(component, /I want to get the \$\{plan\.name\} bundle offer/);
});
