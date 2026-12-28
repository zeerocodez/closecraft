const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

// 28 Dec 2026: Emmanuel reported "The font color on our site is terrible"
// on /pricing — white headings and pale-lime badges on the light marketing
// canvas. Root cause: the pricing surfaces' backgrounds flip with the
// marketing theme (bg-mkt-*/bg-mk-*), but their text was hardcoded for the
// old dark theme (text-white, text-zinc-300/400, text-accent-lime,
// text-brand-teal). These pins keep pricing text on the theme-flipping
// mk tokens so it stays readable in BOTH light and dark mode.
const PRICING_SURFACES = [
  'src/components/landing/HomepagePricingSection.tsx',
  'src/components/landing/ServicesPricingSection.tsx',
  'src/app/(marketing)/pricing/page.tsx',
  'src/app/(marketing)/pricing/services/page.tsx',
];

const DARK_ONLY_TEXT = [
  'text-white',
  'text-zinc-200',
  'text-zinc-300',
  'text-zinc-400',
  'text-accent-lime',
  'text-brand-teal',
  'hover:text-white',
  'border-white/',
  'bg-white/',
  'bg-black/',
];

test('Pricing surfaces use theme-flipping text colours (light + dark)', async (t) => {
  for (const rel of PRICING_SURFACES) {
    await t.test(rel, () => {
      const src = fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
      for (const cls of DARK_ONLY_TEXT) {
        assert.ok(!src.includes(cls), `${rel} must not use dark-only class ${cls}`);
      }
      assert.ok(src.includes('text-mk-ink'), `${rel} headings must use text-mk-ink`);
    });
  }

  await t.test('badges/notices use the accent-soft + accent-strong pairing', () => {
    const pricing = fs.readFileSync(
      path.join(__dirname, '../src/components/landing/HomepagePricingSection.tsx'),
      'utf8'
    );
    assert.ok(pricing.includes('bg-mk-accent-soft'));
    assert.ok(pricing.includes('text-mk-accent-strong'));
    // Lime stays only as a button/badge BACKGROUND with dark ink text.
    assert.ok(pricing.includes('bg-accent-lime text-deep-ink'));
  });

  await t.test('services pricing header uses the marketing tone', () => {
    const services = fs.readFileSync(
      path.join(__dirname, '../src/components/landing/ServicesPricingSection.tsx'),
      'utf8'
    );
    assert.ok(services.includes('tone="marketing"'));
    const header = fs.readFileSync(
      path.join(__dirname, '../src/components/ui/PageHeader.tsx'),
      'utf8'
    );
    assert.ok(header.includes("tone === 'marketing' ? 'text-mk-ink'"));
  });
});
