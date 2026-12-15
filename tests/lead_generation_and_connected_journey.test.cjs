const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('Closecraft Managed Lead Generation & Connected Offering Acceptance Tests', async (t) => {
  const landingWrapperPath = path.join(__dirname, '../src/app/(marketing)/LandingClientWrapper.tsx');
  const leadGenClientPath = path.join(__dirname, '../src/app/(marketing)/services/lead-generation/LeadGenClient.tsx');
  const leadGenPagePath = path.join(__dirname, '../src/app/(marketing)/services/lead-generation/page.tsx');
  const diagnosticModalPath = path.join(__dirname, '../src/components/marketing/FindRightSupportModal.tsx');
  const serviceRequestsApiPath = path.join(__dirname, '../src/app/api/services/requests/route.ts');
  const todayClientPath = path.join(__dirname, '../src/components/today/TodayViewClient.tsx');
  const cataloguePath = path.join(__dirname, '../src/lib/services/catalogue.ts');

  const landingContent = fs.readFileSync(landingWrapperPath, 'utf8');
  const leadGenClientContent = fs.readFileSync(leadGenClientPath, 'utf8');
  const leadGenPageContent = fs.readFileSync(leadGenPagePath, 'utf8');
  const diagnosticModalContent = fs.readFileSync(diagnosticModalPath, 'utf8');
  const serviceRequestsApiContent = fs.readFileSync(serviceRequestsApiPath, 'utf8');
  const todayClientContent = fs.readFileSync(todayClientPath, 'utf8');
  const catalogueContent = fs.readFileSync(cataloguePath, 'utf8');

  // RE-PINNED (LIO light-theme homepage redesign, 2026-12-06):
  // subtests 1–5 pinned homepage copy that existed only in the removed
  // sr-only preservation block (Simplicity Audit Finding 9). They now
  // pin the redesigned homepage's VISIBLE equivalents. The lead-gen
  // page, diagnostic modal, API and catalogue subtests (6, 8–11) are
  // unchanged — that offering still exists in full on its own route.

  await t.test('1. Homepage Hero (visible, redesigned)', () => {
    assert.ok(landingContent.includes('Stop Losing Revenue to Unfollowed Leads.'));
    assert.ok(
      landingContent.includes(
        'For real-estate and education businesses running Meta ads'
      )
    );
    assert.ok(landingContent.includes('Start My 7-Day Free Trial'));
    assert.ok(landingContent.includes('Request a Revenue Audit'));
    assert.ok(landingContent.includes('DEMO DATA — SAMPLE WORKSPACE'));
  });

  await t.test('2. The Enquiry Problem, Stated Once (recovery band)', () => {
    // The old 500-enquiry scenario's questions are answered by the new
    // page structure; its core problem statement survives visibly in
    // the lead-recovery band.
    assert.ok(landingContent.includes('You paid to get their attention. What happens after they enquire?'));
    assert.ok(landingContent.includes('An interested buyer should not disappear into a spreadsheet or an unanswered message.'));
    assert.ok(landingContent.includes('More leads will not fix a broken follow-up process.'));
    assert.ok(landingContent.includes('Start Recovering Leads'));
    // Managed lead generation itself is sold on its own page now
    assert.ok(leadGenPageContent.includes('Managed Meta Lead Generation'));
  });

  await t.test('3. Connected Journey: the Numbered Sections', () => {
    // Capture → follow-up → close, one idea per numbered section
    assert.ok(landingContent.includes('Every enquiry from your Meta ads, in one place.'));
    assert.ok(landingContent.includes('Drafted in minutes. Approved by you. Sent in business hours.'));
    assert.ok(landingContent.includes('Worked to a closed sale — with every step visible.'));
    assert.ok(landingContent.includes('id="how-it-works"'));
    assert.ok(landingContent.includes('See the next step behind the status.'));
  });

  await t.test('4. The Process, in the Sections\u2019 Own Words', () => {
    // Enquiries arrive with source attribution
    assert.ok(landingContent.includes('with the campaign that produced each enquiry attached'));
    // First response drafted within minutes; Tier-3 act-with-approval
    // (re-pinned 12 Dec 2026: homepage claim aligned to approval reality)
    assert.ok(landingContent.includes('drafts the first response within'));
    assert.ok(landingContent.includes('Nothing sends without your approval'));
    assert.ok(landingContent.includes('First reply drafted — you approve, it sends'));
    // Tracked through qualification to a recorded outcome
    assert.ok(landingContent.includes('appointment booked, proposal sent, won, or lost with a reason'));
    assert.ok(landingContent.includes('every lead has an owner, a next action and a recorded'));
  });

  await t.test('5. Clear Entry Points', () => {
    // Product first, then the two launch markets, then recovery
    assert.ok(landingContent.includes('Start My 7-Day Free Trial'));
    assert.ok(landingContent.includes('See CloseCraft for real estate'));
    assert.ok(landingContent.includes('See CloseCraft for education'));
    assert.ok(landingContent.includes('Start Recovering Leads'));
    // Services (training, managed sales, lead generation) are reached
    // through the shared chrome and their own pages; the homepage's own
    // routes point at solutions and services pricing
    assert.ok(landingContent.includes('href="/solutions"'));
    assert.ok(landingContent.includes('href="/pricing/services"'));
  });

  await t.test('6. Dedicated Lead Generation Page Copy & Architecture', () => {
    // Route page
    assert.ok(leadGenPageContent.includes('Managed Meta Lead Generation'));
    assert.ok(leadGenPageContent.includes('Facebook and Instagram campaigns managed for you'));

    // Client component
    assert.ok(leadGenClientContent.includes('Bring in enquiries your business is ready to follow up.'));
    assert.ok(
      leadGenClientContent.includes(
        'Get hands-on Facebook and Instagram campaign management, connected to a clearer follow-up process through Closecraft.'
      )
    );
    assert.ok(leadGenClientContent.includes('Discuss my campaign'));
    assert.ok(leadGenClientContent.includes('See what’s included'));
    assert.ok(
      leadGenClientContent.includes(
        'I want more paying customers. Show me where to start, explain what you will do, and make the next step easy.'
      )
    );

    // 6-step delivery process
    assert.ok(leadGenClientContent.includes('Review the offer'));
    assert.ok(leadGenClientContent.includes('Agree the campaign plan'));
    assert.ok(leadGenClientContent.includes('Prepare the material'));
    assert.ok(leadGenClientContent.includes('Client approval'));
    assert.ok(leadGenClientContent.includes('Launch and monitor'));
    assert.ok(leadGenClientContent.includes('Connect the enquiries'));

    // 30-day pilot scope
    assert.ok(leadGenClientContent.includes('What you receive'));
    assert.ok(leadGenClientContent.includes('What we need from you'));
    assert.ok(leadGenClientContent.includes('After the pilot'));
    assert.ok(leadGenClientContent.includes('Advertising Budget is Separate from Closecraft Fees'));
    assert.ok(leadGenClientContent.includes('paid directly to Meta using your own payment method and ad account'));
  });

  await t.test('7. Eight Specific Grounded FAQs', () => {
    // RE-PINNED (LIO redesign, 2026-12-06): the 8 managed-lead-gen FAQs
    // belong to the lead generation service and stay pinned in full on
    // the Lead Gen page, where the questions make sense. The redesigned
    // product homepage carries its own FAQ set (homepage-faqs.ts); of
    // these eight, only the guarantee question belongs there too.
    const expectedFaqKeywords = [
      'Do you guarantee leads or sales?',
      'Is ad spend included in your fee?',
      'Do I have to use Closecraft software if you manage my ads?',
      'What if I already have leads and just need help following up?',
      'Who handles the enquiries when they come in?',
      'Can you train our sales team to handle these leads?',
      'What happens if a campaign is not performing?',
      'How do we get started?',
    ];

    for (const q of expectedFaqKeywords) {
      assert.ok(leadGenClientContent.includes(q), `Lead Gen page missing FAQ: ${q}`);
    }

    assert.ok(leadGenClientContent.includes('Advertising budget is paid directly to Meta using your own payment method and ad account.'));
    assert.ok(leadGenClientContent.includes('We can connect your leads to Closecraft, or send them to your email, WhatsApp, or existing CRM.'));

    // The homepage's own guarantee answer, in its FAQ data:
    const homepageFaqData = fs.readFileSync(path.join(__dirname, '../src/lib/data/homepage-faqs.ts'), 'utf8');
    assert.ok(homepageFaqData.includes('Do you guarantee leads or sales?'));
    assert.ok(homepageFaqData.includes('We do not guarantee a specific number of leads or closed sales.'));
  });

  await t.test('8. Interactive Diagnostic Assessment Flow', () => {
    assert.ok(diagnosticModalContent.includes('FIND THE RIGHT SUPPORT'));
    assert.ok(diagnosticModalContent.includes('What do you want to improve first?'));
    assert.ok(diagnosticModalContent.includes('We need help generating leads'));
    assert.ok(diagnosticModalContent.includes('We already have leads, but lose them to slow follow-up'));
    assert.ok(diagnosticModalContent.includes('Our team needs better sales and objection-handling skills'));
    // RE-PINNED 15 Dec 2026: no external reps supplied; setup + coaching.
    assert.ok(diagnosticModalContent.includes('We need a follow-up system and coaching for our team'));

    // Branch questions
    assert.ok(diagnosticModalContent.includes('Have you verified this offer with paying customers before?'));
    assert.ok(diagnosticModalContent.includes('What remains after the direct cost of delivering the sale, before advertising and overheads.'));
    assert.ok(diagnosticModalContent.includes("I don't know"));
    assert.ok(diagnosticModalContent.includes('Approximately how many enquiries does your business receive each month?'));
    assert.ok(diagnosticModalContent.includes('How many sales team members need training?'));
    assert.ok(diagnosticModalContent.includes('What type of hands-on sales work do you need?'));

    // Submits to /api/services/requests
    assert.ok(diagnosticModalContent.includes('/api/services/requests'));
    assert.ok(diagnosticModalContent.includes('RECOMMENDED STARTING POINT'));
  });

  await t.test('9. Operational Service Request API & Reference Format', () => {
    assert.ok(serviceRequestsApiContent.includes('REQ-LG'));
    assert.ok(serviceRequestsApiContent.includes('REQ-SW'));
    assert.ok(serviceRequestsApiContent.includes('REQ-TT'));
    assert.ok(serviceRequestsApiContent.includes('REQ-MS'));
    assert.ok(serviceRequestsApiContent.includes('db.serviceRequest.create'));
    assert.ok(serviceRequestsApiContent.includes('rateLimit'));
    assert.ok(serviceRequestsApiContent.includes('hpField'));
    assert.ok(serviceRequestsApiContent.includes('stageHistory'));
  });

  await t.test('10. SaaS Today View: Enquiries Waiting, Active Engagement, Checklist & Metrics', () => {
    assert.ok(todayClientContent.includes('waiting for a first response'));
    assert.ok(todayClientContent.includes('ACTIVE SERVICE ENGAGEMENT'));
    assert.ok(todayClientContent.includes('Current Stage:'));
    assert.ok(todayClientContent.includes('Your Next Action:'));
    assert.ok(todayClientContent.includes('Who Is Responsible:'));
    assert.ok(todayClientContent.includes('What Happens Afterwards:'));
    assert.ok(todayClientContent.includes('Review campaign creative'));

    // Launch checklist
    assert.ok(todayClientContent.includes('Lead Generation Launch Checklist'));
    assert.ok(todayClientContent.includes('8 critical milestones'));

    // Ad metrics
    assert.ok(todayClientContent.includes('Campaign Ad Metrics'));
    assert.ok(todayClientContent.includes('Manual or integrated data'));
    assert.ok(todayClientContent.includes('Ad Spend'));
    assert.ok(todayClientContent.includes('Enquiries'));
    assert.ok(todayClientContent.includes('Cost per Enquiry'));
    assert.ok(todayClientContent.includes('Qualified Enquiries'));
    assert.ok(todayClientContent.includes('Cost / Qualified'));
    assert.ok(todayClientContent.includes('Not available'));
  });

  await t.test('11. Service Catalogue Entry for Managed Lead Generation', () => {
    assert.ok(catalogueContent.includes('MANAGED_LEAD_GENERATION'));
    assert.ok(catalogueContent.includes('Managed Facebook & Instagram Lead Generation'));
    assert.ok(catalogueContent.includes('/services/lead-generation'));
    assert.ok(catalogueContent.includes('Advertising budget paid directly to Meta'));
  });
});

