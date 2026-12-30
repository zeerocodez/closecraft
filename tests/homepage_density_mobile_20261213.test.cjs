const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
const landing = read('src/app/(marketing)/LandingClientWrapper.tsx');
const dss = read('src/components/landing/DssHomepageSection.tsx');
const faqSection = read('src/components/landing/HomepageFaqSection.tsx');
const faqs = read('src/lib/data/homepage-faqs.ts');
const homepage = landing + dss + faqSection + faqs;

test('homepage density pass 13 Dec 2026: one-screen hero', () => {
  // Audience, Sprint price, guarantee and its conditions all in the
  // hero section itself (before the pain section) — DFY rework.
  const hero = landing.slice(landing.indexOf('id="hero"'), landing.indexOf('{/* PAIN */}'));
  assert.ok(!hero.includes('Done-for-you client acquisition'), 'hero eyebrow removed 30 Dec at Emmanuel direction');
  assert.ok(!hero.includes('One defined pathway, tailored to your business'), 'hero eyebrow removed 30 Dec at Emmanuel direction');
  assert.ok(!hero.includes('Clinics &amp; education first'), 'hero meta label removed 30 Dec');
  assert.ok(!hero.includes('01 / Booked calls'), 'hero meta label removed 30 Dec');
  assert.match(hero, /30-Day Qualified Pipeline Sprint: ₦150,000/);
  assert.match(hero, /20 qualified booked calls in 30 days from ads-live/);
  assert.match(hero, /ticket ₦100,000\+/);
  assert.ok(hero.includes('₦150,000 / $500 ad spend paid directly to Meta'));
  assert.match(hero, /You own every asset/);
  assert.match(hero, /openAudit\('TEARDOWN'\)/); // form first: record created, WhatsApp after submit
  assert.match(hero, /min-h-\[52px\][^"]*Get My Free Lead Leak Teardown|Get My Free Lead Leak Teardown/);
});

test('homepage density pass: Tier-3 honest autonomy copy everywhere', () => {
  const line = 'AI drafts, a named human sends';
  assert.ok(homepage.replace(/\s+/g, ' ').split(line).length - 1 >= 2, 'honest line in how-it-works and FAQ');
  assert.match(homepage, /Only one pre-approved message: an instant acknowledgement/);
  assert.match(landing, /we do not supply appointment setters or closers, and we do not promise revenue, and no AI talks to your customers beyond the pre-approved instant acknowledgement\./);
  assert.match(homepage, /acknowledged instantly, a named human replies within 15/);
  assert.match(landing, /the 30-day clock starts at ads-live/);
  // No autonomous-sending claims survive on the homepage.
  for (const banned of [
    'replies within minutes',
    'First reply in minutes',
    'answers every property enquiry in minutes',
    'answers admissions',
    'at any hour',
    'Day 6',
    'anything you mark as sensitive waits',
  ]) {
    assert.ok(!homepage.includes(banned), `banned autonomy claim remains: ${banned}`);
  }
});

test('homepage density pass: sticky mobile CTA, no newsletter, single FAQ', () => {
  // Sticky CTA moved to LandingRetention (contextual, all sizes) 30 Dec.
  const retention = read('src/components/landing/LandingRetention.tsx');
  assert.match(retention, /fixed inset-x-0 bottom-0 z-40/);
  assert.match(retention, /env\(safe-area-inset-bottom\)/);
  assert.match(retention, /min-h-\[52px\][\s\S]{0,400}Get My Free Teardown/);
  assert.ok(landing.includes('<LandingRetention'));
  assert.ok(!landing.includes('BrevoNewsletterSection'), 'newsletter interrupt removed from homepage');
  assert.strictEqual((landing.match(/<HomepageFaqSection \/>/g) || []).length, 1, 'exactly one FAQ section');
  assert.match(faqSection, /useState<number \| null>\(null\)/, 'FAQ accordion collapsed by default');
  assert.match(faqSection, /min-h-\[56px\]/, 'FAQ tap targets >= 48px');
});

test('homepage density pass: DSS compressed to a bridge card', () => {
  assert.match(dss, /12 of 16/);
  // RE-PINNED 15 Dec 2026: placement future/conditional only.
  assert.match(dss, /Stage 5 live practice; employer placement is future and conditional only/);
  assert.match(dss, /First-cohort scholarship \(locked rate\):/);
  assert.match(dss, /full tuition ₦150,000 · you pay ₦50,000 · you save ₦100,000/);
  assert.match(dss, /full tuition ₦250,000 · you pay ₦75,000 · you save ₦175,000/);
  assert.match(dss, /href="\/dss"/);
  assert.match(dss, /min-h-\[52px\]/);
  // Programme detail and earnings figures live on /dss, not the homepage.
  for (const gone of ['$800', '10–15%', '4-Week Career Sprint', '8-Week Flagship', 'hero-sales-woman', 'practice-notebook']) {
    assert.ok(!dss.includes(gone), `DSS bridge card still carries: ${gone}`);
  }
});
