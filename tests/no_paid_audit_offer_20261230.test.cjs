const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p, out);
    else if (/\.(tsx|ts)$/.test(entry.name)) out.push(p);
  }
  return out;
}

// Emmanuel, 30 Dec 2026: the ₦50,000 / $149 Lead Leak Audit is removed as a
// public offer. Pathway is Free Lead Leak Teardown -> Sprint directly.
// Internal Admin -> Teardowns/Audits tooling (offer grading) stays.
test('no paid Audit offer on public surfaces', () => {
  const publicDirs = [
    'src/app/(marketing)',
    'src/components/landing',
    'src/components/marketing',
    'src/components/services',
    'src/lib/data',
    'src/lib/services',
  ];
  const banned = /Lead Leak Audit|₦50,000 Audit|Audit[^\n]{0,40}credited|credited[^\n]{0,40}Audit|\$149/;
  for (const dir of publicDirs) {
    for (const file of walk(dir)) {
      const src = fs.readFileSync(file, 'utf8');
      assert.ok(!banned.test(src), `${file} still offers the paid Audit`);
    }
  }
  const pricing = fs.readFileSync('src/lib/pricing-global.ts', 'utf8');
  assert.ok(!pricing.includes('audit:'), 'pricing config still carries an audit price');
  assert.ok(!pricing.includes('Audit fee credited'));
});

test('pathway is teardown straight to Sprint, fit gate in teardown', () => {
  const home = fs.readFileSync('src/app/(marketing)/LandingClientWrapper.tsx', 'utf8');
  assert.ok(home.includes('Teardown → Sprint'));
  assert.ok(!home.includes('Teardown → Audit'));
  const bundles = fs.readFileSync('src/components/landing/BundlePricingSection.tsx', 'utf8');
  assert.match(bundles, /free Lead Leak Teardown first: it checks your/);
  const packages = fs.readFileSync('src/components/landing/ProductPackages.tsx', 'utf8');
  assert.ok(!packages.includes("id: 'audit'"));
  assert.ok(packages.includes("id: 'teardown'"));
  assert.ok(packages.includes("id: 'sprint'"));
});
