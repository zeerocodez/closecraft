// Platform Upgrade Phase 3 — Marketing completion (2026-12-04).
//
// Pins:
//  1. The shared header: five cross-page-safe route links, no homepage
//     anchors, no duplicate Live Demo, Sign In reachable on mobile.
//  2. M-2 finished: every remaining marketing surface renders the shared
//     MarketingHeader/MarketingFooter; bespoke headers are gone.
//  3. The /services directory (the (saas) route's public branch) links
//     every service route and wears the shared chrome.
//  4. The pricing split: workspace plans stand alone; the Lead Recovery
//     and Sales Enablement streams live in ServicesPricingSection on
//     /pricing/services; canonical plan values unchanged.
//  5. Homepage pruning: the repeated diagnostic offers merged into the
//     one Revenue Leak diagnostic moment; the duplicated final
//     conversion section is deleted.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

const header = read('src/components/marketing/MarketingHeader.tsx');
const footer = read('src/components/marketing/MarketingFooter.tsx');

test('header nav is five route links with no homepage anchors', () => {
  for (const route of ['/platform', '/services', '/pricing', '/demo', '/dss']) {
    assert.ok(header.includes(`href="${route}"`), `header links ${route}`);
  }
  assert.ok(!header.includes('href="#'), 'no homepage section anchors in the shared header');
});

test('header has exactly one Live Demo entry per context (duplicate pill removed)', () => {
  const demoLinks = header.match(/href="\/demo"/g) || [];
  assert.equal(demoLinks.length, 2, 'one desktop nav link + one mobile drawer link');
  const desktopLabels = header.match(/<span>Live Demo<\/span>/g) || [];
  assert.equal(desktopLabels.length, 1, 'a single desktop Live Demo label');
});

test('header Sign In is reachable on mobile (not hidden)', () => {
  const signIn = header.match(/<Link\s+href="\/login"[^>]*>/);
  assert.ok(signIn, 'Sign In link exists');
  assert.ok(!signIn[0].includes('hidden'), 'Sign In is not hidden at any breakpoint');
  assert.ok(header.includes('href="/login"'), 'mobile drawer also carries Sign In');
});

test('footer anchors are cross-page safe', () => {
  assert.ok(footer.includes('href="/#how-it-works"'), 'How It Works points at the homepage route');
  assert.ok(!footer.includes('href="#services-catalogue"'), 'the dead catalogue anchor is gone');
  assert.ok(footer.includes('href="/services"'), 'Services Catalogue links the /services index');
});

// Surfaces adopted onto the shared shells in Phase 3 (M-2 completion).
const ADOPTED_PAGES = [
  'src/app/(marketing)/jobs/page.tsx',
  'src/app/(marketing)/jobs/[id]/page.tsx',
  'src/app/(marketing)/trainees/page.tsx',
  'src/app/(marketing)/case-studies/page.tsx',
  'src/app/(marketing)/solutions/page.tsx',
  'src/app/(marketing)/integrations/page.tsx',
  'src/app/(marketing)/terms/page.tsx',
  'src/app/(marketing)/privacy/page.tsx',
  'src/app/(marketing)/cookies/page.tsx',
  'src/app/(marketing)/refund-policy/page.tsx',
  'src/app/(marketing)/managed-service-terms/page.tsx',
  'src/app/(marketing)/demo/page.tsx',
];

test('adopted pages render the shared header and footer', () => {
  for (const file of ADOPTED_PAGES) {
    const src = read(file);
    assert.ok(src.includes('<MarketingHeader'), `${file} renders MarketingHeader`);
    assert.ok(src.includes('<MarketingFooter'), `${file} renders MarketingFooter`);
  }
});

test('adopted light pages dropped their hand-rolled mini headers', () => {
  for (const file of ADOPTED_PAGES) {
    const src = read(file);
    assert.ok(!src.includes('Back to Home'), `${file} has no Back to Home mini header`);
  }
});

test('tool pages dropped their bespoke headers for the shared shell', () => {
  for (const file of [
    'src/components/tools/FullCalculatorPageClient.tsx',
    'src/components/tools/FullDiagnosticAuditClient.tsx',
    'src/components/tools/DiagnosticScorecardClient.tsx',
  ]) {
    const src = read(file);
    assert.ok(!src.includes('<header'), `${file} has no bespoke <header>`);
    assert.ok(src.includes('<MarketingHeader'), `${file} renders MarketingHeader`);
    assert.ok(src.includes('<MarketingFooter'), `${file} renders MarketingFooter`);
  }
});

const SERVICE_ROUTES = [
  'ads-management',
  'lead-generation',
  'ai-flyers',
  'ai-video',
  'landing-pages',
  'vsl-design',
  'appointment-setting',
  'sales-closing',
  'sales-training',
  'sales-outsourcing',
  'lead-management',
  'dss',
];

test('/services directory links every service route on the shared chrome', () => {
  // The /services route is owned by the (saas) group: its page renders
  // ServicesDirectoryClient for logged-out visitors and the marketplace
  // for organisations. A parallel (marketing) page is impossible (Next
  // forbids two pages on one path), so Phase 3 completed the existing
  // directory component instead: shared chrome + all twelve services.
  const directory = read('src/components/growth/ServicesDirectoryClient.tsx');
  for (const route of SERVICE_ROUTES) {
    assert.ok(directory.includes(`'/services/${route}'`), `services directory links ${route}`);
  }
  assert.ok(directory.includes('<MarketingHeader />'), 'directory renders the shared header');
  assert.ok(directory.includes('<MarketingFooter />'), 'directory renders the shared footer');
  assert.ok(!directory.includes('<header'), 'the bespoke directory header is gone');
  assert.ok(!directory.includes('Back to Home'), 'no Back to Home mini header remains');

  const saasPage = read('src/app/(saas)/services/page.tsx');
  assert.ok(saasPage.includes('<ServicesDirectoryClient'), 'the public branch still renders the directory');
  assert.ok(saasPage.includes('getServiceCatalogue'), 'the organisation marketplace branch is untouched');
});

test('pricing split: plans stand alone, streams moved verbatim', () => { // streams re-pinned 15 Dec 2026
  const plans = read('src/components/landing/HomepagePricingSection.tsx');
  assert.ok(!plans.includes('RECOVERY_TIERS_PUBLIC'), 'recovery tiers left the plans section');
  assert.ok(!plans.includes('UPGRADED_OFFERS'), 'upgraded offers left the plans section');
  // Canonical workspace plan values are unchanged.
  assert.ok(plans.includes('NG: 15000'), 'Starter stays ₦15,000');
  assert.ok(plans.includes('NG: 35000'), 'Growth stays ₦35,000');
  assert.ok(plans.includes('NG: 75000'), 'Scale stays ₦75,000');

  const streams = read('src/components/landing/ServicesPricingSection.tsx');
  assert.ok(streams.includes('RECOVERY_TIERS_PUBLIC'), 'recovery tiers live in the services section');
  // RE-PINNED 30 Dec 2026: upgraded ladder productized into fixed
  // packages (ProductPackages) with setters/closers provision.
  assert.ok(streams.includes('ProductPackages'), 'productized packages live in the services section');
  assert.ok(streams.includes('Lead Recovery &amp; Introductory Services'));
  assert.ok(streams.includes('Every Service Is a Fixed Package'));

  const servicesPricingPage = read('src/app/(marketing)/pricing/services/page.tsx');
  assert.ok(servicesPricingPage.includes('ServicesPricingSection'), '/pricing/services renders the streams');

  const pricingPage = read('src/app/(marketing)/pricing/page.tsx');
  assert.ok(pricingPage.includes('href="/pricing/services"'), '/pricing links one click deeper to services pricing');
});

test('sitemap carries the new routes', () => {
  const sitemap = read('src/app/sitemap.ts');
  assert.ok(sitemap.includes("url: '/services'"), '/services in sitemap');
  assert.ok(sitemap.includes("url: '/pricing/services'"), '/pricing/services in sitemap');
});

test('homepage pruning: one diagnostic moment, no duplicated final CTA block', () => {
  const home = read('src/app/(marketing)/LandingClientWrapper.tsx');
  assert.ok(!home.includes('BOOK A FREE FOLLOW-UP DIAGNOSTIC'), 'hero diagnostic button deleted');
  assert.ok(!home.includes('EXPLORE THE PLATFORM'), 'final conversion section deleted');
  assert.ok(!home.includes("Your Next Customer Shouldn&apos;t Be Lost"), 'final conversion heading deleted');
  // RE-PINNED (LIO light-theme homepage redesign, 2026-12-06): the
  // calculator is no longer composed onto the homepage — it lives on
  // its own /calculator route (the RevenueLeakSection component is
  // untouched). The homepage's single diagnostic moment is now the
  // audit modal, and the single trial CTA is the hero/closing button.
  assert.ok(!home.includes('RevenueLeakSection'), 'calculator moved to its own route, off the homepage');
  assert.ok(home.includes('Request My Revenue Audit'), 'the audit modal remains');
  assert.ok(home.includes('Get My Free Lead Leak Teardown'), 'the single hero teardown CTA remains');
});
