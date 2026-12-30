const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const read = (p) => fs.readFileSync(p, 'utf8');

test('software pricing buttons say Get Started (Emmanuel, 30 Dec 2026)', () => {
  const component = read('src/components/landing/HomepagePricingSection.tsx');
  // All four software plans (Starter / Growth / Scale / Enterprise),
  // matching the bundle cards' single uniform CTA style.
  const getStarted = component.match(/ctaLabel: 'Get Started'/g) || [];
  assert.strictEqual(getStarted.length, 4);
  assert.ok(!component.includes("ctaLabel: 'START FREE'"));
  assert.ok(!component.includes("ctaLabel: 'TALK TO SALES'"));
  // Destinations unchanged: plan signup links, Enterprise modal/signup.
  assert.match(component, /ctaHref: '\/signup\?plan=STARTER'/);
  assert.match(component, /ctaHref: '\/signup\?plan=GROWTH'/);
  assert.match(component, /ctaHref: '\/signup\?plan=SCALE'/);
  assert.match(component, /onOpenEnterpriseModal/);
});
