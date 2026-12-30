const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const read = (p) => fs.readFileSync(p, 'utf8');

// Emmanuel, 30 Dec 2026: every client must clearly understand they need a
// closer on their side. Owner closes if there is no closer; CloseCraft does
// not supply setters/closers — DSS trains the in-house team, placement is
// future/conditional, and no Sprint guarantee without closer capacity.
test('homepage states the closer requirement plainly', () => {
  const home = read('src/app/(marketing)/LandingClientWrapper.tsx');
  assert.match(home, /Who closes\? You do — this is a requirement, not a detail\./);
  assert.match(home, /Every client must have a closer: the owner, or a named member of your team/);
  assert.match(home, /we do not supply appointment setters or closers/);
  assert.match(home, /No closer capacity, no Sprint guarantee/);
  assert.match(home, /cap and queue bookings to your closer/);
  assert.match(home, /have nobody who can take and close booked calls/);
});

test('bundle pricing states every bundle needs a client-side closer', () => {
  const bundle = read('src/components/landing/BundlePricingSection.tsx');
  assert.match(bundle, /Every bundle needs a closer on your side\./);
  assert.match(bundle, /we do not supply\s+appointment setters or closers in any bundle/);
  assert.match(bundle, /DSS trains your\s+in-house team first/);
  assert.match(bundle, /guarantee does not start until closer capacity is\s+in place/);
  assert.match(bundle, /Graduate placement is future and conditional/);
  // Bundles render on the homepage and /pricing (labelled done-for-you);
  // the closer note travels with the bundle section and the pricing table.
  const pricing = read('src/app/(marketing)/pricing/page.tsx');
  assert.match(pricing, /every bundle needs a closer on your side/);
  assert.match(pricing, /<BundlePricingSection \/>/);
});

test('FAQ answers no-setter/no-closer and massive-leads honestly', () => {
  const faqs = read('src/lib/data/homepage-faqs.ts');
  assert.match(faqs, /I have no appointment setter or closer\. Can I still buy\?/);
  assert.match(faqs, /CloseCraft does not supply appointment setters or closers/);
  assert.match(faqs, /train your in-house team first/);
  assert.match(faqs, /What if the ads bring massive leads — who closes them\?/);
  assert.match(faqs, /Your closer does: the owner or your named team member/);
  assert.match(faqs, /closing stays with you/);
});
