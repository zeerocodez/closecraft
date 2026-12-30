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
const about = read('src/app/(marketing)/about/AboutClient.tsx');
const aboutPage = read('src/app/(marketing)/about/page.tsx');
const header = read('src/components/marketing/MarketingHeader.tsx');

// RE-PINNED (30 Dec 2026, Emmanuel: "Remove me. It's a corporate brand" +
// "You can create an about us page and add it there"): the founder proof
// moved from the homepage to /about; the homepage carries corporate proof.
test('corporate brand homepage, founder proof on About Us', () => {
  for (const s of ['The company behind CloseCraft', 'CloseCraft HQ', 'A Zeerocodes Automation Limited company',
    'Zeerocodes Automation Limited (RC 8181339)', 'Uyo, Akwa Ibom, Nigeria',
    'Fit is checked before money changes hands', 'About Us — meet the founder',
    'WhatsApp CloseCraft HQ: +234 902 636 5853'])
    assert.ok(landing.includes(s), s);
  for (const gone of ['Emmanuel Effiong', 'Founder and operator', 'Who you will deal with',
    'you will speak with me before you pay', 'WhatsApp me directly', 'emmanuel-effiong-founder', 'founder-led', 'Founder-led'])
    assert.ok(!landing.includes(gone), `homepage must not carry personal branding: ${gone}`);
  assert.ok(!page.includes('"@type": "Person"'), 'no Person schema on homepage');
  assert.ok(!page.includes('Emmanuel Effiong'), 'no personal name in homepage metadata/schema');
  assert.ok(!faqs.includes('Emmanuel Effiong'), 'FAQ is corporate, not personal');
  assert.ok(faqs.includes('CloseCraft HQ, operated by Zeerocodes Automation Limited (RC 8181339'));
  assert.ok(faqs.includes('Meet the founder on our About Us page'));
  // Founder profile lives on About Us, with photo, RC and direct WhatsApp.
  for (const s of ['Meet the founder', 'Emmanuel Effiong', 'Founder and operator, CloseCraft HQ',
    'Zeerocodes Automation Limited (RC 8181339)', 'you will speak with me before you pay',
    '/images/emmanuel-effiong-founder.webp', 'WhatsApp me directly: +234 902 636 5853'])
    assert.ok(about.includes(s), s);
  assert.ok(aboutPage.includes("'@type': 'Person'"), 'Person schema on About');
  assert.ok(!aboutPage.includes('Lagos'), 'About metadata locality is Uyo, not Lagos');
  assert.ok(fs.existsSync(path.join(root, 'public/images/emmanuel-effiong-founder.webp')), 'founder photo on disk for About');
  // About Us is discoverable from the header, desktop and mobile.
  assert.ok((header.match(/href="\/about"/g) || []).length >= 2, 'About Us in header nav');
});

test('coverage defined: agreed hours, clock, escalation, outside coverage', () => {
  for (const s of ['Coverage, defined', 'agreed with you in writing before launch', 'Instant acknowledgement. Human reply within 15 minutes.',
    'escalating to backup at 10 minutes and a manager at 15', 'Outside coverage', 'next coverage window'])
    assert.ok(landing.includes(s), s);
  assert.ok(faqs.includes('How fast will my customers get a reply?'));
});

test('sample teardown labelled illustrative, deliverable specified', () => {
  for (const s of ['Sample format — not a client result', '3 biggest leaks with evidence from your public path (screenshots where the path allows)',
    '15-minute call or by voice notes', 'No obligation afterwards'])
    assert.ok(landing.includes(s), s);
  assert.ok(faqs.includes('no call needed to start'));
});

test('tailored pathway wording, no same-pathway internal language on homepage', () => {
  assert.ok(landing.includes('One defined pathway, tailored to your business'));
  assert.ok(!landing.includes('Same pathway for every client'));
  assert.ok(!faqs.includes('same pathway for every client'));
});

test('sticky mobile CTA and single FAQ heading', () => {
  // Sticky CTA now lives in LandingRetention (contextual, all sizes).
  const retention = read('src/components/landing/LandingRetention.tsx');
  assert.match(retention, /fixed inset-x-0 bottom-0 z-40/);
  assert.ok(retention.includes('Get My Free Teardown'));
  assert.ok(landing.includes('<LandingRetention'));
  assert.strictEqual((faqSection.match(/Frequently/g) || []).length, 1, 'one FAQ heading, no duplicate');
});

test('metadata distinguishes Sprint price from software price', () => {
  assert.ok(page.includes('CloseCraft 30-Day Qualified Pipeline Sprint'));
  assert.ok(page.includes('price: "150000.00"'));
  assert.ok(page.includes('CloseCraft Software (self-serve)'));
  assert.ok(page.includes('Sprint ₦150,000'));
  assert.ok(schema.includes("addressLocality: 'Uyo'"));
  assert.ok(!schema.includes("addressLocality: 'Lagos'"));
});
