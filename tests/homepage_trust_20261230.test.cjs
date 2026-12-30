const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const landing = read('src/app/(marketing)/LandingClientWrapper.tsx');
const page = read('src/app/(marketing)/page.tsx');
const faqs = read('src/lib/data/homepage-faqs.ts');
const faqSection = read('src/components/landing/HomepageFaqSection.tsx');
const schema = read('src/lib/seo/schema.ts');

test('corporate brand: company trust card, no personal founder card or photo', () => {
  for (const s of ['The company behind CloseCraft', 'CloseCraft HQ', 'A Zeerocodes Automation Limited company',
    'Zeerocodes Automation Limited (RC 8181339)', 'Uyo, Akwa Ibom, Nigeria',
    'Fit is checked before money changes hands', 'WhatsApp CloseCraft HQ: +234 902 636 5853'])
    assert.ok(landing.includes(s), s);
  for (const gone of ['Emmanuel Effiong', 'Founder and operator', 'Who you will deal with',
    'you will speak with me before you pay', 'WhatsApp me directly', 'emmanuel-effiong-founder', 'founder-led', 'Founder-led'])
    assert.ok(!landing.includes(gone), `homepage must not carry personal branding: ${gone}`);
  assert.ok(!page.includes('"@type": "Person"'), 'no Person schema on homepage');
  assert.ok(!page.includes('Emmanuel Effiong'), 'no personal name in homepage metadata/schema');
  assert.ok(!faqs.includes('Emmanuel Effiong'), 'FAQ is corporate, not personal');
  assert.ok(faqs.includes('CloseCraft HQ, operated by Zeerocodes Automation Limited (RC 8181339'));
  assert.ok(!fs.existsSync(path.join(root, 'public/images/emmanuel-effiong-founder.webp')), 'founder photo removed from public assets');
});

test('coverage defined: agreed hours, clock, escalation, outside coverage', () => {
  for (const s of ['Coverage, defined', 'agreed with you before launch', 'named responder with a backup',
    'escalates to backup at 5 minutes and to a manager at 15', 'Outside coverage', 'next coverage window'])
    assert.ok(landing.includes(s), s);
  assert.ok(faqs.includes('What does under a minute in coverage mean?'));
});

test('sample teardown labelled illustrative, deliverable specified', () => {
  for (const s of ['Sample format — not a client result', '3 biggest leaks with screenshots as evidence',
    '15-minute call or by voice notes', 'No obligation afterwards'])
    assert.ok(landing.includes(s), s);
  assert.ok(faqs.includes('no call needed to start'));
});

test('tailored pathway wording, no same-pathway internal language on homepage', () => {
  assert.ok(landing.includes('One proven pathway, tailored to your business'));
  assert.ok(!landing.includes('Same pathway for every client'));
  assert.ok(!faqs.includes('same pathway for every client'));
});

test('sticky mobile CTA and single FAQ heading', () => {
  assert.match(landing, /fixed inset-x-0 bottom-0 z-40 lg:hidden/);
  assert.ok(landing.includes('Get My Free Teardown'));
  assert.strictEqual((faqSection.match(/Frequently/g) || []).length, 1, 'one FAQ heading, no duplicate');
});

test('metadata distinguishes Sprint price from software price', () => {
  assert.ok(page.includes('CloseCraft 30-Day Qualified Pipeline Sprint'));
  assert.ok(page.includes('price: "120000.00"'));
  assert.ok(page.includes('CloseCraft Software (self-serve)'));
  assert.ok(page.includes('Sprint ₦120,000'));
  assert.ok(schema.includes("addressLocality: 'Uyo'"));
  assert.ok(!schema.includes("addressLocality: 'Lagos'"));
});
