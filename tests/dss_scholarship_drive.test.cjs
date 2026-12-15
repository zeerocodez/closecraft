const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
require('tsx/cjs');
const {
  scholarshipPriceFor,
  scholarshipSeatState,
  scholarshipEligible,
  awardScholarship,
  reserveScholarship,
  confirmScholarship,
  releaseScholarship,
  scholarshipStepDue,
} = require('../src/lib/dss/scholarship.ts');

test('pricing shape: locked first-cohort payable, full/scholarship/saved side by side', () => {
  const sprint = scholarshipPriceFor('dss-career-sprint');
  assert.equal(sprint.fullTuitionNGN, 150000);
  assert.equal(sprint.scholarshipPayableNGN, 50000);
  assert.equal(sprint.savedNGN, 100000);
  assert.match(sprint.line, /Full tuition ₦150,000 · First-cohort scholarship \(locked rate\): you pay ₦50,000 · You save ₦100,000/);
  assert.deepEqual(sprint.instalments2NGN, [25000, 25000]);

  const route = scholarshipPriceFor('dss-setters-route');
  assert.equal(route.scholarshipPayableNGN, 50000);

  // Bundle: ₦75,000 supersedes founding ₦130,000 for scholarship seats.
  const bundle = scholarshipPriceFor('dss-both-routes');
  assert.equal(bundle.fullTuitionNGN, 250000);
  assert.equal(bundle.scholarshipPayableNGN, 75000);
  assert.equal(bundle.savedNGN, 175000);
  assert.deepEqual(bundle.instalments2NGN, [37500, 37500]);
  assert.deepEqual(bundle.instalments3NGN, [25000, 25000, 25000]);

  // Starter and internship are not scholarship programmes.
  assert.equal(scholarshipEligible('dss-starter'), false);
  assert.equal(scholarshipPriceFor('dss-starter'), null);
  assert.equal(scholarshipPriceFor('dss-live-roleplay-internship'), null);
});

test('seat state: closed/full/open are honest, never fake scarcity', () => {
  assert.equal(scholarshipSeatState({ open: false, totalSeats: 25, awarded: 0 }).state, 'CLOSED');
  assert.equal(scholarshipSeatState({ open: true, totalSeats: 0, awarded: 0 }).state, 'CLOSED');
  const full = scholarshipSeatState({ open: true, totalSeats: 10, awarded: 10 });
  assert.equal(full.state, 'FULL');
  assert.equal(full.remaining, 0);
  const open = scholarshipSeatState({ open: true, totalSeats: 25, awarded: 7 });
  assert.equal(open.state, 'OPEN');
  assert.equal(open.remaining, 18);
  assert.match(open.message, /18 of 25 scholarship seats remain/);
});

function fakeDb({ seats = 2, open = true } = {}) {
  const awards = [];
  let seq = 0;
  const match = (a, where) => Object.entries(where || {}).every(([k, v]) => {
    if (v && typeof v === 'object' && Array.isArray(v.in)) return v.in.includes(a[k]);
    return a[k] === v;
  });
  return {
    awards,
    cohort: {
      findFirst: async () => ({
        id: 'cohort1', organizationId: 'org1', name: 'January 2027 Cohort 1',
        cap: 45, scholarshipSeats: seats, scholarshipOpen: open,
        applicationDeadline: null,
      }),
    },
    dssScholarshipAward: {
      findFirst: async ({ where }) => awards.find((a) => match(a, where)) || null,
      findUnique: async ({ where }) => awards.find((a) => match(a, where)) || null,
      create: async ({ data }) => {
        const row = { id: `award${++seq}`, createdAt: new Date(), ...data };
        awards.push(row);
        return row;
      },
      update: async ({ where, data }) => {
        const row = awards.find((a) => match(a, where));
        Object.assign(row, data);
        return row;
      },
      updateMany: async ({ where, data }) => {
        const row = awards.find((a) => match(a, where));
        if (!row) return { count: 0 };
        Object.assign(row, data);
        return { count: 1 };
      },
      count: async ({ where }) => awards.filter((a) => match(a, where)).length,
    },
  };
}

test('award lifecycle: accept, idempotent, seat cap, reserve/confirm/release', async () => {
  const db = fakeDb({ seats: 1 });
  const first = await awardScholarship(db, {
    learnerEmail: 'Ada@Example.com', learnerName: 'Ada', productSlug: 'dss-career-sprint',
  });
  assert.equal(first.ok, true);
  assert.equal(first.award.status, 'ACCEPTED');
  assert.equal(first.award.fullTuitionNGN, 150000);
  assert.equal(first.award.payableNGN, 50000);

  // Idempotent re-accept.
  const again = await awardScholarship(db, {
    learnerEmail: 'ada@example.com', productSlug: 'dss-career-sprint',
  });
  assert.equal(again.ok, true);
  assert.equal(again.alreadyExisted, true);
  assert.equal(db.awards.length, 1);

  // Seat cap: second learner refused plainly when full.
  const second = await awardScholarship(db, {
    learnerEmail: 'bola@example.com', productSlug: 'dss-career-sprint',
  });
  assert.equal(second.ok, false);
  assert.match(second.error, /All 1 scholarship seats/);

  // Reserve → confirm (redeemed), idempotent.
  const reserved = await reserveScholarship(db, {
    learnerEmail: 'ada@example.com', productSlug: 'dss-career-sprint', orderReference: 'DSS-ORD-1',
  });
  assert.equal(reserved.status, 'RESERVED');
  // Cannot reserve twice.
  assert.equal(await reserveScholarship(db, {
    learnerEmail: 'ada@example.com', productSlug: 'dss-career-sprint', orderReference: 'DSS-ORD-2',
  }), null);
  const confirmed = await confirmScholarship(db, { orderReference: 'DSS-ORD-1' });
  assert.equal(confirmed.status, 'REDEEMED');
  assert.equal((await confirmScholarship(db, { orderReference: 'DSS-ORD-1' })).status, 'REDEEMED');
});

test('release returns award to ACCEPTED after failed payment', async () => {
  const db = fakeDb({ seats: 5 });
  await awardScholarship(db, { learnerEmail: 'c@example.com', productSlug: 'dss-both-routes' });
  await reserveScholarship(db, {
    learnerEmail: 'c@example.com', productSlug: 'dss-both-routes', orderReference: 'DSS-ORD-9',
  });
  const released = await releaseScholarship(db, { orderReference: 'DSS-ORD-9' });
  assert.equal(released.status, 'ACCEPTED');
  assert.equal(released.orderReference, null);
});

test('closed drive refuses awards; ineligible programme refused', async () => {
  const closed = fakeDb({ seats: 10, open: false });
  const r = await awardScholarship(closed, {
    learnerEmail: 'd@example.com', productSlug: 'dss-career-sprint',
  });
  assert.equal(r.ok, false);
  const open = fakeDb({ seats: 10 });
  const bad = await awardScholarship(open, {
    learnerEmail: 'd@example.com', productSlug: 'dss-starter',
  });
  assert.equal(bad.ok, false);
});

test('email sequence steps by enquiry age', () => {
  const now = new Date('2026-12-20T09:00:00Z');
  assert.equal(scholarshipStepDue(new Date('2026-12-20T08:00:00Z'), now), 'ANNOUNCE');
  assert.equal(scholarshipStepDue(new Date('2026-12-17T09:00:00Z'), now), 'VALUE');
  assert.equal(scholarshipStepDue(new Date('2026-12-14T09:00:00Z'), now), 'OBJECTION');
  assert.equal(scholarshipStepDue(new Date('2026-12-10T09:00:00Z'), now), 'SEATS');
});

test('wiring: checkout, webhook, landing, templates carry full+scholarship+saved', () => {
  const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
  const checkout = read('src/app/api/dss/checkout/route.ts');
  assert.match(checkout, /reserveScholarship/);
  assert.match(checkout, /First-cohort scholarship \(locked rate\) — full tuition/);
  // Starter credit does not stack on a scholarship.
  assert.match(checkout, /if \(!scholarshipAwardId && productSlug !== DSS_STARTER_SLUG\)/);
  const webhook = read('src/app/api/webhooks/paystack/route.ts');
  assert.match(webhook, /confirmScholarship/);
  assert.match(webhook, /releaseScholarship/);
  assert.match(webhook, /SCHOLARSHIP_50/);
  const landing = read('src/app/dss/scholarship/page.tsx');
  assert.match(landing, /Full tuition/);
  assert.match(landing, /You save/);
  assert.match(landing, /no school can guarantee/i);
  const templates = read('src/lib/email/templates/dss.ts');
  for (const id of ['DSS-22', 'DSS-23', 'DSS-24', 'DSS-25']) {
    assert.match(templates, new RegExp(`'${id}'`));
  }
  const catalogue = read('src/app/dss/DSSLandingClient.tsx');
  assert.match(catalogue, /First-cohort scholarship/);
});
