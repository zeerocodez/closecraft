// Platform Upgrade Phase 6 (2026-12-04): cleanup pins.
// - The affiliate apply route must never store the placeholder phone
//   '08000000000' as an organisation's WhatsApp number; absent a real
//   number the field stays null (Organization.whatsappNumber is nullable).
// - The dashboard Opportunity Spotlight must not invent a fit score or a
//   value for leads that lack them (Lead.buyingIntent and
//   Lead.estimatedValue are both nullable); it renders the real figure
//   or omits it.
// - The Bachs payment simulator stays fenced to non-production — the
//   accepted Phase 6 state for the mock checkout route (plan §3 Phase 6:
//   "removed or fenced to non-production"); the fence itself is pinned
//   behaviourally by tests/security_regressions.test.cjs.
// - Logo and DSSLogo share one renderer (BrandLogo) with their public
//   props, image sources and size tables unchanged.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('affiliate apply never stores the placeholder WhatsApp number', () => {
  const src = read('src/app/api/affiliate/apply/route.ts');
  assert.ok(!src.includes('08000000000'), 'placeholder phone must be gone');
  assert.ok(
    /whatsappNumber:\s*cleanWhatsappNumber \|\| null/.test(src),
    'absent number must be stored as null, never a placeholder'
  );
});

test('dashboard spotlight invents no fit score or lead value', () => {
  const src = read('src/app/(saas)/dashboard/page.tsx');
  assert.ok(!src.includes('buyingIntent ?? 80'), 'no invented fit score');
  assert.ok(!src.includes('|| 250000'), 'no invented lead value');
});

test('payment simulator stays fenced to non-production', () => {
  const src = read('src/app/billing/checkout/mock/page.tsx');
  assert.ok(
    src.includes("process.env.NODE_ENV === 'production'"),
    'production gate must remain'
  );
  assert.ok(
    src.includes("process.env.ALLOW_PAYMENT_SIMULATOR !== 'true'"),
    'explicit opt-in gate must remain'
  );
});

test('Logo and DSSLogo share the BrandLogo renderer with sources intact', () => {
  const logo = read('src/components/ui/Logo.tsx');
  const dssLogo = read('src/components/ui/DSSLogo.tsx');
  assert.ok(logo.includes("from './BrandLogo'"), 'Logo must delegate to BrandLogo');
  assert.ok(dssLogo.includes("from './BrandLogo'"), 'DSSLogo must delegate to BrandLogo');
  for (const srcPath of [
    '/images/closecraft-logo.png',
    '/images/closecraft-icon.png',
    '/images/closecraft-logo-dark.png',
  ]) {
    assert.ok(logo.includes(srcPath), `Logo must keep ${srcPath}`);
  }
  for (const srcPath of [
    '/images/dss-logo.png',
    '/images/dss-icon.png',
    '/images/dss-logo-dark.png',
  ]) {
    assert.ok(dssLogo.includes(srcPath), `DSSLogo must keep ${srcPath}`);
  }
});
