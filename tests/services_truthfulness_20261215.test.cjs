const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

/**
 * Services truthfulness upgrade (Emmanuel, 15 Dec 2026):
 * "We currently don't have sales closers or appointment setters..
 * we can train their inhouse sales teams."
 *
 * Pins:
 * - No public/marketing or sales-support surface promises
 *   CloseCraft-supplied closers/setters/remote sales teams.
 * - DSS Team Sprint (train the in-house team) is the core people
 *   offer, presented with an assessment CTA and NO published
 *   per-seat price (the ₦75k/seat figure is unconfirmed).
 * - Graduate placement is future/conditional interest list only.
 * - Upgraded ladder prices are published exactly as approved:
 *   Audit ₦50k credited, Setup from ₦150k, Pilot from ₦250k +
 *   ad spend separate, Kit from ₦100k, Lead Recovery tiers +
 *   10% verified net cash collected.
 * - SaaS plans stay Starter ₦15k / Growth ₦35k / Scale ₦75k and
 *   are labelled software/system, not ad management.
 */

// Surfaces a prospect (or logged-in client being upsold) can see.
// Internal SaaS role labels for the client's OWN closers/setters,
// DSS lesson content, demo sample data and blog articles are out
// of scope by design.
const SURFACES = [
  'src/app/(marketing)/LandingClientWrapper.tsx',
  'src/app/(marketing)/about/AboutClient.tsx',
  'src/app/(marketing)/about/page.tsx',
  'src/app/(marketing)/affiliate/AffiliateProgramClient.tsx',
  'src/app/(marketing)/affiliate/dashboard/AffiliateDashboardClient.tsx',
  'src/app/(marketing)/contact/ContactClient.tsx',
  'src/app/(marketing)/contact/page.tsx',
  'src/app/(marketing)/early-access/EarlyAccessClient.tsx',
  'src/app/(marketing)/early-access/page.tsx',
  'src/app/(marketing)/managed-service-terms/page.tsx',
  'src/app/(marketing)/terms/page.tsx',
  'src/app/(marketing)/refund-policy/page.tsx',
  'src/app/(marketing)/pricing/services/page.tsx',
  'src/app/(marketing)/services/appointment-setting/AppointmentSettingClient.tsx',
  'src/app/(marketing)/services/appointment-setting/page.tsx',
  'src/app/(marketing)/services/sales-closing/SalesClosingClient.tsx',
  'src/app/(marketing)/services/sales-closing/page.tsx',
  'src/app/(marketing)/services/sales-outsourcing/SalesOutsourcingClient.tsx',
  'src/app/(marketing)/services/sales-outsourcing/page.tsx',
  'src/app/(marketing)/services/sales-training/SalesTrainingClient.tsx',
  'src/app/(marketing)/services/dss/DSSProductClient.tsx',
  'src/app/(marketing)/services/lead-generation/LeadGenClient.tsx',
  'src/components/marketing/MarketingHeader.tsx',
  'src/components/marketing/MarketingFooter.tsx',
  'src/components/marketing/FindRightSupportModal.tsx',
  'src/components/landing/ServicesPricingSection.tsx',
  'src/components/landing/ProductsShowcaseSection.tsx',
  'src/components/landing/HowItWorksProcess.tsx',
  'src/components/landing/DssHomepageSection.tsx',
  'src/components/growth/ServicesDirectoryClient.tsx',
  'src/components/growth/GrowthServiceDetailClient.tsx',
  'src/components/onboarding/OnboardingWizardClient.tsx',
  'src/components/services/ServiceAssessmentRequestClient.tsx',
  'src/components/pilot/SalesSupportClient.tsx',
  'src/app/(saas)/sales-support/professionals/page.tsx',
  'src/app/(saas)/sales-support/request/page.tsx',
  'src/app/(saas)/leads/LeadsTableClient.tsx',
  'src/lib/services/catalogue.ts',
  'src/lib/pilot/catalogueService.ts',
  'src/lib/billing/catalog.ts',
];

const SUPPLY_CLAIMS = [
  /dedicated (remote )?(closer|setter|sales team|appointment setter)/i,
  /external (closer|appointment setter|sales rep)/i,
  /remote (appointment setter|sales rep|closer)s? (who|to|for|qualify|conduct|handle)/i,
  /vetted (remote )?(appointment setter|closer|sales)/i,
  /certified remote (closer|setter|sales)/i,
  /closers? on demand/i,
  /deploy (elite|dedicated|certified).{0,30}(closer|setter)/i,
  /get dedicated (appointment setter|closer)/i,
  /complete remote revenue team/i,
  /managed sales outsourcing provides/i,
  /talent pool (rep|closer|setter)/i,
  /remote talent pool/i,
];

test('no supply claims on marketing / sales-support surfaces', () => {
  for (const file of SURFACES) {
    const content = read(file);
    for (const pattern of SUPPLY_CLAIMS) {
      assert.ok(!pattern.test(content), `${file} still matches supply claim ${pattern}`);
    }
  }
});

test('core truth is stated where people offers are sold', () => {
  const mustState = [
    'src/app/(marketing)/services/sales-closing/SalesClosingClient.tsx',
    'src/app/(marketing)/services/appointment-setting/AppointmentSettingClient.tsx',
    'src/app/(marketing)/services/sales-outsourcing/SalesOutsourcingClient.tsx',
    'src/app/(marketing)/early-access/EarlyAccessClient.tsx',
    'src/components/landing/ServicesPricingSection.tsx',
    'src/lib/services/catalogue.ts',
  ];
  for (const file of mustState) {
    assert.ok(
      read(file).includes('do not currently supply'),
      `${file} must state we do not currently supply closers/setters`
    );
  }
});

test('Team Sprint is core, assessment-priced, no per-seat price published', () => {
  const pricing = read('src/components/landing/ServicesPricingSection.tsx') + read('src/components/landing/ProductPackages.tsx');
  assert.ok(pricing.includes('DSS Team Sprint'));
  assert.ok(pricing.includes('Priced per team after assessment'));
  assert.ok(pricing.includes('Priced per team after assessment'));
  for (const file of SURFACES) {
    const content = read(file);
    assert.ok(!/₦75,?000\s*(\/|per)\s*seat/i.test(content), `${file} publishes unconfirmed per-seat Team Sprint price`);
    assert.ok(!/75k\/seat/i.test(content), `${file} publishes unconfirmed per-seat Team Sprint price`);
  }
});

test('placement is future and conditional only', () => {
  const pricing = read('src/components/landing/ServicesPricingSection.tsx') + read('src/components/landing/ProductPackages.tsx');
  assert.ok(pricing.includes('Future, conditional — interest list only'));
  assert.ok(pricing.includes('No dates, counts or hire guarantee'));
  const catalogue = read('src/lib/services/catalogue.ts');
  assert.ok(catalogue.includes('future'));
  assert.ok(!catalogue.includes('Eligibility for placement in the Closecraft remote talent pool'));
});

test('upgraded ladder prices published exactly as approved', () => {
  const pricing = read('src/components/landing/ServicesPricingSection.tsx') + read('src/components/landing/ProductPackages.tsx');
  for (const needle of [
    'Lead Leak Audit',
    '₦50,000',
    'Credited in full toward the Sprint',
    '30-Day Qualified Pipeline Sprint',
    '₦150,000',
    '$599',
    '20 qualified booked calls',
    'paid by you directly to Meta',
    'we are not the closers',
    'never a revenue guarantee',
    'Setter Training & System',
    'Closing Coaching',
    '10% of verified net cash collected',
  ]) {
    assert.ok(pricing.includes(needle), `ServicesPricingSection missing: ${needle}`);
  }
});

test('SaaS plans untouched and labelled software, not ad management', () => {
  const pricing = read('src/components/landing/ServicesPricingSection.tsx') + read('src/components/landing/ProductPackages.tsx');
  assert.ok(pricing.includes('Workspace plans (Starter ₦25,000, Growth ₦50,000, Scale ₦100,000 per month)'));
  assert.ok(pricing.includes('software and system pricing — not ad management'));
  const home = read('src/components/landing/HomepagePricingSection.tsx');
  assert.ok(home.includes('software and system plans — not ad management'));
  assert.ok(home.includes('NG: 15000'));
  assert.ok(home.includes('NG: 35000'));
  assert.ok(home.includes('NG: 75000'));
});

test('converted pages keep their URLs (slugs unchanged)', () => {
  assert.ok(read('src/app/(marketing)/services/sales-closing/page.tsx').includes('/services/sales-closing'));
  assert.ok(read('src/app/(marketing)/services/appointment-setting/page.tsx').includes('/services/appointment-setting'));
  assert.ok(read('src/app/(marketing)/services/sales-outsourcing/page.tsx').includes('/services/sales-outsourcing'));
});
