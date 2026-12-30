const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('CloseCraft HQ Phase 4: Complete Landing Page Redesign Acceptance Tests', async (t) => {
  const landingWrapperPath = path.join(__dirname, '../src/app/(marketing)/LandingClientWrapper.tsx');
  const heroVisualPath = path.join(__dirname, '../src/components/landing/HeroContrastVisual.tsx');
  const howItWorksPath = path.join(__dirname, '../src/components/landing/HowItWorksProcess.tsx');
  const revenueLeakPath = path.join(__dirname, '../src/components/landing/RevenueLeakSection.tsx');
  const productsPath = path.join(__dirname, '../src/components/landing/ProductsShowcaseSection.tsx');
  const whoWeHelpPath = path.join(__dirname, '../src/components/landing/WhoWeHelpSection.tsx');
  const whyCloseCraftPath = path.join(__dirname, '../src/components/landing/WhyCloseCraftSection.tsx');
  const proofTrustPath = path.join(__dirname, '../src/components/landing/ProofAndTrustSection.tsx');
  const faqPath = path.join(__dirname, '../src/components/landing/HomepageFaqSection.tsx');

  // Phase M-1: the header/footer were extracted into shared components,
  // so the landing page's content now spans the wrapper + both components.
  const landingContent = fs.readFileSync(landingWrapperPath, 'utf8')
    + fs.readFileSync(path.join(__dirname, '../src/components/marketing/MarketingHeader.tsx'), 'utf8')
    + fs.readFileSync(path.join(__dirname, '../src/components/marketing/MarketingFooter.tsx'), 'utf8');
  const heroVisualContent = fs.readFileSync(heroVisualPath, 'utf8');
  const howItWorksContent = fs.readFileSync(howItWorksPath, 'utf8');
  const revenueLeakContent = fs.readFileSync(revenueLeakPath, 'utf8');
  const productsContent = fs.readFileSync(productsPath, 'utf8');
  const whoWeHelpContent = fs.readFileSync(whoWeHelpPath, 'utf8');
  const whyCloseCraftContent = fs.readFileSync(whyCloseCraftPath, 'utf8');
  const proofTrustContent = fs.readFileSync(proofTrustPath, 'utf8');
  const faqContent = fs.readFileSync(faqPath, 'utf8');

  await t.test('1. Section 1 (Navigation) & Strategic CTA', () => {
    assert.ok(landingContent.includes("LET'S FIX YOUR FOLLOW-UP"));
    assert.ok(landingContent.includes('href="/#how-it-works"'));
    assert.ok(landingContent.includes('id="how-it-works"'));
    assert.ok(landingContent.includes('href="/platform"'));
    assert.ok(landingContent.includes('href="/services"'));
    assert.ok(landingContent.includes('/dss'));
    assert.ok(landingContent.includes('/about'));
    assert.ok(landingContent.includes('/login'));
  });

  await t.test('2. Section 2 (Hero) Positioning & Side-by-Side Contrast Model', () => {
    // Exact primary headline
    assert.ok(landingContent.includes('Your enquiries should become booked calls. We build the system that gets them there.'));
    // Supporting copy
    assert.ok(
      landingContent.includes(
        'No Page, Instagram or ad account? We set them up with you'
      )
    );
    assert.ok(
      landingContent.includes(
        'You own every asset — and you close the sale.'
      )
    );
    // Primary and secondary CTAs (DFY teardown + Audit)
    assert.ok(landingContent.includes('Get My Free Lead Leak Teardown'));
    assert.ok(!landingContent.includes('Or request the ₦50,000 Audit'), 'paid Audit removed 30 Dec 2026');

    // Hero Contrast Visual: Without System vs With CloseCraft
    assert.ok(heroVisualContent.includes('Without a System'));
    assert.ok(heroVisualContent.includes('WhatsApp Enquiry'));
    assert.ok(heroVisualContent.includes('Unanswered · Lead growing cold'));
    assert.ok(heroVisualContent.includes('Lead_Export_v2.xlsx'));
    assert.ok(heroVisualContent.includes('Forgotten callback · Rep moved to another call'));
    assert.ok(heroVisualContent.includes('With CloseCraft'));
    assert.ok(heroVisualContent.includes('Sarah D. · FinTech Africa'));
    assert.ok(heroVisualContent.includes('15m SLA Timer'));
    assert.ok(heroVisualContent.includes('Closed Won · ₦2,500,000 Revenue Captured'));
  });

  await t.test('3. Section 3 (How It Works) Directly Follows Hero & Connects 4 Stages', () => {
    // Exact headline
    assert.ok(howItWorksContent.includes('From the First Enquiry to the Final Sale.'));
    // The 4 connected stages
    assert.ok(howItWorksContent.includes('01'));
    assert.ok(howItWorksContent.includes('ATTRACT'));
    assert.ok(howItWorksContent.includes('02'));
    assert.ok(howItWorksContent.includes('CAPTURE & RESPOND'));
    assert.ok(howItWorksContent.includes('03'));
    assert.ok(howItWorksContent.includes('FOLLOW UP & CONVERT'));
    assert.ok(howItWorksContent.includes('04'));
    assert.ok(howItWorksContent.includes('BUILD SALES CAPABILITY'));
  });

  await t.test('4. Section 4 (The Hidden Revenue Leak) & 200-Enquiry Scenario', () => {
    assert.ok(
      revenueLeakContent.includes(
        'Your Business May Not Have a Lead Problem. It May Have a Follow-Up Problem.'
      )
    );
    assert.ok(revenueLeakContent.includes('What happens to 200 incoming enquiries?'));
    assert.ok(revenueLeakContent.includes('ILLUSTRATIVE CAMPAIGN SCENARIO'));
    assert.ok(revenueLeakContent.includes('Every missed follow-up is a potential missed sale.'));
  });

  await t.test('5. Section 5 (The Cost of Poor Follow-Up) & Financial Impact', () => {
    assert.ok(
      revenueLeakContent.includes(
        'You Could Be Paying to Generate Leads You Never Convert.'
      )
    );
    assert.ok(revenueLeakContent.includes('Wasted Advertising Spend'));
    assert.ok(revenueLeakContent.includes('Loss of Buyer Confidence'));
    assert.ok(revenueLeakContent.includes('Salespeople Relying on Memory'));
    assert.ok(revenueLeakContent.includes('Zero Owner Visibility'));
    assert.ok(revenueLeakContent.includes('Unpredictable Monthly Cash Flow'));
  });

  await t.test('6. Section 6 & 7 (The CloseCraft Solution & Products)', () => {
    assert.ok(
      productsContent.includes('One Connected System to Help You Stop Losing Leads.')
    );
    assert.ok(
      productsContent.includes(
        'The Right Tools for Every Stage of Your Sales Process.'
      )
    );
    // Product 1: CloseCraft
    assert.ok(productsContent.includes('CloseCraft'));
    assert.ok(
      productsContent.includes(
        'Never lose track of an important customer conversation.'
      )
    );
    assert.ok(productsContent.includes('EXPLORE CLOSECRAFT'));
    // Product 2: Revenue Engine
    assert.ok(productsContent.includes('Revenue Engine'));
    assert.ok(
      productsContent.includes(
        'Turn more enquiries into managed sales opportunities.'
      )
    );
    assert.ok(productsContent.includes('EXPLORE REVENUE ENGINE'));
    // Product 3: The Digital Sales School
    assert.ok(productsContent.includes('The Digital Sales School'));
    assert.ok(
      productsContent.includes('Build the people behind your revenue growth.')
    );
    assert.ok(productsContent.includes('EXPLORE DSS'));
  });

  await t.test('7. Section 8 (Professional Services) Covers All 5 Services with Multi-Service Modal', () => {
    // RE-PINNED (LIO light-theme homepage redesign, 2026-12-06): the
    // GrowthServicesSection is no longer composed onto the redesigned
    // homepage (services live on /services — Simplicity Audit Finding
    // 10). Professional services are reached from the homepage through
    // the shared chrome: the header's Services dropdown opens the same
    // multi-service enquiry modal, and the footer lists the catalogue.
    assert.ok(landingContent.includes('onServiceEnquiry'), 'the multi-service enquiry modal is wired from the header');
    // RE-PINNED 15 Dec 2026: dropdown sells Team Sprint/pilot/audit,
    // not managed sales with supplied closers/setters.
    assert.ok(landingContent.includes('DSS Team Sprint'));
    assert.ok(landingContent.includes('Ads + Follow-Up Pilot'));
    assert.ok(landingContent.includes('href="/services"'), 'the services catalogue is linked');
    assert.ok(landingContent.includes('href="/services/sales-closing"'), 'sales services are linked in the footer');
  });

  await t.test('8. Section 9 (Who We Help) & Section 10 (Why CloseCraft)', () => {
    // DFY homepage who-section: clinics/education first + eligibility
    // (the old WhoWeHelpSection is no longer composed on the homepage)
    assert.ok(!landingContent.includes('Clinics &amp; education first'), 'hero meta label removed 30 Dec');
    assert.ok(landingContent.includes('Proven offer, average ticket ₦100,000 / $500 or more (or first-year client value), healthy margin, calendar capacity to take 20 calls.'));
    assert.ok(landingContent.includes('At least ₦150,000 / $500 ad spend over 30 days, paid by you directly to Meta in your own currency.'));

    assert.ok(
      whyCloseCraftContent.includes(
        'Stop Depending on Memory. Build a Process That Follows Through.'
      )
    );
    assert.ok(whyCloseCraftContent.includes('Without a Reliable System'));
    assert.ok(whyCloseCraftContent.includes('With CloseCraft System'));
  });

  await t.test('9. Section 11 (Proof and Trust) & Section 12 (15 DFY FAQs)', () => {
    assert.ok(
      proofTrustContent.includes(
        'Better Follow-Up Starts With Better Visibility.'
      )
    );
    // FAQ copy lives in homepage-faqs.ts (feeds visible FAQ + JSON-LD)
    const faqData = fs.readFileSync(path.join(__dirname, '../src/lib/data/homepage-faqs.ts'), 'utf8');
    for (const q of [
      'What does CloseCraft do?',
      'Who is the Sprint for?',
      'What exactly is guaranteed?',
      'What does it cost, in full?',
      'I have no Page, Instagram or ad account. Can you still help?',
      'Who owns the assets and data?',
      'Will AI message my customers on its own?',
      'What is the free Lead Leak Teardown?',
      'Can I just use the software instead?',
    ]) assert.ok(faqData.includes(q), `homepage FAQ missing: ${q}`);
  });

  await t.test('10. Section 13 (Final Conversion) & Section 14 (Semantic Footer)', () => {
    assert.ok(
      landingContent.includes(
        'See exactly where your enquiries leak. Free.'
      )
    );
    assert.ok(landingContent.includes('Get My Free Lead Leak Teardown'));
    assert.ok(landingContent.includes('Start With the Free Teardown'));
    assert.ok(landingContent.includes('Zeerocodes Automation Limited. RC 8181339.'));
    assert.ok(landingContent.includes('+234 902 636 5853'));
  });
});

