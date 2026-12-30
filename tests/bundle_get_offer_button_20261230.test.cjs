const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const read = (p) => fs.readFileSync(p, 'utf8');

test('bundle pricing buttons say Get Offer and go to checkout, not WhatsApp (Emmanuel, 30 Dec 2026)', () => {
  const component = read('src/components/landing/BundlePricingSection.tsx');
  assert.match(component, /<span>Get Offer<\/span>/);
  assert.match(component, /href=\{`\/checkout\?bundle=\$\{plan\.code\}&market=\$\{market\}&interval=\$\{interval\}`\}/);
  assert.ok(!component.includes('wa.me'), 'Get Offer must not redirect to WhatsApp');
  assert.ok(!component.includes('Start With the Free Teardown'));
  const landing = read('src/app/(marketing)/LandingClientWrapper.tsx');
  assert.ok(!landing.includes('onSelectBundle'), 'homepage bundles use the same checkout route');
});
