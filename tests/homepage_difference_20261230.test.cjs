const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const landing = read('src/app/(marketing)/LandingClientWrapper.tsx');
const faqs = read('src/lib/data/homepage-faqs.ts');

test('difference from a regular ads agency is explicit in hero and comparison', () => {
  for (const s of [
    'Not a regular ads agency: we answer, qualify and book',
    'A regular ads agency stops at the click. We stop at the booked call.',
    'Regular ads agency',
    'What you are buying',
    'Qualified booked calls',
    'Built in Nigeria, working with WhatsApp-first businesses in Nigeria and internationally',
  ]) assert.ok(landing.includes(s), s);
});

test('benefits of working with CloseCraft are outcome-led', () => {
  for (const s of [
    'What working with us gets you',
    'Built to convert more of the enquiries you already paid for',
    'No enquiry is left unowned',
    'Only prospects who meet your signed criteria are booked',
    'You own everything, always',
    'One accountable team, end to end',
    'Proof daily, guarantee in writing',
  ]) assert.ok(landing.includes(s), s);
});

test('FAQ answers the agency-difference question honestly', () => {
  assert.ok(faqs.includes('How is CloseCraft different from a regular ads agency?'));
  assert.ok(faqs.includes('stops at the click'));
  assert.ok(!landing.includes('guaranteed revenue'));
});
