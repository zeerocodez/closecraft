/**
 * Lead Leak Teardown / Audit in admin (30 Dec 2026).
 * Pure-logic suite over src/lib/audits/leadLeakAudit.ts plus source
 * pins for the admin routes, server-action guards and migration.
 * No live DB needed.
 */
require('tsx/cjs');
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const audit = require('../src/lib/audits/leadLeakAudit.ts');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

function fullScores(value) {
  const scores = {};
  audit.AUDIT_ZONES.forEach((zone, zi) => {
    zone.items.forEach((_, qi) => { scores[`${zi}-${qi}`] = value; });
  });
  return scores;
}
function fullFit() {
  const fit = {};
  audit.FIT_GATE.forEach((_, i) => { fit[String(i)] = true; });
  return fit;
}

describe('lead leak audit — zones and scoring', () => {
  it('has 8 zones, weights sum to 100, 32 items', () => {
    assert.equal(audit.AUDIT_ZONES.length, 8);
    assert.equal(audit.AUDIT_ZONES.reduce((a, z) => a + z.weight, 0), 100);
    assert.equal(audit.TOTAL_ITEMS, 32);
    assert.equal(audit.FIT_GATE.length, 9);
  });

  it('overall is weighted /100 and N/A is excluded, unscored is null', () => {
    assert.equal(audit.overallScore({}), null);
    assert.equal(audit.overallScore(fullScores(2)), 100);
    assert.equal(audit.overallScore(fullScores(0)), 0);
    assert.equal(audit.overallScore(fullScores(1)), 50);
    const mixed = fullScores(2);
    mixed['0-0'] = -1; // N/A must not drag the zone down
    assert.equal(audit.zoneScore(mixed, 0), 1);
    assert.equal(audit.overallScore(mixed), 100);
  });

  it('top leaks are the lowest zones first', () => {
    const scores = fullScores(2);
    audit.AUDIT_ZONES[4].items.forEach((_, qi) => { scores[`4-${qi}`] = 0; });
    audit.AUDIT_ZONES[0].items.forEach((_, qi) => { scores[`0-${qi}`] = 1; });
    const leaks = audit.topLeaks(scores);
    assert.equal(leaks[0].zone, 'Speed to lead');
    assert.equal(leaks[1].zone, 'Offer & ticket');
    assert.equal(leaks.length, 3);
  });
});

describe('lead leak audit — verdict and fit gate', () => {
  it('guarantee is quoted only when every fit-gate item passes', () => {
    const base = { scores: fullScores(1), ticketNgn: 650000,
      adSpendNgn: 150000 };
    const eligible = audit.verdict({ ...base, fitGate: fullFit() });
    assert.equal(eligible.kind, 'SPRINT_ELIGIBLE');
    assert.match(eligible.text, /₦150,000/);
    assert.match(eligible.text, /20 qualified booked calls in 30 days/);

    const oneOpen = fullFit();
    delete oneOpen['7'];
    const notReady = audit.verdict({ ...base, fitGate: oneOpen });
    assert.equal(notReady.kind, 'NOT_SPRINT_READY');
    assert.match(notReady.text, /do not quote the guarantee/);
  });

  it('ticket under ₦100,000 routes away from the guarantee', () => {
    const v = audit.verdict({ scores: fullScores(1), fitGate: {}, ticketNgn: 60000 });
    assert.equal(v.kind, 'TICKET_TOO_LOW');
    assert.match(v.text, /Bundle into a ₦100,000\+ package/);
    // Numeric veto beats ticked checkboxes; missing numbers block too.
    assert.equal(audit.verdict({ scores: fullScores(1), fitGate: fullFit(), ticketNgn: 60000, adSpendNgn: 150000 }).kind, 'TICKET_TOO_LOW');
    assert.equal(audit.verdict({ scores: fullScores(1), fitGate: fullFit(), ticketNgn: 100000, adSpendNgn: 100000 }).kind, 'NOT_SPRINT_READY');
    assert.equal(audit.verdict({ scores: fullScores(1), fitGate: fullFit(), ticketNgn: null, adSpendNgn: null }).kind, 'NOT_SPRINT_READY');
  });

  it('unscored audits get no verdict and bands are honest', () => {
    assert.equal(audit.verdict({ scores: {}, fitGate: fullFit(), ticketNgn: 650000 }).kind, 'UNSCORED');
    assert.match(audit.verdict({ scores: fullScores(2), fitGate: {}, ticketNgn: null }).band, /System mostly works/);
    assert.match(audit.verdict({ scores: fullScores(0), fitGate: {}, ticketNgn: null }).band, /Foundation missing/);
  });

  it('no founding tier anywhere in the domain logic', () => {
    const src = read('src/lib/audits/leadLeakAudit.ts');
    assert.doesNotMatch(src, /195,?000/);
    assert.equal(audit.SPRINT_PRICE_NGN, 150000);
    assert.equal(audit.TICKET_FLOOR_NGN, 150000);
    assert.equal(audit.AD_SPEND_FLOOR_NGN, 150000);
    assert.equal(audit.GUARANTEED_BOOKED_CALLS, 20);
  });
});

describe('lead leak audit — report, funnel, credit', () => {
  it('report carries denominators, evidence, unmeasured stages and credit terms', () => {
    const payload = audit.sanitizeAuditPayload({
      mode: 'AUDIT',
      business: 'Smile Dental, Lekki',
      contact: 'Dr A',
      windowLabel: 'Last 30 days · 112 leads',
      ticketNgn: 650000,
      adSpendNgn: 250000,
      scores: { ...fullScores(1), '4-0': 0 },
      evidence: { '4-0': 'Median first reply 3h 10m from WhatsApp export' },
      fitGate: fullFit(),
      funnel: { Received: 112, Contacted: 90, Replied: 40, Qualified: 18, Booked: 9, Showed: 6, Closed: 2 },
      nextStep: 'Sprint decision Friday',
    });
    const report = audit.buildReport(payload);
    assert.match(report, /LEAD LEAK AUDIT — Smile Dental, Lekki/);
    assert.match(report, /Contacted: 90 \(80% of received 112\)/);
    assert.match(report, /Unmeasured: Delivered — marked, not guessed\./);
    assert.match(report, /Evidence: Median first reply 3h 10m/);
    assert.match(report, /✓ Proven offer already selling/);
    assert.match(report, /credited once toward Sprint\/Pilot\/Setup starting within 30 days/);
    assert.match(report, /Next step: Sprint decision Friday/);
  });

  it('credit: teardown never, audit window runs 30 days from delivery, applied once', () => {
    const deliveredAt = new Date('2026-12-30T10:00:00Z');
    assert.equal(audit.creditState({ mode: 'TEARDOWN', deliveredAt, creditAppliedAt: null }).status, 'NONE');
    assert.equal(audit.creditState({ mode: 'AUDIT', deliveredAt: null, creditAppliedAt: null }).status, 'PENDING_DELIVERY');
    const active = audit.creditState({
      mode: 'AUDIT', deliveredAt, creditAppliedAt: null, now: new Date('2027-01-15T10:00:00Z'),
    });
    assert.equal(active.status, 'ACTIVE');
    assert.equal(active.amountNgn, 50000);
    assert.equal(active.expiresAt.toISOString(), '2027-01-29T10:00:00.000Z');
    assert.equal(audit.creditState({
      mode: 'AUDIT', deliveredAt, creditAppliedAt: null, now: new Date('2027-02-01T10:00:00Z'),
    }).status, 'EXPIRED');
    assert.equal(audit.creditState({
      mode: 'AUDIT', deliveredAt, creditAppliedAt: new Date(), now: new Date('2027-01-15T10:00:00Z'),
    }).status, 'APPLIED');
  });

  it('conversion math shows gross − credit = net, expired converts at gross', () => {
    assert.deepEqual(audit.conversionMath(150000, 'ACTIVE'),
      { grossNgn: 150000, creditNgn: 50000, netNgn: 100000 });
    assert.deepEqual(audit.conversionMath(150000, 'EXPIRED'),
      { grossNgn: 150000, creditNgn: 0, netNgn: 150000 });
    assert.deepEqual(audit.conversionMath(150000, 'APPLIED'),
      { grossNgn: 150000, creditNgn: 0, netNgn: 150000 });
  });
});

describe('lead leak audit — sanitize / standalone import', () => {
  it('imports the standalone checklist JSON shape losslessly', () => {
    const payload = audit.sanitizeAuditPayload({
      meta: { mode: 'AUDIT', biz: 'Clinic X', contact: 'Owner', window: '30d', ticket: '450000', spend: '300000' },
      scores: { '0-0': 2, '0-1': 1, '9-9': 2, '1-0': 7 },
      ev: { '0-0': 'Selling since 2023' },
      fit: { 0: true, 1: true, 2: false },
      funnel: { Received: '112', Booked: '' },
    });
    assert.equal(payload.business, 'Clinic X');
    assert.equal(payload.ticketNgn, 450000);
    assert.equal(payload.adSpendNgn, 300000);
    assert.deepEqual(payload.scores, { '0-0': 2, '0-1': 1 }); // unknown key + off-scale dropped
    assert.equal(payload.evidence['0-0'], 'Selling since 2023');
    assert.deepEqual(payload.fitGate, { 0: true, 1: true });
    assert.equal(payload.funnel.Received, 112);
    assert.equal(payload.funnel.Booked, null);
  });

  it('client-supplied overall/verdict are never trusted', () => {
    const payload = audit.sanitizeAuditPayload({
      business: 'Y', scores: fullScores(0), overallScore: 100, verdictKind: 'SPRINT_ELIGIBLE',
    });
    assert.equal(audit.overallScore(payload.scores), 0);
    assert.equal('overallScore' in payload, false);
  });
});

describe('lead leak audit — admin integration pins', () => {
  it('admin list, workspace and operator redirect exist with role gates', () => {
    const list = read('src/app/(saas)/admin/audits/page.tsx');
    assert.match(list, /SUPER_ADMIN.*OPERATOR|OPERATOR.*SUPER_ADMIN/s);
    assert.match(list, /createAuditAction/);
    assert.match(list, /migration\.sql/); // pre-migration state is explained, not a crash
    const workspace = read('src/app/(saas)/admin/audits/[id]/page.tsx');
    assert.match(workspace, /AuditWorkspaceClient/);
    const operator = read('src/app/(saas)/operator/audits/page.tsx');
    assert.match(operator, /redirect\('\/admin\/audits'\)/);
    const admin = read('src/app/(saas)/admin/page.tsx');
    assert.match(admin, /href="\/admin\/audits"/);
  });

  it('every server action re-checks the operator role and recomputes score/verdict', () => {
    const actions = read('src/app/(saas)/admin/audits/actions.ts');
    const exported = actions.match(/export async function \w+Action/g) || [];
    assert.ok(exported.length >= 6, `expected >=6 actions, got ${exported.length}`);
    const guards = actions.match(/await assertAuditOperator\(\)/g) || [];
    assert.equal(guards.length, exported.length);
    assert.match(actions, /overallScore\(payload\.scores\)/);
    assert.match(actions, /creditAppliedAt/);
    assert.match(actions, /Already converted/);
  });

  it('prisma model and idempotent RLS migration ship together', () => {
    const schema = read('prisma/schema.prisma');
    assert.match(schema, /model LeadLeakAudit \{/);
    const migration = read('prisma/migrations/20261230_lead_leak_audits/migration.sql');
    assert.match(migration, /CREATE TABLE IF NOT EXISTS "LeadLeakAudit"/);
    assert.match(migration, /ENABLE ROW LEVEL SECURITY/);
    assert.doesNotMatch(migration, /DROP TABLE|DELETE FROM/);
  });

  it('workspace is mobile-safe: 44px targets, no founding price', () => {
    const client = read('src/app/(saas)/admin/audits/[id]/AuditWorkspaceClient.tsx');
    assert.match(client, /min-h-11/);
    assert.doesNotMatch(client, /195,?000|founding (price|places|clients)/i);
    assert.match(client, /Mark delivered/);
    assert.match(client, /Convert to Sprint/);
  });
});
