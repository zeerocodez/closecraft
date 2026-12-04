// Phase M-1 (marketing flagship): shared header/footer extracted from
// the homepage, footer link errors fixed, lime CTA discipline completed
// on the homepage conversion flow. Pins the extraction, the corrected
// links and the injected homepage behaviour.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

const header = read('src/components/marketing/MarketingHeader.tsx');
const footer = read('src/components/marketing/MarketingFooter.tsx');
const home = read('src/app/(marketing)/LandingClientWrapper.tsx');

test('shared header carries the full nav with cross-page-safe route links', () => {
  assert.ok(header.includes('START FREE TRIAL'));
  // Phase 3 (2026-12-04): the M-1 homepage anchors (href="#how-it-works",
  // href="#services-catalogue") are superseded — anchors broke from every
  // non-home page, so the nav now uses routes. The pins below replace the
  // two anchor assertions.
  assert.ok(header.includes('href="/platform"'), 'Platform is a route link');
  assert.ok(header.includes('href="/services"'), 'the Services index is linked');
  assert.ok(header.includes('href="/pricing"'), 'Pricing is a route link');
  assert.ok(header.includes('href="/demo"'), 'Live Demo is a route link');
  assert.ok(header.includes('href="/dss"'), 'DSS Academy is a route link');
  assert.ok(!header.includes('href="#'), 'no homepage anchors remain in the shared header');
  assert.ok(header.includes('DSS Academy'));
  assert.ok(header.includes('onServiceEnquiry'), 'homepage modal behaviour is injected, not hardcoded');
  assert.ok(header.includes('onOpenAudit'));
});

test('shared header mobile CTA follows lime discipline', () => {
  assert.ok(header.includes("LET'S FIX YOUR FOLLOW-UP") || header.includes('LET&apos;S FIX YOUR FOLLOW-UP'));
  assert.ok(!header.includes('bg-[#248277] text-white text-center'), 'the old teal drawer CTA is gone');
});

test('footer links the real services catalogue with correct labels', () => {
  assert.ok(footer.includes('href="/services/ads-management"'), 'Ads Management page is linked');
  assert.ok(footer.includes('>Ads Management</Link>'));
  assert.ok(footer.includes('href="/services/lead-generation"'));
  assert.ok(footer.includes('>Lead Generation</Link>'), 'lead generation is labelled as itself');
  assert.ok(!footer.includes('Meta Ads Management'), 'the old mislabel is gone');
  // The introductory (front-door) services are linked for the first time.
  for (const route of ['ai-flyers', 'ai-video', 'landing-pages', 'vsl-design']) {
    assert.ok(footer.includes(`href="/services/${route}"`), `intro service linked: ${route}`);
  }
  for (const route of ['appointment-setting', 'sales-closing', 'sales-training', 'sales-outsourcing', 'lead-management']) {
    assert.ok(footer.includes(`href="/services/${route}"`), `sales service linked: ${route}`);
  }
  assert.ok(footer.includes('RC 8181339'), 'the correct company RC stays in the footer');
});

test('homepage uses the shared components and keeps its modal wiring', () => {
  assert.ok(home.includes('<MarketingHeader onServiceEnquiry={openServiceEnquiry} onOpenAudit={() => openAudit(\'AUDIT\')} />'));
  assert.ok(home.includes('<MarketingFooter />'));
  assert.ok(!home.includes('<footer'), 'no inline footer remains on the homepage');
  assert.ok(!home.includes('mobileMenuOpen'), 'menu state moved into the shared header');
});

test('homepage modal primary buttons follow lime discipline', () => {
  assert.ok(!home.includes('bg-[#248277] hover:bg-[#1f6f65]'), 'no teal primary buttons remain in the homepage flow');
});
