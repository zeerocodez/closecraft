// Pricing redo (30 Dec 2026) must reach every public surface.
// Regression: /pricing software cards hard-coded old ₦15k/35k/75k
// ($19/$49/$99) while homepage bundles showed new prices.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('software cards source NG/US from GLOBAL_PRICING, GB/CA match catalog', () => {
  const section = read('src/components/landing/HomepagePricingSection.tsx');
  assert.match(section, /GLOBAL_PRICING\.saasStarterMonthly/);
  assert.match(section, /GLOBAL_PRICING\.saasGrowthMonthly/);
  assert.match(section, /GLOBAL_PRICING\.saasScaleMonthly/);
  assert.doesNotMatch(section, /NG: 15000|NG: 35000|NG: 75000|US: 19|US: 49|US: 99/);
  const catalog = read('src/lib/billing/catalog.ts');
  for (const [gb, ca] of [[23, 39], [47, 79], [95, 159]]) {
    assert.match(section, new RegExp(`GB: ${gb}, CA: ${ca}`));
    assert.match(catalog, new RegExp(`monthlyPrice: ${gb},`));
    assert.match(catalog, new RegExp(`monthlyPrice: ${ca},`));
  }
  const global = read('src/lib/pricing-global.ts');
  assert.match(global, /saasStarterMonthly: \{ NGN: 25000, USD: 29 \}/);
  assert.match(global, /saasGrowthMonthly: \{ NGN: 50000, USD: 59 \}/);
  assert.match(global, /saasScaleMonthly: \{ NGN: 100000, USD: 119 \}/);
});

test('no old software/ticket/ads-only figures on public surfaces', () => {
  const files = [
    'src/app/(marketing)/terms/page.tsx',
    'src/app/(marketing)/LandingClientWrapper.tsx',
    'src/app/(marketing)/page.tsx',
    'src/app/(marketing)/early-access/EarlyAccessClient.tsx',
    'src/app/(marketing)/services/lead-generation/LeadGenClient.tsx',
    'src/lib/services/catalogue.ts',
  ];
  for (const f of files) {
    const t = read(f);
    assert.doesNotMatch(t, /Starter Workspace \(₦15,000|Growth Workspace \(₦35,000/, f);
    assert.doesNotMatch(t, /ticket (is )?₦100,000|ticket of ₦100,000|ticket ₦100,000\+/, f);
    assert.doesNotMatch(t, /₦50,000 \+ ₦100,000\/month|\$149 \+ \$399/, f);
  }
  assert.match(read('src/app/(marketing)/LandingClientWrapper.tsx'), /ticket is ₦150,000 \/ \$750/);
});
