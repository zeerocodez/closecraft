const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
require('tsx/cjs');
const {
  DSS_PRODUCTS,
  getDSSProduct,
  payableNGNForProduct,
  splitIntoInstalments,
  DSS_FOUNDING_BUNDLE_NGN,
} = require('../src/lib/dss/products.ts');
const {
  createTuitionPlan,
  reconcileTuitionPlan,
  nextInstalmentForPlan,
  paidKoboForPlan,
  outstandingKoboForPlan,
} = require('../src/lib/dss/tuition-plan.ts');
const {
  grantStarterCredit,
  reserveStarterCredit,
  confirmStarterCredit,
  releaseStarterCredit,
} = require('../src/lib/dss/starter-credit.ts');

test('ladder catalogue: starter, sprint, founding bundle', () => {
  const starter = getDSSProduct('dss-starter');
  assert.equal(starter.priceNGN, 20000);
  const sprint = getDSSProduct('dss-career-sprint');
  assert.equal(sprint.priceNGN, 100000);
  assert.equal(sprint.priceUSD, 149);
  assert.equal(sprint.moneyBackGuaranteeDays, 30);
  assert.deepEqual(sprint.instalmentOptions, [2]);
  const bundle = getDSSProduct('dss-both-routes');
  assert.equal(bundle.priceNGN, 150000);
  assert.equal(payableNGNForProduct(bundle), DSS_FOUNDING_BUNDLE_NGN);
  assert.equal(payableNGNForProduct(bundle), 130000);
  assert.deepEqual(bundle.instalmentOptions, [2, 3]);
  // Ladder coherence: founding bundle stays above the Sprint.
  assert.ok(payableNGNForProduct(bundle) > sprint.priceNGN);
  for (const p of DSS_PRODUCTS) assert.ok(p.priceNGN > 0, p.slug);
});

test('splitIntoInstalments sums exactly, remainder first', () => {
  assert.deepEqual(splitIntoInstalments(13000000, 3), [4333400, 4333300, 4333300]);
  assert.deepEqual(splitIntoInstalments(15000000, 3), [5000000, 5000000, 5000000]);
  assert.deepEqual(splitIntoInstalments(13000000, 2), [6500000, 6500000]);
  assert.deepEqual(splitIntoInstalments(10000000, 2), [5000000, 5000000]);
  assert.deepEqual(splitIntoInstalments(101, 3), [34, 34, 33]);
});

function fakePlanDb() {
  const rows = [];
  return {
    rows,
    dssTuitionPlan: {
      findMany: async () => rows,
      findUnique: async ({ where }) => rows.find((r) => r.id === where.id) || null,
      create: async ({ data }) => {
        const row = { id: `plan-${rows.length + 1}`, balanceReference: null, ...data };
        rows.push(row);
        return row;
      },
      update: async ({ where, data }) => {
        const row = rows.find((r) => r.id === where.id);
        Object.assign(row, data);
        return row;
      },
      updateMany: async () => ({ count: 0 }),
    },
  };
}

test('3-split tuition plan reconciles instalment by instalment', async () => {
  const db = fakePlanDb();
  const amounts = splitIntoInstalments(13000000, 3);
  let plan = await createTuitionPlan(db, {
    learnerEmail: 'Ada@Example.com',
    productSlug: 'dss-both-routes',
    programmeTitle: 'Both Routes',
    orderReference: 'DSS-ORD-1',
    totalPayableKobo: 13000000,
    instalment1Kobo: amounts[0],
    instalment2Kobo: amounts[1],
    instalment3Kobo: amounts[2],
  });
  assert.equal(plan.instalmentCount, 3);
  assert.equal(plan.learnerEmail, 'ada@example.com');
  const paid = new Map();
  const verifier = async (ref) =>
    paid.has(ref)
      ? { status: 'success', amountKobo: paid.get(ref) }
      : { status: 'failed', amountKobo: 0 };
  paid.set('DSS-ORD-1', amounts[0]);
  plan = await reconcileTuitionPlan(db, plan, verifier);
  assert.equal(plan.status, 'ACTIVE_BALANCE_OUTSTANDING');
  assert.deepEqual(nextInstalmentForPlan(plan), { number: 2, amountKobo: amounts[1] });
  assert.equal(paidKoboForPlan(plan), amounts[0]);

  plan.balanceReference = 'DSS-ORD-2';
  paid.set('DSS-ORD-2', amounts[1]);
  plan = await reconcileTuitionPlan(db, plan, verifier);
  assert.equal(plan.status, 'ACTIVE_BALANCE_OUTSTANDING');
  assert.ok(plan.secondPaidAt);
  assert.deepEqual(nextInstalmentForPlan(plan), { number: 3, amountKobo: amounts[2] });
  assert.equal(outstandingKoboForPlan(plan), amounts[2]);

  plan.balanceReference = 'DSS-ORD-3';
  paid.set('DSS-ORD-3', amounts[2]);
  plan = await reconcileTuitionPlan(db, plan, verifier);
  assert.equal(plan.status, 'SETTLED');
  assert.equal(paidKoboForPlan(plan), 13000000);
  assert.equal(nextInstalmentForPlan(plan), null);
});

function fakeCreditDb() {
  const rows = [];
  return {
    rows,
    dssStarterCredit: {
      findFirst: async ({ where }) =>
        rows.find((r) => r.learnerEmail === where.learnerEmail && r.status === where.status) || null,
      findUnique: async ({ where }) =>
        rows.find(
          (r) =>
            (where.sourceOrderReference && r.sourceOrderReference === where.sourceOrderReference) ||
            (where.reservedOrderReference && r.reservedOrderReference === where.reservedOrderReference),
        ) || null,
      create: async ({ data }) => {
        const row = { id: `credit-${rows.length + 1}`, createdAt: new Date(), ...data };
        rows.push(row);
        return row;
      },
      update: async ({ where, data }) => {
        const row = rows.find((r) => r.id === where.id);
        Object.assign(row, data);
        return row;
      },
      updateMany: async ({ where, data }) => {
        const row = rows.find((r) => r.id === where.id && r.status === where.status);
        if (!row) return { count: 0 };
        Object.assign(row, data);
        return { count: 1 };
      },
    },
  };
}

test('starter credit lifecycle: grant, reserve once, confirm, release', async () => {
  const db = fakeCreditDb();
  const granted = await grantStarterCredit(db, {
    learnerEmail: 'Ada@Example.com',
    sourceOrderReference: 'DSS-ORD-S1',
  });
  assert.equal(granted.amountKobo, 2000000);
  assert.equal(granted.status, 'AVAILABLE');
  // Idempotent grant.
  const again = await grantStarterCredit(db, {
    learnerEmail: 'ada@example.com',
    sourceOrderReference: 'DSS-ORD-S1',
  });
  assert.equal(again.id, granted.id);

  // Not eligible for the starter itself / unknown products.
  assert.equal(
    await reserveStarterCredit(db, {
      learnerEmail: 'ada@example.com',
      productSlug: 'dss-starter',
      orderReference: 'DSS-ORD-X',
    }),
    null,
  );

  const reserved = await reserveStarterCredit(db, {
    learnerEmail: 'ada@example.com',
    productSlug: 'dss-career-sprint',
    orderReference: 'DSS-ORD-U1',
  });
  assert.equal(reserved.status, 'RESERVED');
  // Cannot double-spend while reserved.
  assert.equal(
    await reserveStarterCredit(db, {
      learnerEmail: 'ada@example.com',
      productSlug: 'dss-both-routes',
      orderReference: 'DSS-ORD-U2',
    }),
    null,
  );
  // Release on failure makes it spendable again.
  await releaseStarterCredit(db, { orderReference: 'DSS-ORD-U1' });
  const reserved2 = await reserveStarterCredit(db, {
    learnerEmail: 'ada@example.com',
    productSlug: 'dss-both-routes',
    orderReference: 'DSS-ORD-U3',
  });
  assert.ok(reserved2);
  const applied = await confirmStarterCredit(db, { orderReference: 'DSS-ORD-U3' });
  assert.equal(applied.status, 'APPLIED');
  assert.ok(applied.appliedAt);
});

test('checkout honours founding price, credit, instalment counts; no codes', () => {
  const checkout = fs.readFileSync(path.join(ROOT, 'src/app/api/dss/checkout/route.ts'), 'utf8');
  assert.match(checkout, /payableNGNForProduct/);
  assert.match(checkout, /reserveStarterCredit/);
  assert.match(checkout, /splitIntoInstalments\(payableKobo, splitCount\)/);
  assert.ok(!checkout.includes('couponCode'));
  const refund = fs.readFileSync(
    path.join(ROOT, 'src/app/(marketing)/refund-policy/page.tsx'),
    'utf8',
  );
  assert.match(refund, /30-day money-back guarantee/);
  const masterclass = fs.readFileSync(
    path.join(ROOT, 'src/app/dss/masterclass/page.tsx'),
    'utf8',
  );
  assert.match(masterclass, /Free masterclass/);
});
