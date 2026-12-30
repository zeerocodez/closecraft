const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

const landing = read('src/app/(marketing)/LandingClientWrapper.tsx');
const faqs = read('src/lib/data/homepage-faqs.ts');
const pricing = read('src/lib/pricing-global.ts');
const bundle = read('src/components/landing/BundlePricingSection.tsx');
const packages = read('src/components/landing/ProductPackages.tsx');
const saasPricing = read('src/components/landing/HomepagePricingSection.tsx');
const publicCopy = [landing, faqs, pricing, bundle, packages].join('\n');

test('no under-a-minute human promise or false social proof in public copy', () => {
  for (const banned of [
    'answered in under a minute',
    'Respond < 1 min',
    '< 1 min in coverage',
    'Most popular',
    'One proven pathway',
    'serving businesses worldwide',
    'cancel anytime',
  ]) assert.ok(!publicCopy.includes(banned), banned);
  assert.ok(faqs.includes('Instantly acknowledged, humanly answered within 15 minutes in coverage.'));
  assert.ok(landing.includes('Instant acknowledgement. Human reply within 15 minutes.'));
  assert.ok(bundle.includes('Flagship'));
});

test('fulfilment conditions sit beside the promise', () => {
  for (const s of [
    'subject to Meta approval and the documents only you can provide',
    'booked when it qualifies',
    'Caps: 1 offer, 1 location, 150 leads',
    'ad spend reconciled from Ads Manager',
    'template reminders outside it once Meta approves the template on your number',
    'No silent charge',
    'Founder-led coaching',
    'Priority escalation to the founder/manager',
    'Your own WhatsApp Business number required',
    'Your team answers WhatsApp in the inbox with our setup during the test',
    'screenshots where the path allows',
    'up to 6 creatives from your supplied raw media (new shoots excluded)',
  ]) assert.ok(publicCopy.includes(s), s);
});

test('AI Ops display matches enforced catalogue 200/1000/5000', () => {
  for (const s of ['200 AI Ops / mo', '1,000 AI Ops / mo', '5,000 AI Ops / mo', '200 AI ops / mo', '5,000 AI ops / mo'])
    assert.ok(saasPricing.includes(s), s);
  assert.ok(!saasPricing.includes('250 AI Ops'));
  assert.ok(!saasPricing.includes('3,500 AI ops'));
});
