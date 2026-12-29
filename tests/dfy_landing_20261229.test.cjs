const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const wrapper = fs.readFileSync(path.join(root, 'src/app/(marketing)/LandingClientWrapper.tsx'), 'utf8');
const page = fs.readFileSync(path.join(root, 'src/app/(marketing)/page.tsx'), 'utf8');
const faqs = fs.readFileSync(path.join(root, 'src/lib/data/homepage-faqs.ts'), 'utf8');

test('hero passes 10-second test: what, who, benefit, price, guarantee, CTA', () => {
  for (const s of [
    'Your enquiries should become booked calls. We build the system that gets them there.',
    'Clinics &amp; education first',
    '5 qualified booked calls in 14 days from ads-live',
    '₦195,000 founding',
    'Get My Free Lead Leak Teardown',
    'wa.me/2349026365853',
  ]) assert.ok(wrapper.includes(s), s);
});

test('guarantee conditions and truth guardrails present', () => {
  for (const s of ['₦250,000 ad spend paid directly to Meta', 'ticket ₦100,000+', 'You own every asset', 'do not supply closers, promise revenue, or run autonomous AI'])
    assert.ok(wrapper.includes(s), s);
  assert.ok(!/guarantee.*revenue|guaranteed sales/i.test(wrapper.replace('do not supply closers, promise revenue', '')));
});

test('metadata and FAQs match DFY offer', () => {
  assert.ok(page.includes('Done-For-You Qualified Booked Calls'));
  assert.ok(faqs.includes('5 qualified booked calls'));
  assert.ok(faqs.includes('₦195,000'));
});

test('teardown CTAs instrumented for iteration', () => {
  for (const loc of ['hero', 'pricing', 'final', 'sticky']) {
    assert.ok(wrapper.includes(`teardownHref('${loc}')`), loc);
    assert.ok(wrapper.includes(`trackTeardown('${loc}')`), loc);
  }
  assert.ok(wrapper.includes('generate_lead'));
  assert.ok(wrapper.includes('TeardownClick'));
});
