const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

test('Premium DFY truth on deeper pages (29 Dec 2026)', async (t) => {
  const leadGen = read('src/app/(marketing)/services/lead-generation/LeadGenClient.tsx');
  const catalogue = read('src/lib/services/catalogue.ts');
  const early = read('src/app/(marketing)/early-access/EarlyAccessClient.tsx');
  const about = read('src/app/(marketing)/about/AboutClient.tsx');
  const affiliate = read('src/app/dss/affiliate/page.tsx');
  const affiliateDash = read('src/app/dss/affiliate/dashboard/page.tsx');
  const partnerDash = read('src/app/(marketing)/affiliate/dashboard/AffiliateDashboardClient.tsx');

  await t.test('no cheap bundled sponsored packages anywhere', () => {
    for (const [name, src] of Object.entries({ leadGen, catalogue, partnerDash })) {
      assert.doesNotMatch(src, /₦19,000|₦2,000 daily|ad spend included in the fee|Sponsored Ads Starter|SPONSORED ADS PACKAGES/, name);
    }
    assert.match(leadGen, /₦75,000/);
    assert.match(leadGen, /₦150,000/);
    assert.match(leadGen, /₦150,000/);
    assert.match(leadGen, /never hold client ad money/);
    assert.match(catalogue, /30-Day Qualified Pipeline Sprint \(Done For You\)/);
  });

  await t.test('no invented proof', () => {
    assert.doesNotMatch(leadGen, /Closecraft helps us handle what happens/);
    assert.doesNotMatch(about, /thousands of customer conversations|60–70%/);
    assert.doesNotMatch(early, /lose 60%|drops by over 80%/);
    assert.doesNotMatch(affiliate, /Kelechi Anya|Tolani Adeleke|David Oladipo|Nigeria’s #1|₦28,000/);
    assert.match(affiliate, /No Invented Partner Stories/);
    assert.match(affiliate, /no graduate outcomes/);
  });

  await t.test('no supplied closers/setters or graduate claims', () => {
    assert.match(leadGen, /We do not supply a bench of closers or appointment setters/);
    assert.match(early, /We do not supply a bench of closers or setters/);
    assert.match(about, /graduate placement is future and conditional only/);
    assert.match(affiliate, /there are no DSS graduates yet/);
    assert.doesNotMatch(affiliateDash, /₦100k|land high-paying/);
  });

  await t.test('affiliate commission maths matches code (35% of amount paid)', () => {
    assert.match(affiliate, /35% of the amount actually paid/);
    assert.match(affiliate, /₦17,500 on a ₦50,000/);
    assert.match(affiliate, /const commissionPerSale = 52500/);
  });
});
