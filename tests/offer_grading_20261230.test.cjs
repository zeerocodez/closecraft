const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
require('tsx/cjs');
const og = require('../src/lib/audits/offerGrading.ts');
const audit = require('../src/lib/audits/leadLeakAudit.ts');

const strong = og.sanitizeOffer({
  buyer: 'Lagos clinic owners', pain: 'empty appointment books',
  outcome: '20 booked patient calls', timeframe: '30 days',
  proof: '14 paying clinics, 4.8-star reviews', difference: 'named human responder, not a bot',
  riskReversal: 'deposit only, balance on first booked calls',
  priceNgn: 200000, marginPct: 60,
  scores: Object.fromEntries(og.OFFER_CRITERIA.map((c) => [c.key, 2])),
});
const weak = og.sanitizeOffer({
  buyer: 'everybody', priceNgn: 30000, marginPct: 50,
  scores: Object.fromEntries(og.OFFER_CRITERIA.map((c) => [c.key, 0])),
});

test('criteria weights sum to 100', () => {
  assert.strictEqual(og.OFFER_CRITERIA.reduce((a, c) => a + c.weight, 0), 100);
  assert.strictEqual(og.OFFER_CRITERIA.length, 8);
});

test('grades: strong=A, weak=D, unscored named', () => {
  assert.strictEqual(og.offerGrade(strong).grade, 'A');
  assert.strictEqual(og.offerGrade(weak).grade, 'D');
  assert.strictEqual(og.offerGrade(og.EMPTY_OFFER).grade, 'UNSCORED');
});

test('redo uses entered facts, names gaps, invents nothing', () => {
  const r = og.redoOffer(strong, 'CloseCraft HQ');
  assert.match(r.statement, /Lagos clinic owners/);
  assert.match(r.statement, /20 booked patient calls in 30 days/);
  assert.strictEqual(r.gaps.length, 0);
  const w = og.redoOffer(weak, 'Shop');
  assert.match(w.statement, /\[GAP:/);
  assert.match(w.statement, /bundle 5 units/);
  assert.ok(w.gaps.length >= 3);
});

test('economics: sales to recover Sprint cash + bundle units', () => {
  const e = og.offerEconomics(weak);
  assert.strictEqual(e.contributionPerSale, 15000);
  assert.strictEqual(e.salesToRecover, 20);
  assert.strictEqual(e.bundleUnits, 5);
  assert.strictEqual(e.meetsTicketFloor, false);
  assert.strictEqual(og.offerEconomics(strong).meetsTicketFloor, true);
});

test('C/D offer blocks Sprint guarantee in audit verdict', () => {
  const payload = audit.sanitizeAuditPayload({
    business: 'X', ticketNgn: 200000, adSpendNgn: 150000,
    scores: { '0-0': 2 }, offer: weak,
    fitGate: Object.fromEntries(audit.FIT_GATE.map((_, i) => [String(i), true])),
  });
  const v = audit.verdict(payload);
  assert.strictEqual(v.kind, 'NOT_SPRINT_READY');
  assert.match(v.text, /OFFER GRADE D/);
  const ok = audit.sanitizeAuditPayload({
    business: 'X', ticketNgn: 200000, adSpendNgn: 150000,
    scores: { '0-0': 2 }, offer: strong,
    fitGate: Object.fromEntries(audit.FIT_GATE.map((_, i) => [String(i), true])),
  });
  assert.strictEqual(audit.verdict(ok).kind, 'SPRINT_ELIGIBLE');
});

test('report carries offer grade, maths, redo and fix order', () => {
  const payload = audit.sanitizeAuditPayload({ business: 'Shop', scores: { '0-0': 1 }, offer: weak });
  const report = audit.buildReport(payload);
  assert.match(report, /OFFER CHECK — GRADE & REDO/);
  assert.match(report, /Offer grade: D/);
  assert.match(report, /REDONE OFFER/);
  assert.match(report, /Fix order:/);
});

test('sanitize clamps scores and drops unknown keys', () => {
  const o = og.sanitizeOffer({ scores: { buyer: 5, nope: 2, proof: 1 }, priceNgn: -4 });
  assert.deepStrictEqual(o.scores, { proof: 1 });
  assert.strictEqual(o.priceNgn, null);
});

test('wiring: workspace UI, storage column, migration, public copy', () => {
  const ui = fs.readFileSync('src/app/(saas)/admin/audits/[id]/AuditWorkspaceClient.tsx', 'utf8');
  assert.match(ui, /Offer check — grade/);
  assert.match(ui, /Redone offer/);
  assert.match(fs.readFileSync('prisma/schema.prisma', 'utf8'), /offerGrade\s+Json/);
  assert.match(fs.readFileSync('prisma/migrations/20261230_lead_leak_audit_offer_grade/migration.sql', 'utf8'), /ADD COLUMN IF NOT EXISTS "offerGrade"/);
  assert.match(fs.readFileSync('src/components/landing/ProductPackages.tsx', 'utf8'), /offer graded A–D/);
});
