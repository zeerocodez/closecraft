const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('CloseCraft HQ Phase 8: Content, Copywriting Polish & Editorial Consistency Acceptance Tests', async (t) => {
  const landingWrapperPath = path.join(__dirname, '../src/app/(marketing)/LandingClientWrapper.tsx');
  const howItWorksPath = path.join(__dirname, '../src/components/landing/HowItWorksProcess.tsx');
  const revenueLeakPath = path.join(__dirname, '../src/components/landing/RevenueLeakSection.tsx');
  const productsPath = path.join(__dirname, '../src/components/landing/ProductsShowcaseSection.tsx');
  const whoWeHelpPath = path.join(__dirname, '../src/components/landing/WhoWeHelpSection.tsx');
  const whyCloseCraftPath = path.join(__dirname, '../src/components/landing/WhyCloseCraftSection.tsx');
  const proofTrustPath = path.join(__dirname, '../src/components/landing/ProofAndTrustSection.tsx');
  const servicesDirectoryPath = path.join(__dirname, '../src/components/growth/ServicesDirectoryClient.tsx');
  const serviceDetailPath = path.join(__dirname, '../src/components/growth/GrowthServiceDetailClient.tsx');
  const platformPagePath = path.join(__dirname, '../src/app/(marketing)/platform/page.tsx');
  const revenueEnginePagePath = path.join(__dirname, '../src/app/(marketing)/revenue-engine/page.tsx');

  const landingContent = fs.readFileSync(landingWrapperPath, 'utf8');
  const howItWorksContent = fs.readFileSync(howItWorksPath, 'utf8');
  const revenueLeakContent = fs.readFileSync(revenueLeakPath, 'utf8');
  const productsContent = fs.readFileSync(productsPath, 'utf8');
  const whoWeHelpContent = fs.readFileSync(whoWeHelpPath, 'utf8');
  const whyCloseCraftContent = fs.readFileSync(whyCloseCraftPath, 'utf8');
  const proofTrustContent = fs.readFileSync(proofTrustPath, 'utf8');
  const servicesDirContent = fs.readFileSync(servicesDirectoryPath, 'utf8');
  const serviceDetailContent = fs.readFileSync(serviceDetailPath, 'utf8');
  const platformContent = fs.readFileSync(platformPagePath, 'utf8');
  const revEngineContent = fs.readFileSync(revenueEnginePagePath, 'utf8');

  await t.test('1. Core Strategic Positioning & Brand Promise', () => {
    assert.ok(landingContent.includes('Your enquiries should become booked calls. We build the system that gets them there.'));
    assert.ok(landingContent.includes('Ads are not your problem. The leak after the click is.'));
    assert.ok(landingContent.includes('You paid for attention — then watched it go cold.'));
    assert.ok(landingContent.includes('We take over the whole path from ad click to booked call.'));
  });

  await t.test('2. Four Connected Stages (Attract -> Capture -> Follow Up -> Build Capability)', () => {
    assert.ok(howItWorksContent.includes('From the First Enquiry to the Final Sale.'));
    assert.ok(howItWorksContent.includes('01. ATTRACT'));
    assert.ok(howItWorksContent.includes('02. CAPTURE &amp; RESPOND') || howItWorksContent.includes('02. CAPTURE & RESPOND'));
    assert.ok(howItWorksContent.includes('03. FOLLOW UP &amp; CONVERT') || howItWorksContent.includes('03. FOLLOW UP & CONVERT'));
    assert.ok(howItWorksContent.includes('04. BUILD SALES CAPABILITY'));
  });

  await t.test('3. Exact CTA Standards Across Surfaces', () => {
    // Primary Homepage CTA (DFY teardown, WhatsApp destination)
    assert.ok(landingContent.includes('Get My Free Lead Leak Teardown'));
    assert.ok(landingContent.includes('wa.me/2349026365853'));
    assert.ok(landingContent.includes('Start With the Free Teardown'));

    // Professional Growth Services must strictly use GET STARTED
    assert.ok(servicesDirContent.includes('GET STARTED'));
    assert.ok(!servicesDirContent.includes('Book a Free Discovery Call'));
    assert.ok(serviceDetailContent.includes('GET STARTED'));
    assert.ok(!serviceDetailContent.includes('Book a Free Discovery Call'));
  });

  await t.test('4. Scenario Labelling & Anti-Fabrication Safeguards', () => {
    assert.ok(
      revenueLeakContent.includes('Hypothetical illustrative model. Not a guarantee of volume or individual results.') ||
      revenueLeakContent.includes('Illustrative campaign scenario') ||
      revenueLeakContent.includes('ILLUSTRATIVE CAMPAIGN SCENARIO')
    );
    assert.ok(revenueLeakContent.includes('Every missed follow-up is a potential missed sale.'));
  });

  await t.test('5. Operational Products & Solution Messaging', () => {
    assert.ok(productsContent.includes('One Connected System to Help You Stop Losing Leads.'));
    assert.ok(productsContent.includes('The Right Tools for Every Stage of Your Sales Process.'));
    assert.ok(productsContent.includes('CloseCraft'));
    assert.ok(productsContent.includes('Revenue Engine'));
    assert.ok(productsContent.includes('The Digital Sales School'));
  });

  await t.test('6. Who We Help & Why CloseCraft Comparison Structure', () => {
    // DFY homepage who-section (clinics/education + eligibility); the
    // old WhoWeHelpSection component is no longer composed on the homepage
    assert.ok(landingContent.includes('Built to work from a ₦100,000 / $500 ticket'));
    assert.ok(landingContent.includes('Proven offer, average ticket ₦100,000 / $500 or more (or first-year client value), healthy margin, calendar capacity to take 20 calls.'));
    assert.ok(whyCloseCraftContent.includes('Stop Depending on Memory. Build a Process That Follows Through.'));
    assert.ok(whyCloseCraftContent.includes('Without a Reliable System'));
    assert.ok(whyCloseCraftContent.includes('With CloseCraft System'));
  });

  await t.test('7. Proof, Trust & Final Conversion Action', () => {
    assert.ok(proofTrustContent.includes('Better Follow-Up Starts With Better Visibility.'));
    assert.ok(landingContent.includes('See exactly where your enquiries leak. Free.'));
    // Identity/contact live in the shared footer composed on the homepage
    const footerContent = fs.readFileSync(path.join(__dirname, '../src/components/marketing/MarketingFooter.tsx'), 'utf8');
    assert.ok(footerContent.includes('Zeerocodes Automation Limited. RC 8181339.'));
    assert.ok(footerContent.includes('+234 902 636 5853'));
  });

  await t.test('8. Core Explanatory Questions Answered on Dedicated Subpages', () => {
    // Platform page
    assert.ok(platformContent.includes('What problem does CloseCraft solve?'));
    assert.ok(platformContent.includes('Who is CloseCraft built for?'));
    assert.ok(platformContent.includes('How does CloseCraft operate?'));
    assert.ok(platformContent.includes('What does the customer receive?'));
    assert.ok(platformContent.includes('Ready to centralise your customer conversations?'));

    // Revenue Engine page
    assert.ok(revEngineContent.includes('What problem does Revenue Engine solve?'));
    assert.ok(revEngineContent.includes('Who is Revenue Engine built for?'));
    assert.ok(revEngineContent.includes('How does the engine operate?'));
    assert.ok(revEngineContent.includes('What does the customer receive?'));
    assert.ok(revEngineContent.includes('Ready to give every lead a clear next action?'));
  });
});
