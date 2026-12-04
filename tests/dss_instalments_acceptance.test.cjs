/**
 * DSS instalments acceptance (approved schedule: Emmanuel, 4 Dec 2026 —
 * every DSS programme fee may be split into 2 equal instalments).
 *
 * Behavioural tests run the real tuition-plan service and products data
 * against a fake db and stub Paystack verifiers; no live database or
 * network is required. Static pins cover the wiring: checkout offers the
 * plan and charges instalment 1, the pay-balance route is
 * session-owned and charges exactly instalment 2, the dashboard renders
 * the reconciled plan, and the billing boundary holds (no Enrollment
 * writes, no webhook/Inngest changes from this feature).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('tsx/cjs');

const { DSS_PRODUCTS, getDSSProduct, splitIntoTwoInstalments } = require('../src/lib/dss/products.ts');
const {
  createTuitionPlan,
  reconcileTuitionPlan,
  listTuitionPlansForLearner,
  attachBalanceReference,
  paidKoboForPlan,
  outstandingKoboForPlan,
  TuitionPlanError,
} = require('../src/lib/dss/tuition-plan.ts');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

// ---------------------------------------------------------------------------
// Fake db
// ---------------------------------------------------------------------------
function matches(row, where = {}) {
  return Object.entries(where).every(([k, v]) => row[k] === v);
}

function makeFakeDb() {
  const rows = [];
  let seq = 0;
  return {
    rows,
    dssTuitionPlan: {
      async findMany({ where } = {}) {
        return rows
          .filter((r) => matches(r, where))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      },
      async findUnique({ where }) {
        return (
          rows.find(
            (r) =>
              (where.id && r.id === where.id) ||
              (where.orderReference && r.orderReference === where.orderReference),
          ) || null
        );
      },
      async create({ data }) {
        const row = {
          id: `plan_${++seq}`,
          balanceReference: null,
          firstPaidAt: null,
          settledAt: null,
          discountCode: null,
          learnerName: null,
          createdAt: new Date(Date.now() + seq * 1000),
          updatedAt: new Date(),
          ...data,
        };
        rows.push(row);
        return row;
      },
      async update({ where, data }) {
        const row = rows.find((r) => r.id === where.id);
        assert.ok(row, 'update target exists');
        Object.assign(row, data);
        return row;
      },
      async updateMany({ where, data }) {
        let count = 0;
        for (const r of rows) {
          if (matches(r, where)) {
            Object.assign(r, data);
            count++;
          }
        }
        return { count };
      },
    },
  };
}

const ROUTE_INPUT = {
  learnerEmail: 'Adaeze@Example.com',
  learnerName: 'Adaeze Learner',
  productSlug: 'dss-setters-route',
  programmeTitle: 'Setters Route',
  orderReference: 'DSS-ORD-1001',
  totalPayableKobo: 10000000,
  instalment1Kobo: 5000000,
  instalment2Kobo: 5000000,
  discountCode: null,
};

const successVerifier = (amountByReference) => async (reference) => {
  const amount = amountByReference[reference];
  return amount ? { status: 'success', amountKobo: amount } : null;
};

// ---------------------------------------------------------------------------
// Products data: the approved schedule
// ---------------------------------------------------------------------------
test('products data carries the approved 2-instalment schedule for every product', () => {
  for (const product of DSS_PRODUCTS) {
    assert.equal(product.instalmentPlan.count, 2, `${product.slug} splits into 2`);
    assert.equal(
      product.instalmentPlan.perInstalmentNGN * 2,
      product.priceNGN,
      `${product.slug} instalments sum to the full fee`,
    );
    assert.equal(
      product.instalmentPlan.perInstalmentKobo * 2,
      product.priceKobo,
      `${product.slug} instalment kobo sums to the full fee kobo`,
    );
  }
  assert.equal(getDSSProduct('dss-setters-route').instalmentPlan.perInstalmentNGN, 50000);
  assert.equal(getDSSProduct('dss-closers-route').instalmentPlan.perInstalmentNGN, 50000);
  assert.equal(getDSSProduct('dss-live-roleplay-internship').instalmentPlan.perInstalmentNGN, 50000);
  assert.equal(getDSSProduct('dss-both-routes').instalmentPlan.perInstalmentNGN, 75000);
});

test('splitIntoTwoInstalments splits payables into two equal halves that always sum exactly', () => {
  assert.deepEqual(splitIntoTwoInstalments(10000000), { firstKobo: 5000000, secondKobo: 5000000 });
  assert.deepEqual(splitIntoTwoInstalments(15000000), { firstKobo: 7500000, secondKobo: 7500000 });
  // Early-bird discounted fees split the same way.
  assert.deepEqual(splitIntoTwoInstalments(5000000), { firstKobo: 2500000, secondKobo: 2500000 });
  assert.deepEqual(splitIntoTwoInstalments(7500000), { firstKobo: 3750000, secondKobo: 3750000 });
  // Odd kobo: first absorbs the remainder, sum stays exact.
  const odd = splitIntoTwoInstalments(101);
  assert.equal(odd.firstKobo + odd.secondKobo, 101);
});

// ---------------------------------------------------------------------------
// Plan creation
// ---------------------------------------------------------------------------
test('createTuitionPlan records the plan against the normalized learner email', async () => {
  const db = makeFakeDb();
  const plan = await createTuitionPlan(db, ROUTE_INPUT);
  assert.equal(plan.learnerEmail, 'adaeze@example.com');
  assert.equal(plan.status, 'AWAITING_FIRST_PAYMENT');
  assert.equal(plan.totalPayableKobo, 10000000);
  assert.equal(plan.instalment1Kobo, 5000000);
  assert.equal(plan.instalment2Kobo, 5000000);
  assert.equal(plan.balanceReference, null);
});

test('createTuitionPlan supersedes an earlier unpaid plan for the same learner and programme', async () => {
  const db = makeFakeDb();
  const first = await createTuitionPlan(db, ROUTE_INPUT);
  const second = await createTuitionPlan(db, { ...ROUTE_INPUT, orderReference: 'DSS-ORD-1002' });
  assert.equal(first.status, 'SUPERSEDED');
  assert.equal(second.status, 'AWAITING_FIRST_PAYMENT');
  // A plan that already received a payment is never superseded.
  const third = await createTuitionPlan(db, {
    ...ROUTE_INPUT,
    orderReference: 'DSS-ORD-1003',
    productSlug: 'dss-closers-route',
  });
  await reconcileTuitionPlan(db, third, successVerifier({ 'DSS-ORD-1003': 5000000 }));
  assert.equal(third.status, 'ACTIVE_BALANCE_OUTSTANDING');
  await createTuitionPlan(db, { ...ROUTE_INPUT, orderReference: 'DSS-ORD-1004', productSlug: 'dss-closers-route' });
  assert.equal(third.status, 'ACTIVE_BALANCE_OUTSTANDING');
});

test('createTuitionPlan rejects instalments that do not sum to the payable total', async () => {
  const db = makeFakeDb();
  await assert.rejects(
    () => createTuitionPlan(db, { ...ROUTE_INPUT, instalment2Kobo: 4000000 }),
    (err) => err instanceof TuitionPlanError && err.code === 'VALIDATION',
  );
  await assert.rejects(
    () => createTuitionPlan(db, { ...ROUTE_INPUT, learnerEmail: 'not-an-email' }),
    (err) => err instanceof TuitionPlanError && err.code === 'VALIDATION',
  );
  assert.equal(db.rows.length, 0, 'no plan row is written for invalid input');
});

// ---------------------------------------------------------------------------
// Reconciliation against provider-verified payments
// ---------------------------------------------------------------------------
test('reconcile activates the plan only on a verified first instalment of the exact amount', async () => {
  const db = makeFakeDb();
  const plan = await createTuitionPlan(db, ROUTE_INPUT);

  // Unverifiable (provider unreachable / not configured): no movement.
  let result = await reconcileTuitionPlan(db, plan, async () => null);
  assert.equal(result.status, 'AWAITING_FIRST_PAYMENT');

  // Verified but wrong amount: never partially credited.
  result = await reconcileTuitionPlan(db, plan, async () => ({ status: 'success', amountKobo: 4000000 }));
  assert.equal(result.status, 'AWAITING_FIRST_PAYMENT');
  assert.equal(result.firstPaidAt, null);

  // Verified failure: no movement.
  result = await reconcileTuitionPlan(db, plan, async () => ({ status: 'failed', amountKobo: 5000000 }));
  assert.equal(result.status, 'AWAITING_FIRST_PAYMENT');

  // Verified success at the exact instalment amount: enrolment activates
  // with the balance outstanding.
  result = await reconcileTuitionPlan(db, plan, successVerifier({ 'DSS-ORD-1001': 5000000 }));
  assert.equal(result.status, 'ACTIVE_BALANCE_OUTSTANDING');
  assert.ok(result.firstPaidAt instanceof Date);
  assert.equal(paidKoboForPlan(result), 5000000);
  assert.equal(outstandingKoboForPlan(result), 5000000);
});

test('reconcile settles the plan on a verified balance payment and then never moves again', async () => {
  const db = makeFakeDb();
  const plan = await createTuitionPlan(db, ROUTE_INPUT);
  await reconcileTuitionPlan(db, plan, successVerifier({ 'DSS-ORD-1001': 5000000 }));
  await attachBalanceReference(db, plan.id, 'DSS-ORD-2001');

  let result = await reconcileTuitionPlan(
    db,
    plan,
    successVerifier({ 'DSS-ORD-1001': 5000000, 'DSS-ORD-2001': 5000000 }),
  );
  assert.equal(result.status, 'SETTLED');
  assert.ok(result.settledAt instanceof Date);
  assert.equal(paidKoboForPlan(result), 10000000);
  assert.equal(outstandingKoboForPlan(result), 0);

  // Terminal: further reconciliation is a no-op and never calls the verifier.
  let calls = 0;
  result = await reconcileTuitionPlan(db, result, async () => {
    calls++;
    return { status: 'success', amountKobo: 1 };
  });
  assert.equal(result.status, 'SETTLED');
  assert.equal(calls, 0);
});

test('attachBalanceReference refuses plans without a verified first instalment', async () => {
  const db = makeFakeDb();
  const plan = await createTuitionPlan(db, ROUTE_INPUT);
  await assert.rejects(
    () => attachBalanceReference(db, plan.id, 'DSS-ORD-2001'),
    (err) => err instanceof TuitionPlanError && err.code === 'PLAN_NOT_PAYABLE',
  );
  await assert.rejects(
    () => attachBalanceReference(db, 'missing-id', 'DSS-ORD-2001'),
    (err) => err instanceof TuitionPlanError && err.code === 'PLAN_NOT_FOUND',
  );
});

test('listTuitionPlansForLearner reconciles and returns only the learner’s plans', async () => {
  const db = makeFakeDb();
  await createTuitionPlan(db, ROUTE_INPUT);
  await createTuitionPlan(db, { ...ROUTE_INPUT, learnerEmail: 'other@example.com', orderReference: 'DSS-ORD-3001' });
  const plans = await listTuitionPlansForLearner(
    db,
    'ADAEZE@example.com',
    successVerifier({ 'DSS-ORD-1001': 5000000 }),
  );
  assert.equal(plans.length, 1);
  assert.equal(plans[0].status, 'ACTIVE_BALANCE_OUTSTANDING');
});

// ---------------------------------------------------------------------------
// Wiring pins
// ---------------------------------------------------------------------------
test('checkout offers instalments, records the plan first, and charges instalment 1', () => {
  const src = read('src/app/api/dss/checkout/route.ts');
  assert.ok(src.includes("paymentPlan"), 'checkout reads the paymentPlan choice');
  assert.ok(src.includes('splitIntoTwoInstalments(payableKobo)'), 'checkout splits the payable amount');
  assert.ok(src.includes('createTuitionPlan'), 'checkout records a tuition plan');
  assert.ok(
    src.indexOf('createTuitionPlan') < src.indexOf('api.paystack.co/transaction/initialize'),
    'the plan record is created before payment is initialized',
  );
  assert.ok(src.includes('amount: chargeKobo'), 'Paystack is charged the computed charge amount');
  assert.ok(
    src.includes('const chargeKobo = instalmentSplit ? instalmentSplit.firstKobo : payableKobo'),
    'full payment still charges the whole payable; instalments charge instalment 1',
  );
  assert.ok(src.includes("paymentPlan: instalmentSplit ? 'INSTALMENTS_2' : 'FULL'"));
  assert.ok(src.includes('dueTodayKobo') && src.includes('balanceKobo'), 'summary exposes the split');
});

test('pay-balance route is session-owned, reconciles first, and charges exactly instalment 2', () => {
  const src = read('src/app/api/dss/tuition/pay-balance/route.ts');
  assert.ok(src.includes("from '@/lib/auth'"), 'route uses the platform session');
  assert.ok(src.includes('plan.learnerEmail !== sessionEmail'), 'ownership is enforced from the session');
  assert.ok(
    src.indexOf('await reconcileTuitionPlan') < src.indexOf('await attachBalanceReference'),
    'an already-paid balance settles before any new charge is initialized',
  );
  assert.ok(src.includes('amount: plan.instalment2Kobo'), 'charges exactly the recorded balance');
  assert.ok(src.includes("instalmentNumber: 2"), 'metadata marks the balance instalment');
});

test('student dashboard renders the reconciled tuition plan with the pay-balance action', () => {
  const page = read('src/app/dss/(trainee)/dashboard/page.tsx');
  assert.ok(page.includes('listTuitionPlansForLearner'), 'dashboard loads reconciled plans');
  assert.ok(page.includes('verifyPaystackTransaction'), 'dashboard reconciles against Paystack');
  assert.ok(page.includes('<TuitionPlanCard'), 'dashboard renders the tuition card');
  const card = read('src/app/dss/(trainee)/dashboard/TuitionPlanCard.tsx');
  assert.ok(card.includes('Balance Outstanding'), 'card names the outstanding balance state');
  assert.ok(card.includes('paidKoboForPlan') && card.includes('outstandingKoboForPlan'));
  assert.ok(card.includes('<PayBalanceButton'), 'card carries the working pay-balance action');
  const button = read('src/app/dss/(trainee)/dashboard/PayBalanceButton.tsx');
  assert.ok(button.includes("fetch('/api/dss/tuition/pay-balance'"), 'button calls the pay-balance route');
});

test('landing publishes instalments only in the exact form checkout honours', () => {
  const src = read('src/app/dss/DSSLandingClient.tsx');
  assert.ok(src.includes('paymentPlan: paymentPlanChoice'), 'modal sends the chosen plan to checkout');
  assert.ok(src.includes('2 instalments'), 'modal offers the 2-instalment choice');
  assert.ok(src.includes('Due today — instalment 1 of 2'), 'modal shows the exact instalment split');
  assert.ok(src.includes('Balance — instalment 2 of 2'));
  assert.ok(
    src.includes('prod.instalmentPlan.perInstalmentNGN'),
    'programme cards render instalments from the products data',
  );
  assert.ok(src.includes('Instalments (regular fee):'), 'card instalments are labelled against the regular fee');
  assert.ok(src.includes('Can I pay in instalments?'), 'FAQ explains the approved schedule');
  assert.ok(src.includes('₦50,000 + ₦50,000'), 'FAQ states the route split exactly');
  assert.ok(src.includes('₦75,000 + ₦75,000'), 'FAQ states the bundle split exactly');
  assert.ok(
    src.includes('Your enrolment activates when the first instalment is confirmed.'),
    'modal states the activation rule honestly',
  );
});

test('billing boundary: the tuition layer never writes enrolments or touches billing truth', () => {
  const service = read('src/lib/dss/tuition-plan.ts');
  assert.ok(!service.includes('enrollment.create'), 'tuition service writes no Enrollment rows');
  assert.ok(!service.includes('inngest'), 'tuition service emits no billing events');
  assert.ok(!service.includes('confirmDiscountRedemption'), 'discount redemption stays with the webhook');
  const payBalance = read('src/app/api/dss/tuition/pay-balance/route.ts');
  assert.ok(!payBalance.includes('enrollment.create'), 'pay-balance writes no Enrollment rows');
  const schema = read('prisma/schema.prisma');
  assert.ok(schema.includes('model DssTuitionPlan'), 'schema carries the tuition plan table');
  const migration = read('prisma/migrations/20261204_dss_tuition_plan/migration.sql');
  assert.ok(migration.includes('CREATE TABLE IF NOT EXISTS "DssTuitionPlan"'), 'additive migration ships with the schema');
});
