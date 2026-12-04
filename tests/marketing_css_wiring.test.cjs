// The marketing design system (eyebrow, hero, button, audience, bento,
// faq sections) originally lived in the marketing group's private
// landing.css. Platform Upgrade Phase 2 (2026-12-04) consolidated it into
// src/app/globals.css as the single token source and deleted landing.css.
// These checks pin the consolidated wiring so the marketing styles cannot
// silently detach or split into a second system again.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('marketing group layout relies on the consolidated globals.css (no private stylesheet)', () => {
  const layout = read('src/app/(marketing)/layout.tsx');
  assert.ok(!/import[^;]*landing\.css/.test(layout), 'layout must not import the retired landing.css');
  assert.match(layout, /export default function MarketingLayout/);
  // the private stylesheet is gone: globals.css is the single source
  assert.ok(
    !fs.existsSync(path.join(root, 'src/app/(marketing)/landing.css')),
    'landing.css must stay deleted (Phase 2 consolidation)'
  );
});

test('globals.css defines the classes marketing pages use', () => {
  const css = read('src/app/globals.css');
  for (const cls of ['.eyebrow', '.button', '.hero', '.section-intro']) {
    assert.ok(css.includes(cls), `globals.css must define ${cls}`);
  }
  // the shell variables are token aliases now, not a private palette
  assert.ok(css.includes('--ink: var(--color-brand-ink)'), 'landing-shell --ink must alias the brand-ink token');
  assert.ok(css.includes('--accent-deep: var(--color-accent-deep)'), 'landing-shell --accent-deep must alias the accent-deep token');
  // the phase-2 contrast fix must survive: the old light-theme hex is gone
  assert.ok(!css.includes('#455047'), 'hero lede must not use the old #455047');
});
