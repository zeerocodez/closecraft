const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(
  path.join(__dirname, '../src/components/ui/ProductSwitcher.tsx'),
  'utf8'
);

// Evaluate the REAL getActiveProduct from source (strip TS annotations),
// not an inline copy — the inline copy in design_system_acceptance passed
// while the shipped default returned 'revenue', making CloseCraft
// unselectable in the dashboard dropdown (30 Dec 2026).
function loadGetActiveProduct() {
  const match = source.match(/export function getActiveProduct[\s\S]*?\n}/);
  assert.ok(match, 'getActiveProduct must exist in ProductSwitcher.tsx');
  const js = match[0]
    .replace('export function', 'function')
    .replace('(pathname: string): ProductKey', '(pathname)');
  return new Function(`${js}; return getActiveProduct;`)();
}

test('dashboard resolves to CloseCraft, so it can be selected', () => {
  const getActiveProduct = loadGetActiveProduct();
  assert.equal(getActiveProduct('/dashboard'), 'closecraft');
  assert.equal(getActiveProduct('/services'), 'closecraft');
  assert.equal(getActiveProduct('/inbox'), 'closecraft');
});

test('revenue surfaces resolve to Revenue Engine', () => {
  const getActiveProduct = loadGetActiveProduct();
  assert.equal(getActiveProduct('/pipeline'), 'revenue');
  assert.equal(getActiveProduct('/leads'), 'revenue');
  assert.equal(getActiveProduct('/appointments'), 'revenue');
});

test('dss resolves to Digital Sales School', () => {
  const getActiveProduct = loadGetActiveProduct();
  assert.equal(getActiveProduct('/dss/dashboard'), 'dss');
});

test('every switcher option lands on a distinct route that resolves to itself', () => {
  const getActiveProduct = loadGetActiveProduct();
  const entries = [...source.matchAll(/key: '(\w+)',[\s\S]*?href: '([^']+)'/g)].map(
    (m) => ({ key: m[1], href: m[2] })
  );
  assert.equal(entries.length, 3, 'three platform experiences');
  assert.equal(new Set(entries.map((e) => e.href)).size, 3, 'hrefs must be distinct');
  for (const { key, href } of entries) {
    assert.equal(
      getActiveProduct(href),
      key,
      `${key} href ${href} must resolve back to ${key} when selected`
    );
    assert.notEqual(
      href,
      '/dashboard/revenue-engine',
      'that route redirects to /dashboard, so selecting it appears to do nothing'
    );
  }
});
