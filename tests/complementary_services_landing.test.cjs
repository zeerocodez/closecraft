const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('Closecraft Complementary Services Landing Page Acceptance Tests', async (t) => {
  const landingWrapperPath = path.join(__dirname, '../src/app/(marketing)/LandingClientWrapper.tsx');
  const leadsApiPath = path.join(__dirname, '../src/app/api/leads/route.ts');
  // Phase M-1: the header/footer were extracted into shared components,
  // so the landing page's content now spans the wrapper + both components.
  const landingContent = fs.readFileSync(landingWrapperPath, 'utf8')
    + fs.readFileSync(path.join(__dirname, '../src/components/marketing/MarketingHeader.tsx'), 'utf8')
    + fs.readFileSync(path.join(__dirname, '../src/components/marketing/MarketingFooter.tsx'), 'utf8');
  const leadsApiContent = fs.readFileSync(leadsApiPath, 'utf8');

  // RE-PINNED (LIO light-theme homepage redesign, 2026-12-06): subtests
  // 1–5 previously pinned copy that existed ONLY in the homepage's
  // hidden "Accessible Preservation Block" (an sr-only duplicate of the
  // page). The Simplicity Audit (Finding 9) ordered that block removed
  // and the tests re-pinned to VISIBLE content. The redesigned homepage
  // is a product page (hero → 01 capture → 02 follow-up → 03 close →
  // choose your business → lead recovery → FAQ → closing CTA);
  // complementary services live on /services and in the shared chrome.
  // The pins below assert the new visible content. Subtest 6 (the
  // service-enquiry modal + API) is unchanged — that flow still exists.

  await t.test('1. Hero & Core Offering (visible, redesigned homepage)', () => {
    // The one hero line of value, and the one supporting sentence
    assert.ok(landingContent.includes('Your enquiries should become booked calls. We build the system that gets them there.'));
    // Hero eyebrow removed 30 Dec 2026 at Emmanuel direction.
    assert.ok(!landingContent.includes('Done-for-you client acquisition'));

    // The single primary CTA, repeated only as the closing CTA
    assert.ok(landingContent.includes('Get My Free Lead Leak Teardown'));
    assert.ok(!landingContent.includes('Or request the ₦50,000 Audit'), 'paid Audit removed 30 Dec 2026');
    assert.ok(landingContent.includes('30-Day Qualified Pipeline Sprint: ₦150,000'));
    assert.ok(landingContent.includes('wa.me/2349026365853'));

    // DFY rework (29 Dec 2026): no demo-workspace visual and no fake
    // proof — the trust section states the honesty boundary visibly
    assert.ok(landingContent.includes('No invented results.'));
    assert.ok(landingContent.includes('No case-study theatre'));
    assert.ok(landingContent.includes('You can fire us and keep everything.'));
    assert.ok(landingContent.includes('We will tell you not to buy.'));
    assert.ok(landingContent.includes('20 qualified booked calls in 30 days from ads-live'));

    // The hidden duplicate block itself is gone (its signature was a
    // screen-reader-only, aria-hidden copy of the whole page)
    assert.ok(!landingContent.includes('Accessible Preservation Block'));
    assert.ok(!landingContent.includes('className="sr-only" aria-hidden="true"'));
  });

  await t.test('2. Numbered DFY Sections (01 Build, 02 Ads, 03 Qualify & Book)', () => {
    assert.ok(landingContent.includes('We build the foundation'));
    assert.ok(landingContent.includes('AI drafts, a named human sends'));
    assert.ok(landingContent.includes('We qualify and book'));
    // Step 02 is the managed-ads story
    assert.ok(landingContent.includes('We launch and manage ads'));
    // Who it is for first: clinics and education, with eligibility maths
    assert.ok(!landingContent.includes('Clinics &amp; education first'), 'hero meta label removed 30 Dec');
    assert.ok(landingContent.includes('Built to work from a ₦150,000 / $750 ticket'));
    // The leak story, with its honest price anchor
    assert.ok(landingContent.includes('Ads are not your problem. The leak after the click is.'));
    assert.ok(landingContent.includes('one price for every client'));
    // Complementary services are one click away in the shared chrome
    assert.ok(landingContent.includes('href="/services"'));
    assert.ok(landingContent.includes('href="/dss"'));
  });

  await t.test('3. Commercial Boundaries and Disclaimers (visible FAQ)', () => {
    // The guarantee disclaimer now lives in the visible homepage FAQ
    // data (src/lib/data/homepage-faqs.ts), rendered by HomepageFaqSection.
    const faqData = fs.readFileSync(path.join(__dirname, '../src/lib/data/homepage-faqs.ts'), 'utf8');
    assert.ok(faqData.includes('What exactly is guaranteed?'));
    assert.ok(
      faqData.includes(
        'We do not guarantee revenue or closed sales — closing stays with you.'
      )
    );
    assert.ok(
      faqData.includes(
        'Only one pre-approved message: an instant acknowledgement'
      )
    );
    // And the honesty boundary is stated where buyers ask it
    assert.ok(faqData.includes('What is the free Lead Leak Teardown?'));
    assert.ok(faqData.includes('3 biggest leaks with evidence from your public path (screenshots where the path allows)'));
  });

  await t.test('4. Discoverability & Navigation Menu', () => {
    // Services menu in desktop nav
    assert.ok(landingContent.includes('<span>Services</span>'));
    // Phase 3 (2026-12-04): the Services nav target is the /services index
    // route, not the old homepage anchor.
    assert.ok(landingContent.includes('href="/services"'));

    // Desktop dropdown items — RE-PINNED 15 Dec 2026 (services
    // truthfulness upgrade): no supplied closers/setters; Team Sprint
    // training, pilot and audit are the dropdown offers.
    assert.ok(landingContent.includes('DSS Team Sprint'));
    assert.ok(landingContent.includes('Ads + Follow-Up Pilot'));
    assert.ok(!landingContent.includes('Lead Leak Audit'), 'paid Audit removed 30 Dec 2026');
    assert.ok(!landingContent.includes('External Sales Professionals'));

    // Primary action remains unchanged
    assert.ok(landingContent.includes('Get My Free Lead Leak Teardown'));
  });

  await t.test('5. Targeted FAQ Answers (homepage FAQ data)', () => {
    const faqData = fs.readFileSync(path.join(__dirname, '../src/lib/data/homepage-faqs.ts'), 'utf8');
    // DFY scope and asset-ownership questions are answered on the page
    assert.ok(faqData.includes('What does CloseCraft do?'));
    assert.ok(faqData.includes('Meta ads, WhatsApp qualification and appointment booking'));
    assert.ok(faqData.includes('Who owns the assets and data?'));
    assert.ok(faqData.includes('revocable partner access and is never your sole admin'));
    // Approval and human-judgement boundaries
    assert.ok(faqData.includes('Will AI message my customers on its own?'));
    assert.ok(faqData.includes('Can I just use the software instead?'));
    // Canonical DFY pricing, plus the secondary software trial terms
    assert.ok(faqData.includes('₦150,000 in Nigeria / $599 international — one defined pathway tailored to your offer'));
    assert.ok(!faqData.includes('founding'), 'no founding Sprint pricing');
    assert.ok(faqData.includes('no paid audit step'));
    assert.ok(faqData.includes('starts at ₦25,000/month'));
    assert.ok(faqData.includes('7-day free trial'));
  });

  await t.test('6. Service Enquiry Form Modal & API Handling', () => {
    // Modal supports SERVICE_ENQUIRY
    assert.ok(landingContent.includes("modalFormType === 'SERVICE_ENQUIRY'"));
    assert.ok(landingContent.includes('BUSINESS SALES SERVICE ASSESSMENT'));
    assert.ok(landingContent.includes('Discuss training for your in-house team or a follow-up system'));
    assert.ok(landingContent.includes('Submit Service Enquiry'));

    // Service interests supported — RE-PINNED 15 Dec 2026: upgraded
    // ladder options replace external setter/closer options.
    assert.ok(landingContent.includes('Team training'));
    assert.ok(!landingContent.includes('Lead Leak Audit'), 'paid Audit removed 30 Dec 2026');
    assert.ok(landingContent.includes('Follow-up setup'));
    assert.ok(landingContent.includes('Ads + follow-up pilot'));
    assert.ok(landingContent.includes('Placement interest list'));
    assert.ok(!landingContent.includes('External appointment setter'));
    assert.ok(!landingContent.includes('External closer'));
    assert.ok(landingContent.includes('Help choosing'));

    // Conditional fields
    assert.ok(landingContent.includes('Approximate team size *'));
    assert.ok(landingContent.includes('Main training objective *'));
    assert.ok(landingContent.includes('What does your business sell? *'));
    assert.ok(landingContent.includes('Approximate workload / monthly enquiries *'));
    assert.ok(landingContent.includes('Brief description of your need *'));

    // API route validation
    assert.ok(leadsApiContent.includes("formType === 'SERVICE_ENQUIRY'"));
    assert.ok(leadsApiContent.includes('serviceInterest'));
    assert.ok(leadsApiContent.includes('needDescription'));
    assert.ok(leadsApiContent.includes('SERVICE_ENQUIRY_'));
  });
});
