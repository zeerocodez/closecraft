const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

/**
 * Simplicity audit fixes (2026-12-06) — REMOVE + CLAIM-FIX acceptance.
 *
 * Every assertion here pins a truthfulness fix from
 * SIMPLICITY_PASS_AUDIT.md: fabricated numbers, invented fallbacks,
 * demo scaffolding in production surfaces, and unprovable claims.
 * Findings 5, 8, 9 (homepage) belong to the parallel homepage redesign
 * build and are NOT pinned here; Finding 12 and the Finding 16 homepage
 * pill live in homepage-only components and are likewise excluded.
 */

const read = (...segments) =>
  fs.readFileSync(path.join(__dirname, '..', ...segments), 'utf-8');

describe('Audit fixes: Finding 1 — /automations shows the real AG-2 rules, not a mock', () => {
  const page = read('src', 'app', '(saas)', 'automations', 'page.tsx');

  test('no fabricated execution counts or invented workflows remain', () => {
    assert.ok(!page.includes('240 Executions'), 'invented 240 Executions count must be gone');
    assert.ok(!page.includes('1,294 Executions'), 'invented 1,294 Executions count must be gone');
    assert.ok(!page.includes('Stripe Webhook'), 'CloseCraft does not bill via Stripe');
    assert.ok(!page.includes('SLA Breach Alert'), 'the engine contains no Slack SLA workflow');
    assert.ok(!page.includes('Slack'), 'no Slack action may be presented');
    assert.ok(!page.includes('Create Workflow'), 'dead Create Workflow control must be gone');
  });

  test('the page reads real run state from the workspace audit log', () => {
    assert.ok(page.includes('AUTOMATION_DEAL_CREATED'), 'deal rule state comes from AuditLog');
    assert.ok(page.includes('AUTOMATION_LEAD_MARKED_NURTURE'), 'nurture rule state comes from AuditLog');
    assert.ok(page.includes('auditLog.count'), 'counts are queried, never hard-coded');
    assert.ok(page.includes('HIGH_INTENT_DEAL_THRESHOLD'), 'thresholds come from the engine service');
    assert.ok(page.includes('LOW_INTENT_NURTURE_THRESHOLD'), 'thresholds come from the engine service');
  });
});

describe('Audit fixes: Finding 2 — affiliate dashboard has no demo scaffolding or invented data', () => {
  const page = read('src', 'app', 'dss', 'affiliate', 'dashboard', 'page.tsx');
  const route = read('src', 'app', 'api', 'dss', 'affiliate', 'route.ts');
  const store = read('src', 'lib', 'dss', 'affiliate-store.ts');

  test('dashboard page: no demo mode, no demo code, no placement claim, no invented chart', () => {
    assert.ok(!page.includes('Preview Demo Mode'), 'demo toggle must not ship in the partner UI');
    assert.ok(!page.includes('DSS-DEMO'), 'no demo referral code fallback');
    assert.ok(!page.includes('earn placement into'), 'unproven placement claim must be gone');
    assert.ok(!page.includes('Referral Traffic & Activity'), 'the hard-coded activity chart must be gone');
    assert.ok(!page.includes('dss@closecrafthq.com'), 'no fallback email may be shown as the partner\u2019s');
  });

  test('affiliate API: the unauthenticated demo branch is removed', () => {
    assert.ok(!route.includes('getDemoDashboardData'), 'demo data function must not be served');
    assert.ok(!route.includes("searchParams.get('demo')"), 'no demo query branch');
  });

  test('affiliate store: no demo seed and no demo-code validation bypass', () => {
    assert.ok(!store.includes('getDemoDashboardData'), 'demo data function removed from the store');
    assert.ok(!store.includes('DSS-DEMO8820A1'), 'demo partner code must not exist anywhere in the store');
    assert.ok(!store.includes('Emmanuel Partner'), 'fabricated demo partner must not be seeded');
  });
});

describe('Audit fixes: Finding 3 — Recovered Opportunities shows the real recoveries figure', () => {
  const page = read('src', 'app', '(saas)', 'dashboard', 'page.tsx');

  test('the new-leads count is never substituted for recoveries', () => {
    assert.ok(
      !page.includes('recoveredCount > 0 ? recoveredCount : metrics.newLeads'),
      'the silent metric swap must be gone'
    );
    assert.ok(page.includes('{recoveredCount}'), 'the card renders the real recoveredCount, including 0');
  });
});

describe('Audit fixes: Finding 4 — the simulator never invents a priority score', () => {
  const modal = read('src', 'components', 'revenue-engine', 'LiveLeadSimulatorModal.tsx');

  test('no ?? 80 fallback remains', () => {
    assert.ok(!modal.includes('?? 80'), 'an absent score must render nothing, not 80');
    assert.ok(
      modal.includes("typeof result.lead.buyingIntent === 'number'"),
      'the score renders only when the API returned a real number'
    );
  });
});

describe('Audit fixes: Finding 6 — /dss/apply makes no placement promise', () => {
  const page = read('src', 'app', 'dss', 'apply', 'page.tsx');

  test('the route select offers no Deal Placement', () => {
    assert.ok(!page.includes('Deal Placement'), 'placement is not a thing DSS can promise today');
  });
});

describe('Audit fixes: Finding 16 — /services copy carries no unprovable claims', () => {
  const surfaces = {
    directory: read('src', 'components', 'growth', 'ServicesDirectoryClient.tsx'),
    leadManagement: read('src', 'app', '(marketing)', 'services', 'lead-management', 'page.tsx'),
    salesClosing: read('src', 'app', '(marketing)', 'services', 'sales-closing', 'page.tsx'),
    salesTraining: read('src', 'app', '(marketing)', 'services', 'sales-training', 'page.tsx'),
    catalogue: read('src', 'lib', 'services', 'catalogue.ts'),
  };

  test('no response-time promise, talent-pool claim or puffery remains', () => {
    for (const [name, content] of Object.entries(surfaces)) {
      assert.ok(!content.includes('Respond in under 15 minutes'), `${name}: no 15-minute promise`);
      assert.ok(!content.includes('Vetted, high-performing'), `${name}: no talent-pool claim`);
      assert.ok(!content.includes('battle-tested'), `${name}: no battle-tested puffery`);
    }
  });
});
