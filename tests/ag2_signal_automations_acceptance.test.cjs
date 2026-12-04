/**
 * AG-2 — Signal Automations truthfulness acceptance tests
 * (Agentic Platform Plan §2 item 9, §3 AG-2, §6.6: FIX, not retire).
 *
 * Behavioural tests drive the real evaluation service
 * (src/lib/automations/service.ts) with an in-memory fake db — the
 * repo's acceptance style. No live database or network is touched.
 *
 * What is pinned:
 *   1  a rule fires on real data — high recorded intent creates the deal.
 *   2  the deal carries the source lead's recorded value (and currency),
 *      never the old invented five-million-naira figure.
 *   3  high intent with NO recorded value creates no deal at all (and
 *      the skip is audit-logged) — a figure is never invented.
 *   4  an existing OPPORTUNITY deal is not duplicated.
 *   5  low recorded intent marks the lead NURTURE, with an audit trail.
 *   6  the lead RECORD outranks the event payload, in both directions.
 *   7  the event payload is only a fallback when the record has no intent.
 *   8  no intent anywhere → nothing is written.
 *   9  tenant isolation — an event naming another organization writes
 *      nothing: no deal, no status change, no audit row.
 *  10  mid-range intent changes nothing.
 *  11  static wiring — the Inngest shell keeps its id + trigger, routes
 *      through the service, and the invented figure is absent from the
 *      automations sources.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('tsx/cjs');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const { evaluateSignalAutomations } = require('../src/lib/automations/service.ts');

// ---------------------------------------------------------------------------
// In-memory fake db implementing the Prisma surface the service uses
// ---------------------------------------------------------------------------
function makeFakeDb(seed = {}) {
  let seq = 0;
  const nextId = (p) => `${p}_${++seq}`;
  const tables = {
    leads: (seed.leads || []).map((r) => ({ ...r })),
    deals: (seed.deals || []).map((r) => ({ ...r })),
    auditLogs: [],
  };
  const matches = (row, where) =>
    Object.entries(where || {}).every(([k, v]) => row[k] === v);

  return {
    tables,
    lead: {
      findFirst: async ({ where }) => tables.leads.find((r) => matches(r, where)) ?? null,
      update: async ({ where, data }) => {
        const row = tables.leads.find((r) => matches(r, where));
        if (!row) throw new Error('Lead not found');
        Object.assign(row, data);
        return row;
      },
    },
    deal: {
      findFirst: async ({ where }) => tables.deals.find((r) => matches(r, where)) ?? null,
      create: async ({ data }) => {
        const row = { id: nextId('deal'), createdAt: new Date(), ...data };
        tables.deals.push(row);
        return row;
      },
    },
    auditLog: {
      create: async ({ data }) => {
        const row = { id: nextId('audit'), createdAt: new Date(), ...data };
        tables.auditLogs.push(row);
        return row;
      },
    },
  };
}

const ORG = 'org_1';
const hotLead = (overrides = {}) => ({
  id: 'lead_1',
  organizationId: ORG,
  name: 'Adaeze Obi',
  email: 'adaeze@example.com',
  status: 'ENGAGED',
  buyingIntent: 92,
  estimatedValue: 2750000,
  currency: 'NGN',
  ...overrides,
});

// ---------------------------------------------------------------------------
// 1 + 2 — the rule fires on real data; the deal carries the recorded value
// ---------------------------------------------------------------------------
test('1-2. high recorded intent creates a deal carrying the lead record\u2019s value and currency', async () => {
  const db = makeFakeDb({ leads: [hotLead()] });
  const result = await evaluateSignalAutomations(db, {
    leadId: 'lead_1',
    organizationId: ORG,
    buyingIntent: 92,
  });

  assert.equal(result.evaluated, true);
  assert.equal(result.intentSource, 'LEAD_RECORD');
  assert.equal(result.dealCreated, true);
  assert.equal(db.tables.deals.length, 1);
  const deal = db.tables.deals[0];
  assert.equal(deal.amount, 2750000, 'deal amount is the lead\u2019s recorded estimatedValue');
  assert.notEqual(deal.amount, 5000000, 'deal amount is never the old invented figure');
  assert.equal(deal.currency, 'NGN');
  assert.equal(deal.stage, 'OPPORTUNITY');
  assert.equal(deal.organizationId, ORG);
  assert.equal(deal.leadId, 'lead_1');

  const audit = db.tables.auditLogs.find((a) => a.action === 'AUTOMATION_DEAL_CREATED');
  assert.ok(audit, 'deal creation is audit-logged');
  assert.equal(audit.resourceId, deal.id);
  assert.equal(JSON.parse(audit.newState).amount, 2750000);
});

// ---------------------------------------------------------------------------
// 3 — no recorded value → no deal is invented; the skip is audit-logged
// ---------------------------------------------------------------------------
test('3. high intent without a recorded value creates no deal and logs the skip', async () => {
  for (const estimatedValue of [null, 0]) {
    const db = makeFakeDb({ leads: [hotLead({ estimatedValue })] });
    const result = await evaluateSignalAutomations(db, {
      leadId: 'lead_1',
      organizationId: ORG,
      buyingIntent: 92,
    });
    assert.equal(result.dealCreated, false);
    assert.equal(result.dealSkippedNoRecordedValue, true);
    assert.equal(db.tables.deals.length, 0, `no deal written for estimatedValue=${estimatedValue}`);
    const audit = db.tables.auditLogs.find(
      (a) => a.action === 'AUTOMATION_DEAL_SKIPPED_NO_RECORDED_VALUE'
    );
    assert.ok(audit, 'the skip is audit-logged');
    assert.ok(audit.reason && audit.reason.length > 0);
  }
});

// ---------------------------------------------------------------------------
// 4 — no duplicate deals
// ---------------------------------------------------------------------------
test('4. an existing OPPORTUNITY deal for the lead is not duplicated', async () => {
  const db = makeFakeDb({
    leads: [hotLead()],
    deals: [
      { id: 'deal_existing', leadId: 'lead_1', organizationId: ORG, stage: 'OPPORTUNITY', amount: 1000000 },
    ],
  });
  const result = await evaluateSignalAutomations(db, {
    leadId: 'lead_1',
    organizationId: ORG,
    buyingIntent: 92,
  });
  assert.equal(result.dealCreated, false);
  assert.equal(result.dealAlreadyExisted, true);
  assert.equal(db.tables.deals.length, 1);
});

// ---------------------------------------------------------------------------
// 5 — low intent → NURTURE, audit-logged
// ---------------------------------------------------------------------------
test('5. low recorded intent marks the lead NURTURE with an audit trail', async () => {
  const db = makeFakeDb({ leads: [hotLead({ buyingIntent: 12 })] });
  const result = await evaluateSignalAutomations(db, {
    leadId: 'lead_1',
    organizationId: ORG,
    buyingIntent: 12,
  });
  assert.equal(result.nurtured, true);
  assert.equal(db.tables.leads[0].status, 'NURTURE');
  assert.equal(db.tables.deals.length, 0);
  const audit = db.tables.auditLogs.find((a) => a.action === 'AUTOMATION_LEAD_MARKED_NURTURE');
  assert.ok(audit, 'nurture marking is audit-logged');
  assert.equal(JSON.parse(audit.oldState).status, 'ENGAGED');
  assert.equal(JSON.parse(audit.newState).status, 'NURTURE');
});

// ---------------------------------------------------------------------------
// 6 — the record outranks the payload, both directions
// ---------------------------------------------------------------------------
test('6. the lead record\u2019s intent outranks the event payload', async () => {
  // Record says cold, payload claims hot → nurture, no deal.
  const coldDb = makeFakeDb({ leads: [hotLead({ buyingIntent: 10 })] });
  const cold = await evaluateSignalAutomations(coldDb, {
    leadId: 'lead_1',
    organizationId: ORG,
    buyingIntent: 95,
  });
  assert.equal(cold.intent, 10);
  assert.equal(cold.intentSource, 'LEAD_RECORD');
  assert.equal(cold.nurtured, true);
  assert.equal(coldDb.tables.deals.length, 0);

  // Record says hot, payload claims cold → deal, no nurture.
  const hotDb = makeFakeDb({ leads: [hotLead({ buyingIntent: 88 })] });
  const hot = await evaluateSignalAutomations(hotDb, {
    leadId: 'lead_1',
    organizationId: ORG,
    buyingIntent: 5,
  });
  assert.equal(hot.intent, 88);
  assert.equal(hot.dealCreated, true);
  assert.equal(hot.nurtured, false);
  assert.equal(hotDb.tables.leads[0].status, 'ENGAGED');
});

// ---------------------------------------------------------------------------
// 7 — payload is only a fallback
// ---------------------------------------------------------------------------
test('7. event intent is used only when the record carries none', async () => {
  const db = makeFakeDb({
    leads: [hotLead({ buyingIntent: null, estimatedValue: 500000, currency: 'USD' })],
  });
  const result = await evaluateSignalAutomations(db, {
    leadId: 'lead_1',
    organizationId: ORG,
    buyingIntent: 90,
  });
  assert.equal(result.intentSource, 'EVENT_PAYLOAD');
  assert.equal(result.dealCreated, true);
  assert.equal(db.tables.deals[0].amount, 500000);
  assert.equal(db.tables.deals[0].currency, 'USD', 'deal currency follows the lead record');
});

// ---------------------------------------------------------------------------
// 8 — no intent anywhere → nothing written
// ---------------------------------------------------------------------------
test('8. no intent on record or payload evaluates nothing and writes nothing', async () => {
  const db = makeFakeDb({ leads: [hotLead({ buyingIntent: null })] });
  const result = await evaluateSignalAutomations(db, {
    leadId: 'lead_1',
    organizationId: ORG,
    buyingIntent: null,
  });
  assert.equal(result.evaluated, false);
  assert.equal(result.reason, 'NO_INTENT_RECORDED');
  assert.equal(db.tables.deals.length, 0);
  assert.equal(db.tables.auditLogs.length, 0);
  assert.equal(db.tables.leads[0].status, 'ENGAGED');
});

// ---------------------------------------------------------------------------
// 9 — tenant isolation
// ---------------------------------------------------------------------------
test('9. an event naming another organization writes nothing at all', async () => {
  const db = makeFakeDb({ leads: [hotLead()] });
  const result = await evaluateSignalAutomations(db, {
    leadId: 'lead_1',
    organizationId: 'org_other',
    buyingIntent: 92,
  });
  assert.equal(result.evaluated, false);
  assert.equal(result.reason, 'LEAD_NOT_FOUND_IN_ORGANIZATION');
  assert.equal(db.tables.deals.length, 0);
  assert.equal(db.tables.auditLogs.length, 0);
  assert.equal(db.tables.leads[0].status, 'ENGAGED', 'the other tenant\u2019s lead is untouched');
});

// ---------------------------------------------------------------------------
// 10 — mid-range intent is a no-op
// ---------------------------------------------------------------------------
test('10. mid-range intent changes nothing', async () => {
  const db = makeFakeDb({ leads: [hotLead({ buyingIntent: 55 })] });
  const result = await evaluateSignalAutomations(db, {
    leadId: 'lead_1',
    organizationId: ORG,
    buyingIntent: 55,
  });
  assert.equal(result.evaluated, true);
  assert.equal(result.dealCreated, false);
  assert.equal(result.nurtured, false);
  assert.equal(db.tables.deals.length, 0);
  assert.equal(db.tables.leads[0].status, 'ENGAGED');
});

// ---------------------------------------------------------------------------
// 11 — static wiring + the invented figure is gone
// ---------------------------------------------------------------------------
test('11. wiring: same Inngest id and trigger, routed through the service, invented figure absent', () => {
  const engine = read('src/lib/automations/engine.ts');
  const service = read('src/lib/automations/service.ts');
  const inngestRoute = read('src/app/api/inngest/route.ts');

  assert.match(engine, /id: 'execute-automations-engine'/, 'function id unchanged');
  assert.match(engine, /revenue\/signal\.evaluated/, 'trigger event unchanged');
  assert.match(engine, /evaluateSignalAutomations/, 'engine delegates to the evaluation service');
  assert.match(inngestRoute, /executeAutomations/, 'function still registered with Inngest');

  for (const [name, src] of [['engine.ts', engine], ['service.ts', service]]) {
    assert.ok(!src.includes('5000000'), `${name} must not contain the invented figure`);
    assert.ok(!/amount:\s*\d/.test(src), `${name} must not hard-code a deal amount`);
  }
  assert.ok(
    !engine.includes('In a real app, you would fetch'),
    'the mock-era comment admitting rules were never fetched is gone'
  );
  assert.match(service, /estimatedValue/, 'service reads the lead\u2019s recorded value');
});
