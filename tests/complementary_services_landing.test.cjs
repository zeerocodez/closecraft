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
    assert.ok(landingContent.includes('Stop Losing Revenue to Unfollowed Leads.'));
    assert.ok(
      landingContent.includes(
        'For real-estate and education businesses running Meta ads'
      )
    );

    // The single primary CTA, repeated only as the closing CTA
    assert.ok(landingContent.includes('Start My 7-Day Free Trial'));
    assert.ok(landingContent.includes('Request a Revenue Audit'));
    assert.ok(landingContent.includes('NO CREDIT CARD REQUIRED'));

    // The hero visual is a faithful render of the workspace, labelled
    // as the demo data it is — visibly, not in a hidden block
    assert.ok(landingContent.includes('DEMO DATA — SAMPLE WORKSPACE'));
    assert.ok(landingContent.includes('7-Day Starter Trial'));
    assert.ok(landingContent.includes('David — ABC Consulting'));
    assert.ok(landingContent.includes('Somtochukwu O.'));
    assert.ok(landingContent.includes('Active (32m waiting)'));
    assert.ok(landingContent.includes('Schedule Discovery Call & confirm commercial scope'));

    // The hidden duplicate block itself is gone (its signature was a
    // screen-reader-only, aria-hidden copy of the whole page)
    assert.ok(!landingContent.includes('Accessible Preservation Block'));
    assert.ok(!landingContent.includes('className="sr-only" aria-hidden="true"'));
  });

  await t.test('2. Numbered Product Sections (01 Capture, 02 Follow-Up, 03 Close)', () => {
    assert.ok(landingContent.includes('Every enquiry from your Meta ads, in one place.'));
    assert.ok(landingContent.includes('Drafted in minutes. Approved by you. Sent in business hours.'));
    assert.ok(landingContent.includes('Worked to a closed sale — with every step visible.'));
    // The Lead Recovery Agent is the follow-up story
    assert.ok(landingContent.includes('Lead Recovery Agent'));
    // Choose-your-business: the two launch markets
    assert.ok(landingContent.includes('Real Estate'));
    assert.ok(landingContent.includes('Education &amp; Training'));
    // Lead recovery: the dead-leads story, with its honest price anchor
    assert.ok(landingContent.includes('You paid to get their attention. What happens after they enquire?'));
    assert.ok(landingContent.includes('Campaigns from ₦25,000, priced by contact volume.'));
    // Complementary services are one click away in the shared chrome
    assert.ok(landingContent.includes('href="/services"'));
    assert.ok(landingContent.includes('href="/dss"'));
  });

  await t.test('3. Commercial Boundaries and Disclaimers (visible FAQ)', () => {
    // The guarantee disclaimer now lives in the visible homepage FAQ
    // data (src/lib/data/homepage-faqs.ts), rendered by HomepageFaqSection.
    const faqData = fs.readFileSync(path.join(__dirname, '../src/lib/data/homepage-faqs.ts'), 'utf8');
    assert.ok(faqData.includes('Do you guarantee leads or sales?'));
    assert.ok(
      faqData.includes(
        'We do not guarantee a specific number of leads or closed sales.'
      )
    );
    assert.ok(
      faqData.includes(
        'Training and managed sales services are available separately from the software, and training does not guarantee employment.'
      )
    );
    // And the demo-data honesty boundary is stated where buyers ask it
    assert.ok(faqData.includes('Are the numbers and results on this page real?'));
    assert.ok(faqData.includes('CloseCraft does not publish invented results'));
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
    assert.ok(landingContent.includes('Lead Leak Audit'));
    assert.ok(!landingContent.includes('External Sales Professionals'));

    // Primary action remains unchanged
    assert.ok(landingContent.includes('Start My 7-Day Free Trial'));
  });

  await t.test('5. Targeted FAQ Answers (homepage FAQ data)', () => {
    const faqData = fs.readFileSync(path.join(__dirname, '../src/lib/data/homepage-faqs.ts'), 'utf8');
    // Meta Ads + WhatsApp connection questions are answered on the page
    assert.ok(faqData.includes('How do enquiries from Meta Ads and WhatsApp get into CloseCraft?'));
    assert.ok(faqData.includes('Meta Lead Ads, click-to-WhatsApp ads and your website forms'));
    assert.ok(faqData.includes('Do I need my own WhatsApp Business number?'));
    // Approval and human-judgement boundaries
    assert.ok(faqData.includes('Will the AI message my customers without my approval?'));
    assert.ok(faqData.includes('Does CloseCraft replace my sales team?'));
    // Canonical pricing and trial terms
    assert.ok(faqData.includes('Starter is \u20a615,000/month'));
    assert.ok(faqData.includes('Growth is \u20a635,000/month'));
    assert.ok(faqData.includes('Scale is \u20a675,000/month'));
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
    assert.ok(landingContent.includes('Lead Leak Audit'));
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
