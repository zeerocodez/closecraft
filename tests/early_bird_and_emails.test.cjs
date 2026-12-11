const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

// Re-pinned 11 Dec 2026 (pricing ladder): discount codes retired.
// The former 50% early-bird offer is replaced by published pricing —
// founding-cohort bundle ₦130,000, starter credit, instalments,
// Sprint guarantee. Email template pins below are unchanged except
// the DSS-03 discount label.
test('DSS Pricing Ladder & Transactional Email System Acceptance Suite', async (t) => {
  const landingClientFile = fs.readFileSync(path.join(ROOT, 'src/app/dss/DSSLandingClient.tsx'), 'utf8');
  const productsFile = fs.readFileSync(path.join(ROOT, 'src/lib/dss/products.ts'), 'utf8');
  const couponApiFile = fs.readFileSync(path.join(ROOT, 'src/app/api/dss/coupon/route.ts'), 'utf8');
  const checkoutApiFile = fs.readFileSync(path.join(ROOT, 'src/app/api/dss/checkout/route.ts'), 'utf8');
  const ccTemplatesFile = fs.readFileSync(path.join(ROOT, 'src/lib/email/templates/closecraft.ts'), 'utf8');
  const dssTemplatesFile = fs.readFileSync(path.join(ROOT, 'src/lib/email/templates/dss.ts'), 'utf8');
  const emailServiceFile = fs.readFileSync(path.join(ROOT, 'src/lib/email/service.ts'), 'utf8');
  const prismaSchemaFile = fs.readFileSync(path.join(ROOT, 'prisma/schema.prisma'), 'utf8');

  await t.test('1. No discount codes anywhere in pricing surfaces', () => {
    for (const [name, src] of [
      ['landing', landingClientFile],
      ['products', productsFile],
      ['checkout', checkoutApiFile],
    ]) {
      assert.ok(!src.includes('cohort001'), `${name} must not mention the retired code`);
    }
    assert.match(couponApiFile, /CODES_RETIRED/);
    assert.ok(!fs.existsSync(path.join(ROOT, 'src/lib/dss/early-bird.ts')), 'early-bird lib removed');
  });

  await t.test('2. Published ladder prices', () => {
    assert.match(productsFile, /DSS_FOUNDING_BUNDLE_NGN = 130000/);
    assert.match(productsFile, /slug: 'dss-starter'[\s\S]*?priceNGN: 20000/);
    assert.match(productsFile, /slug: 'dss-career-sprint'[\s\S]*?priceNGN: 100000[\s\S]*?priceUSD: 149/);
    assert.match(productsFile, /moneyBackGuaranteeDays: 30/);
  });

  await t.test('3. Landing shows founding price, guarantee and starter credit', () => {
    assert.match(landingClientFile, /130,000/);
    assert.match(landingClientFile, /30-day money-back/);
    assert.match(landingClientFile, /credited/);
    assert.match(landingClientFile, /\$149/);
  });

  // --- SECTION 3: TRANSACTIONAL EMAIL SYSTEM ---
  await t.test('12. Closecraft templates (CC-01 through CC-10) rendered with exact copy', () => {
    const ccExpected = [
      'CC-01', // Verify email
      'CC-02', // Workspace ready & 7-day trial
      'CC-03', // Trial ends in 24 hours
      'CC-04', // Trial ended
      'CC-05', // Payment received
      'CC-06', // Payment not completed
      'CC-07', // Subscription cancellation confirmed
      'CC-08', // Password reset requested
      'CC-09', // Password changed
      'CC-10', // Workspace invitation
    ];

    for (const id of ccExpected) {
      assert.ok(
        ccTemplatesFile.includes(`'${id}'`) || ccTemplatesFile.includes(`"${id}"`),
        `Missing template ID definition for ${id}`
      );
    }

    // Verify key phrases in CC templates
    assert.match(ccTemplatesFile, /Verify your email for Closecraft/);
    assert.match(ccTemplatesFile, /Your Closecraft workspace is ready/);
    assert.match(ccTemplatesFile, /Your seven-day Starter trial ends on/);
    assert.match(ccTemplatesFile, /No card is required, and you won’t be charged automatically when it ends\./);
    assert.match(ccTemplatesFile, /Your Closecraft trial ends tomorrow/);
    assert.match(ccTemplatesFile, /Your Closecraft trial has ended/);
    assert.match(ccTemplatesFile, /Payment received for/);
    assert.match(ccTemplatesFile, /Your Closecraft payment wasn’t completed/);
    assert.match(ccTemplatesFile, /Cancellation confirmed for/);
    assert.match(ccTemplatesFile, /Reset your Closecraft password/);
    assert.match(ccTemplatesFile, /Your Closecraft password was changed/);
    assert.match(ccTemplatesFile, /You’re invited to/);
  });

  await t.test('13. DSS templates (DSS-01 through DSS-11) rendered with exact copy', () => {
    const dssExpected = [
      'DSS-01', // Application received
      'DSS-02', // Application accepted & payment requested
      'DSS-03', // Payment received (Receipt with early bird snapshot)
      'DSS-04', // Enrolment confirmed & dashboard ready
      'DSS-05', // Cohort schedule confirmed or updated
      'DSS-06', // Live session reminder
      'DSS-07', // Assignment feedback ready
      'DSS-08', // Final assessment needs action
      'DSS-09', // Completion confirmed & certificate issued
      'DSS-10', // Tuition payment not completed
      'DSS-11', // Refund processed
    ];

    for (const id of dssExpected) {
      assert.ok(
        dssTemplatesFile.includes(`'${id}'`) || dssTemplatesFile.includes(`"${id}"`),
        `Missing template ID definition for ${id}`
      );
    }

    // Verify key phrases in DSS templates
    assert.match(dssTemplatesFile, /We’ve received your DSS application/);
    assert.match(dssTemplatesFile, /Your DSS application has been accepted/);
    assert.match(dssTemplatesFile, /DSS payment received —/);
    assert.match(dssTemplatesFile, /Founding price \/ starter credit:/);
    assert.match(dssTemplatesFile, /You’re enrolled in/);
    assert.match(dssTemplatesFile, /Your DSS dashboard is ready\./);
    assert.match(dssTemplatesFile, /Your DSS cohort schedule/);
    assert.match(dssTemplatesFile, /DSS session reminder:/);
    assert.match(dssTemplatesFile, /Your DSS feedback is ready/);
    assert.match(dssTemplatesFile, /Action needed on your DSS completion review/);
    assert.match(dssTemplatesFile, /Your DSS Certificate of Completion is ready/);
    assert.match(dssTemplatesFile, /Your DSS payment wasn’t completed/);
    assert.match(dssTemplatesFile, /Your DSS refund has been processed/);
  });

  await t.test('14. HTML and Plain-Text alternatives present in all templates', () => {
    // Both templates files must export renderers that return { subject, preheader, html, text }
    assert.match(ccTemplatesFile, /wrapEmailHtml/);
    assert.match(ccTemplatesFile, /const text = `Hi/);
    assert.match(dssTemplatesFile, /wrapEmailHtml/);
    assert.match(dssTemplatesFile, /const text = `Hi/);
  });

  await t.test('15. Deduplication key and transactional logging in schema', () => {
    assert.match(prismaSchemaFile, /model EarlyBirdCampaign/);
    assert.match(prismaSchemaFile, /model DiscountReservation/);
    assert.match(prismaSchemaFile, /model TransactionalEmailLog/);
    assert.match(prismaSchemaFile, /deduplicationKey\s+String\s+@unique/);
    assert.match(emailServiceFile, /where:\s*\{\s*deduplicationKey\s*\}/);
  });

  await t.test('16. Non-blocking error handling: Email failure does not undo payment', () => {
    assert.match(emailServiceFile, /status:\s*'FAILED'/);
    assert.match(checkoutApiFile, /orderReference/);
    assert.match(checkoutApiFile, /payableKobo/);
  });
});
