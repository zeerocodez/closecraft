const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const wrapper = fs.readFileSync(path.join(root, 'src/app/(marketing)/LandingClientWrapper.tsx'), 'utf8');
const page = fs.readFileSync(path.join(root, 'src/app/(marketing)/page.tsx'), 'utf8');
const faqs = fs.readFileSync(path.join(root, 'src/lib/data/homepage-faqs.ts'), 'utf8');

test('hero passes 10-second test: what, who, benefit, price, guarantee, CTA', () => {
  for (const s of [
    'Your enquiries should become booked calls.', 'We build the system that gets them there.',
    'One defined pathway, tailored to your business',
    '20 qualified booked calls in 30 days from ads-live',
    '₦150,000',
    'Get My Free Lead Leak Teardown',
    'wa.me/2349026365853',
  ]) assert.ok(wrapper.includes(s), s);
});

test('guarantee conditions and truth guardrails present', () => {
  for (const s of ['₦150,000 / $500 ad spend paid directly to Meta', 'ticket ₦150,000+ / $750+', 'You own every asset', 'do not supply appointment setters or closers, and we do not promise revenue, and no AI talks to your customers beyond the pre-approved instant acknowledgement'])
    assert.ok(wrapper.includes(s), s);
  assert.ok(!/guarantee.*revenue|guaranteed sales/i.test(wrapper.replace('we do not supply appointment setters or closers, and we do not promise revenue', '')));
});

test('metadata and FAQs match DFY offer', () => {
  assert.ok(page.includes('Done-For-You Qualified Booked Calls'));
  assert.ok(faqs.includes('20 qualified booked calls'));
  assert.ok(faqs.includes('₦150,000'));
});

test('teardown CTAs instrumented for iteration', () => {
  for (const loc of ['hero', 'pricing', 'final']) {
    assert.ok(wrapper.includes(`openAudit('TEARDOWN')`), loc);
    assert.ok(wrapper.includes(`trackTeardown('${loc}')`), loc);
  }
  // Sticky/exit/returning CTAs live in LandingRetention and report their
  // location through onTeardown -> trackTeardown(location) in the wrapper.
  const retention = read('src/components/landing/LandingRetention.tsx');
  assert.ok(retention.includes("onTeardown('sticky')"), 'sticky');
  assert.ok(retention.includes("onTeardown('exit-intent')"), 'exit-intent');
  assert.ok(wrapper.includes('trackTeardown(location)'), 'location forwarded');
  assert.ok(wrapper.includes('generate_lead'));
  assert.ok(wrapper.includes('TeardownClick'));
});

test('premium editorial hero image and signature mechanism, no fake proof', () => {
  assert.ok(wrapper.includes('/images/closecraft-premium-hero.webp'));
  assert.ok(wrapper.includes('The Click-to-Call System'));
  assert.ok(wrapper.includes('Click to call path'));
  assert.ok(wrapper.includes('No case-study theatre'));
  assert.ok(!/award-winning|trusted by|testimonial/i.test(wrapper));
  const img = fs.statSync(path.join(root, 'public/images/closecraft-premium-hero.webp'));
  assert.ok(img.size < 150000, `hero image ${img.size} bytes`);
});

test('rebuild promise, mechanism, inbox, ownership, guardrails, DSS strip', () => {
  for (const s of ['booked when it qualifies','Capture','Respond in minutes','Qualify','Book','Scoreboard','Team inbox','Client ownership','Guardrails','January cohort','No job guarantee'])
    assert.ok(wrapper.includes(s), s);
});

test('foundation services prominent',()=>{assert.ok(wrapper.includes('Foundation services — done for you'));assert.ok(wrapper.includes('Page, Instagram and ad-account setup'));});

test('revenue engine honest, one primary CTA repeated',()=>{assert.ok(wrapper.includes('end-to-end revenue engine'));assert.ok(wrapper.includes('we do not supply closers or invent results'));assert.ok((wrapper.match(/Get My Free Lead Leak Teardown/g)||[]).length>=2);});
