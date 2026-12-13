/**
 * Ads Manager Phase 1 — see and steer (13 Dec 2026).
 *
 * Behavioural tests drive the real service (src/lib/ads/adsManager.ts)
 * with in-memory db + Meta fakes. No live database or Meta call.
 *
 * Pins:
 *  - money/minor conversion, Meta lead action parsing (no double
 *    count), CPL from pipeline leads;
 *  - health flags (disabled/payment/disapproved/spend-no-leads/gap/
 *    spend cap/token expiry) and attention sorting;
 *  - budget resolution: campaign CBO vs single ad set vs several ad
 *    sets (refused) vs none;
 *  - confirm gate on every write; input validation;
 *  - overview: attention order, honest Meta-vs-pipeline gap, totals
 *    grouped by currency (never mixed), unattributed leads surfaced;
 *  - writes: pause/resume/budget execute + audit EXECUTED, idempotent
 *    no-op, tenant isolation (account not in workspace, campaign of
 *    another account), Meta failure leaves state + audit FAILED;
 *  - missing-table failure isolation: reads work with setupRequired,
 *    resume/budget fail closed before any Meta call, pause proceeds
 *    with auditLogged=false;
 *  - static wiring: schema, migration, manager-guarded routes, /ads
 *    page + nav, ≥48px targets, confirm sheet, attribution account id.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('tsx/cjs');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const ads = require('../src/lib/ads/adsManager.ts');

const NOW = new Date('2026-12-13T10:00:00.000Z');
const ORG = 'org_1';
const OTHER_ORG = 'org_2';

// ---------------------------------------------------------------------------
// Fakes
// ---------------------------------------------------------------------------
function matches(row, where) {
  return Object.entries(where || {}).every(([key, cond]) => {
    if (cond && typeof cond === 'object' && !(cond instanceof Date) && !Array.isArray(cond)) {
      if ('gte' in cond) return new Date(row[key]) >= cond.gte;
      if ('in' in cond) return cond.in.includes(row[key]);
      return Object.entries(cond).every(([k, v]) => row[k] === v);
    }
    return row[key] === cond;
  });
}

function makeDb({ tablesMissing = false } = {}) {
  let seq = 0;
  const tables = {
    metaIntegrations: [{
      id: 'int_1', organizationId: ORG, status: 'CONNECTED',
      accessToken: 'enc:fake', metaUserName: 'Emmanuel', tokenExpiresAt: null,
    }],
    metaAdAccounts: [
      { id: 'a1', organizationId: ORG, adAccountId: 'act_111111', name: 'DSS Ads', currency: 'NGN', accountStatus: 1, isActive: true, createdAt: new Date('2026-12-01') },
      { id: 'a2', organizationId: ORG, adAccountId: 'act_222222', name: 'EduVistar Ads', currency: 'NGN', accountStatus: 2, isActive: true, createdAt: new Date('2026-12-02') },
      { id: 'a3', organizationId: OTHER_ORG, adAccountId: 'act_999999', name: 'Other Tenant', currency: 'USD', accountStatus: 1, isActive: true, createdAt: new Date('2026-12-01') },
    ],
    leads: [
      // 3 pipeline leads on campaign 10001 (account act_111111), 1 unattributed
      { organizationId: ORG, source: 'FACEBOOK_LEAD_AD', metaCampaignId: '10001', metaAdAccountId: 'act_111111', createdAt: new Date('2026-12-12T09:00:00Z') },
      { organizationId: ORG, source: 'FACEBOOK_LEAD_AD', metaCampaignId: '10001', metaAdAccountId: 'act_111111', createdAt: new Date('2026-12-12T10:00:00Z') },
      { organizationId: ORG, source: 'FACEBOOK_LEAD_AD', metaCampaignId: '10001', metaAdAccountId: null, createdAt: new Date('2026-12-11T10:00:00Z') },
      { organizationId: ORG, source: 'FACEBOOK_LEAD_AD', metaCampaignId: null, metaAdAccountId: null, createdAt: new Date('2026-12-12T11:00:00Z') },
      { organizationId: OTHER_ORG, source: 'FACEBOOK_LEAD_AD', metaCampaignId: '10001', metaAdAccountId: 'act_111111', createdAt: new Date('2026-12-12T09:00:00Z') },
      { organizationId: ORG, source: 'WEBSITE', metaCampaignId: '10001', metaAdAccountId: 'act_111111', createdAt: new Date('2026-12-12T09:00:00Z') },
    ],
    adsActionLogs: [],
    metaCampaignSnapshots: [],
    metaInsightsDaily: [],
  };
  const missing = () => {
    const e = new Error('The table `public.AdsActionLog` does not exist in the current database.');
    e.code = 'P2021';
    throw e;
  };
  const delegate = (table, prefix, missingGuard = false) => ({
    create: async ({ data }) => {
      if (missingGuard && tablesMissing) missing();
      const row = { id: `${prefix}_${++seq}`, createdAt: NOW, ...data };
      tables[table].push(row);
      return row;
    },
    update: async ({ where, data }) => {
      if (missingGuard && tablesMissing) missing();
      const row = tables[table].find((r) => matches(r, where));
      Object.assign(row, data);
      return row;
    },
    upsert: async ({ where, create, update }) => {
      if (missingGuard && tablesMissing) missing();
      const key = Object.values(where)[0];
      const existing = tables[table].find((r) => matches(r, key));
      if (existing) { Object.assign(existing, update); return existing; }
      const row = { id: `${prefix}_${++seq}`, createdAt: NOW, ...create };
      tables[table].push(row);
      return row;
    },
    findUnique: async ({ where }) => tables[table].find((r) => matches(r, where)) || null,
    findFirst: async ({ where } = {}) => tables[table].find((r) => matches(r, where)) || null,
    findMany: async ({ where, take } = {}) => {
      if (missingGuard && tablesMissing) missing();
      const rows = tables[table].filter((r) => matches(r, where));
      return take ? rows.slice(0, take) : rows;
    },
  });
  return {
    tables,
    metaIntegration: delegate('metaIntegrations', 'int'),
    metaAdAccount: delegate('metaAdAccounts', 'acc'),
    lead: delegate('leads', 'lead'),
    adsActionLog: delegate('adsActionLogs', 'log', true),
    metaCampaignSnapshot: delegate('metaCampaignSnapshots', 'snap', true),
    metaInsightsDaily: delegate('metaInsightsDaily', 'ins', true),
  };
}

function makeMeta(overrides = {}) {
  const state = {
    campaigns: {
      '10001': { id: '10001', name: 'DSS Scholarship Leads', objective: 'OUTCOME_LEADS', status: 'ACTIVE', effective_status: 'ACTIVE', daily_budget: '500000', account_id: '111111' },
      '10002': { id: '10002', name: 'DSS Retargeting', objective: 'OUTCOME_LEADS', status: 'PAUSED', effective_status: 'PAUSED', account_id: '111111' },
      '20001': { id: '20001', name: 'Other Account Campaign', status: 'ACTIVE', effective_status: 'ACTIVE', daily_budget: '100000', account_id: '222222' },
    },
    adSets: {
      '10001': [{ id: '50001', name: 'Lagos Broad', daily_budget: '0' }],
      '10002': [{ id: '50002', name: 'Retargeting Set', daily_budget: '200000', campaign_id: '10002' }],
      '20001': [],
    },
    calls: [],
  };
  const meta = {
    state,
    fetchAdAccountHealth: async (_t, act) => ({
      id: act,
      name: act === 'act_111111' ? 'DSS Ads' : 'EduVistar Ads',
      currency: 'NGN',
      account_status: act === 'act_111111' ? 1 : 2,
      timezone_name: 'Africa/Lagos',
      business: { id: 'biz1', name: 'Zeerocodes' },
    }),
    fetchAccountInsights: async (_t, act) => (act === 'act_111111'
      ? { spend: '15000.00', impressions: '10000', clicks: '300', actions: [{ action_type: 'onsite_conversion.lead_grouped', value: '5' }, { action_type: 'lead', value: '5' }] }
      : { spend: '0', impressions: '0', clicks: '0', actions: [] }),
    fetchCampaignInsights: async () => ([
      { campaign_id: '10001', spend: '15000.00', impressions: '10000', clicks: '300', actions: [{ action_type: 'lead', value: '5' }] },
      { campaign_id: '10002', spend: '0', impressions: '0', clicks: '0', actions: [] },
    ]),
    fetchCampaigns: async (_t, act) => Object.values(state.campaigns).filter((c) => `act_${c.account_id}` === act),
    fetchCampaign: async (_t, id) => {
      const c = state.campaigns[id];
      if (!c) throw new Error('campaign not found');
      return { ...c };
    },
    fetchAdSets: async (_t, campaignId) => state.adSets[campaignId] || [],
    fetchDisapprovedAdCount: async () => 0,
    updateCampaignStatus: async (_t, id, status) => {
      state.calls.push(['status', id, status]);
      state.campaigns[id].status = status;
      state.campaigns[id].effective_status = status;
    },
    updateBudget: async (_t, targetId, field, amountMinor) => {
      state.calls.push(['budget', targetId, field, amountMinor]);
      const campaign = Object.values(state.campaigns).find((c) => c.id === targetId);
      if (campaign) campaign[field] = String(amountMinor);
      for (const sets of Object.values(state.adSets)) {
        const set = sets.find((s) => s.id === targetId);
        if (set) set[field] = String(amountMinor);
      }
    },
    ...overrides,
  };
  return meta;
}

const ctx = {
  organizationId: ORG, userId: 'user_1', accessToken: 'token',
  tokenExpiresAt: null, connected: true, metaUserName: 'Emmanuel',
};

// ---------------------------------------------------------------------------
// Pure logic
// ---------------------------------------------------------------------------
test('money conversion respects currency exponent', () => {
  assert.equal(ads.majorToMinor(5000, 'NGN'), 500000);
  assert.equal(ads.minorToMajor(500000, 'NGN'), 5000);
  assert.equal(ads.majorToMinor(5000, 'JPY'), 5000);
  assert.equal(ads.costPerLeadMinor(1500000, 3), 500000);
  assert.equal(ads.costPerLeadMinor(1500000, 0), null);
});

test('meta leads: grouped action preferred, never double-counted, messaging is not a lead', () => {
  assert.equal(ads.metaLeadsFromActions([
    { action_type: 'onsite_conversion.lead_grouped', value: '5' },
    { action_type: 'lead', value: '5' },
  ]), 5);
  assert.equal(ads.metaLeadsFromActions([{ action_type: 'lead', value: '3' }]), 3);
  assert.equal(ads.metaLeadsFromActions([
    { action_type: 'onsite_conversion.messaging_conversation_started_7d', value: '9' },
  ]), 0);
  assert.equal(ads.metaLeadsFromActions(undefined), 0);
});

test('health flags: disabled, payment, disapproved, spend-no-leads, gap, cap, token', () => {
  const codes = (input) => ads.deriveHealthFlags({ currency: 'NGN', spendMinor: 0, metaLeads: 0, pipelineLeads: 0, ...input }).map((f) => f.code);
  assert.ok(codes({ accountStatus: 2 }).includes('ACCOUNT_DISABLED'));
  assert.ok(codes({ accountStatus: 3 }).includes('PAYMENT_ISSUE'));
  assert.ok(codes({ accountStatus: 1, disapprovedAdCount: 2 }).includes('DISAPPROVED_ADS'));
  assert.ok(codes({ accountStatus: 1, spendMinor: 100000, metaLeads: 0, pipelineLeads: 0 }).includes('SPEND_NO_PIPELINE_LEADS'));
  assert.ok(codes({ accountStatus: 1, spendMinor: 100000, metaLeads: 5, pipelineLeads: 3 }).includes('LEAD_GAP'));
  assert.ok(codes({ accountStatus: 1, spendCapMinor: 1000, amountSpentMinor: 1000 }).includes('SPEND_CAP_REACHED'));
  assert.ok(codes({ accountStatus: 1, tokenExpiresAt: '2026-12-20T00:00:00Z', now: NOW }).includes('TOKEN_EXPIRING'));
  assert.ok(codes({ accountStatus: 1, tokenExpiresAt: '2026-12-01T00:00:00Z', now: NOW }).includes('TOKEN_EXPIRED'));
  assert.deepEqual(codes({ accountStatus: 1, spendMinor: 100, metaLeads: 2, pipelineLeads: 2 }), []);
});

test('attention sort: critical flags first, then warnings, then spend', () => {
  const sorted = ads.sortByAttention([
    { name: 'Big spender healthy', spendMinor: 9000000, healthFlags: [] },
    { name: 'Disabled small', spendMinor: 100, healthFlags: [{ code: 'X', severity: 'critical', label: '', nextStep: '' }] },
    { name: 'Warning', spendMinor: 5000000, healthFlags: [{ code: 'Y', severity: 'warning', label: '', nextStep: '' }] },
  ]);
  assert.deepEqual(sorted.map((a) => a.name), ['Disabled small', 'Warning', 'Big spender healthy']);
});

test('budget resolution: CBO, single ad set, several ad sets refused, none', () => {
  const cbo = ads.resolveCampaignBudget({ id: '1', daily_budget: '500000' }, []);
  assert.equal(cbo.level, 'CAMPAIGN'); assert.equal(cbo.targetId, '1'); assert.equal(cbo.amountMinor, 500000);
  const adset = ads.resolveCampaignBudget({ id: '2' }, [{ id: 's1', name: 'Set', daily_budget: '200000' }]);
  assert.equal(adset.level, 'ADSET'); assert.equal(adset.targetId, 's1');
  const multi = ads.resolveCampaignBudget({ id: '3' }, [
    { id: 's1', daily_budget: '100000' }, { id: 's2', daily_budget: '100000' },
  ]);
  assert.equal(multi.targetId, null); assert.equal(multi.amountMinor, 200000);
  const none = ads.resolveCampaignBudget({ id: '4' }, [{ id: 's1' }]);
  assert.equal(none.level, 'NONE'); assert.equal(none.targetId, null);
});

test('action validation: confirm gate, ids, budget sanity', () => {
  assert.equal(ads.validateActionInput({ action: 'PAUSE', adAccountId: 'act_111111', campaignId: '10001' }).ok, false);
  assert.match(ads.validateActionInput({ action: 'RESUME', adAccountId: 'act_111111', campaignId: '10001' }).error, /confirmation/);
  assert.equal(ads.validateActionInput({ action: 'PAUSE', adAccountId: '111111', campaignId: '10001', confirm: true }).ok, false);
  assert.equal(ads.validateActionInput({ action: 'BUDGET_EDIT', adAccountId: 'act_111111', campaignId: '10001', budgetMajor: 0, confirm: true }).ok, false);
  assert.equal(ads.validateActionInput({ action: 'BUDGET_EDIT', adAccountId: 'act_111111', campaignId: '10001', budgetMajor: 999999999, confirm: true }).ok, false);
  assert.equal(ads.validateActionInput({ action: 'DELETE', adAccountId: 'act_111111', campaignId: '10001', confirm: true }).ok, false);
  const ok = ads.validateActionInput({ action: 'budget_edit', adAccountId: 'act_111111', campaignId: '10001', budgetMajor: 7500, confirm: true });
  assert.equal(ok.ok, true); assert.equal(ok.value.budgetMajor, 7500);
});

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------
test('overview: attention order, honest gap, pipeline CPL, unattributed surfaced', async () => {
  const db = makeDb();
  const overview = await ads.getAdsOverview(db, makeMeta(), ctx, '7d', NOW);
  assert.equal(overview.accounts.length, 2); // other tenant excluded
  // Disabled account needs attention first despite zero spend.
  assert.equal(overview.accounts[0].adAccountId, 'act_222222');
  assert.ok(overview.accounts[0].healthFlags.some((f) => f.code === 'ACCOUNT_DISABLED'));
  const dss = overview.accounts.find((a) => a.adAccountId === 'act_111111');
  assert.equal(dss.spendMinor, 1500000);
  assert.equal(dss.metaLeads, 5);
  assert.equal(dss.pipelineLeads, 3);
  assert.equal(dss.leadGap, 2);
  assert.equal(dss.cplMinor, 500000);
  assert.ok(dss.healthFlags.some((f) => f.code === 'LEAD_GAP'));
  assert.equal(overview.pipelineTotal, 4);
  assert.equal(overview.pipelineUnattributed, 1);
  assert.equal(overview.totalsByCurrency.length, 1);
  assert.equal(overview.totalsByCurrency[0].currency, 'NGN');
  assert.equal(overview.setupRequired, false);
});

test('overview failure-isolates when Phase 1 tables are missing', async () => {
  const db = makeDb({ tablesMissing: true });
  const overview = await ads.getAdsOverview(db, makeMeta(), ctx, '7d', NOW);
  assert.equal(overview.setupRequired, true);
  assert.equal(overview.accounts.length, 2);
  const dss = overview.accounts.find((a) => a.adAccountId === 'act_111111');
  assert.equal(dss.pipelineLeads, 3); // direct + live-campaign roll-up still honest
});

test('campaigns: budget level labelled, pipeline leads per campaign, snapshot cached', async () => {
  const db = makeDb();
  const { campaigns, currency } = await ads.getAccountCampaigns(db, makeMeta(), ctx, 'act_111111', '7d', NOW);
  assert.equal(currency, 'NGN');
  const c1 = campaigns.find((c) => c.campaignId === '10001');
  assert.equal(c1.budget.level, 'CAMPAIGN');
  assert.equal(c1.pipelineLeads, 3);
  assert.equal(c1.metaLeads, 5);
  assert.equal(c1.cplMinor, 500000);
  const c2 = campaigns.find((c) => c.campaignId === '10002');
  assert.equal(c2.budget.level, 'ADSET');
  assert.equal(c2.budget.targetId, '50002');
  assert.equal(db.tables.metaCampaignSnapshots.length, 2);
});

test('campaigns: account from another workspace is refused', async () => {
  const db = makeDb();
  await assert.rejects(
    ads.getAccountCampaigns(db, makeMeta(), ctx, 'act_999999', '7d', NOW),
    (err) => err.status === 404,
  );
});

// ---------------------------------------------------------------------------
// Writes
// ---------------------------------------------------------------------------
const act = (over) => ({ adAccountId: 'act_111111', campaignId: '10001', budgetMajor: null, ...over });

test('pause executes, audits EXECUTED with before/after, re-reads state', async () => {
  const db = makeDb(); const meta = makeMeta();
  const result = await ads.executeCampaignAction(db, meta, ctx, act({ action: 'PAUSE' }));
  assert.equal(result.status, 'PAUSED');
  assert.equal(result.auditLogged, true);
  assert.deepEqual(meta.state.calls, [['status', '10001', 'PAUSED']]);
  const log = db.tables.adsActionLogs[0];
  assert.equal(log.status, 'EXECUTED');
  assert.equal(log.action, 'PAUSE');
  assert.equal(log.before.status, 'ACTIVE');
  assert.equal(log.after.status, 'PAUSED');
  assert.equal(log.approvedByUserId, 'user_1');
  assert.equal(log.organizationId, ORG);
});

test('resume and budget edit (CBO + ad set) execute with minor-unit conversion', async () => {
  const db = makeDb(); const meta = makeMeta();
  const resumed = await ads.executeCampaignAction(db, meta, ctx, act({ action: 'RESUME', campaignId: '10002' }));
  assert.equal(resumed.status, 'ACTIVE');
  const edited = await ads.executeCampaignAction(db, meta, ctx, act({ action: 'BUDGET_EDIT', budgetMajor: 7500 }));
  assert.equal(edited.budget.amountMinor, 750000);
  assert.deepEqual(meta.state.calls.at(-1), ['budget', '10001', 'daily_budget', 750000]);
  const adsetEdit = await ads.executeCampaignAction(db, meta, ctx,
    act({ action: 'BUDGET_EDIT', campaignId: '10002', budgetMajor: 3000 }));
  assert.equal(adsetEdit.budget.level, 'ADSET');
  assert.deepEqual(meta.state.calls.at(-1), ['budget', '50002', 'daily_budget', 300000]);
});

test('idempotent no-op sends nothing to Meta', async () => {
  const db = makeDb(); const meta = makeMeta();
  const result = await ads.executeCampaignAction(db, meta, ctx, act({ action: 'RESUME' }));
  assert.equal(result.alreadyInState, true);
  assert.equal(meta.state.calls.length, 0);
});

test('tenant isolation: foreign account and foreign campaign refused before any write', async () => {
  const db = makeDb(); const meta = makeMeta();
  await assert.rejects(
    ads.executeCampaignAction(db, meta, ctx, act({ action: 'PAUSE', adAccountId: 'act_999999' })),
    (err) => err.status === 404,
  );
  // Campaign 20001 belongs to act_222222, not act_111111.
  await assert.rejects(
    ads.executeCampaignAction(db, meta, ctx, act({ action: 'PAUSE', campaignId: '20001' })),
    (err) => err.status === 403,
  );
  assert.equal(meta.state.calls.length, 0);
  assert.equal(db.tables.adsActionLogs.length, 0);
});

test('Meta failure: plain error, audit FAILED, campaign state unchanged', async () => {
  const db = makeDb();
  const meta = makeMeta({
    updateCampaignStatus: async () => { throw new Error('Meta refused this action for this ad account'); },
  });
  await assert.rejects(
    ads.executeCampaignAction(db, meta, ctx, act({ action: 'PAUSE' })),
    (err) => err.status === 502,
  );
  assert.equal(db.tables.adsActionLogs[0].status, 'FAILED');
  assert.equal(meta.state.campaigns['10001'].status, 'ACTIVE');
});

test('missing audit table: resume/budget fail closed pre-Meta, pause proceeds unlogged', async () => {
  const db = makeDb({ tablesMissing: true }); const meta = makeMeta();
  await assert.rejects(
    ads.executeCampaignAction(db, meta, ctx, act({ action: 'RESUME', campaignId: '10002' })),
    (err) => err.status === 503 && err.setupRequired === true,
  );
  await assert.rejects(
    ads.executeCampaignAction(db, meta, ctx, act({ action: 'BUDGET_EDIT', budgetMajor: 7500 })),
    (err) => err.status === 503 && err.setupRequired === true,
  );
  assert.equal(meta.state.calls.length, 0);
  const paused = await ads.executeCampaignAction(db, meta, ctx, act({ action: 'PAUSE' }));
  assert.equal(paused.status, 'PAUSED');
  assert.equal(paused.auditLogged, false);
  assert.equal(paused.setupRequired, true);
});

// ---------------------------------------------------------------------------
// Static wiring
// ---------------------------------------------------------------------------
test('wiring: schema, migration, guarded routes, page, nav, confirm sheet', () => {
  const schema = read('prisma/schema.prisma');
  for (const model of ['model AdsActionLog', 'model MetaCampaignSnapshot', 'model MetaInsightsDaily']) {
    assert.ok(schema.includes(model), model);
  }
  const migration = read('prisma/migrations/20261213_ads_manager_phase1/migration.sql');
  for (const table of ['"AdsActionLog"', '"MetaCampaignSnapshot"', '"MetaInsightsDaily"']) {
    assert.ok(migration.includes(`CREATE TABLE IF NOT EXISTS ${table}`), table);
  }
  for (const route of ['src/app/api/ads/overview/route.ts', 'src/app/api/ads/campaigns/route.ts', 'src/app/api/ads/actions/route.ts']) {
    const src = read(route);
    assert.ok(src.includes('requireIntegrationManager'), route);
    assert.ok(!src.includes('searchParams.get(\'organizationId\')'), route);
  }
  assert.ok(read('src/app/api/ads/actions/route.ts').includes('validateActionInput'));
  const page = read('src/app/(saas)/ads/page.tsx');
  assert.ok(page.includes('AdsManagerDashboard'));
  assert.ok(page.includes('index: false'));
  assert.ok(read('src/components/layout/Sidebar.tsx').includes("href: '/ads'"));
  assert.ok(read('src/lib/sidebarRoutes.ts').includes('"/ads"'));
  const ui = read('src/components/ads/AdsManagerDashboard.tsx');
  assert.ok(ui.includes('min-h-[48px]'), 'tap targets ≥48px');
  assert.ok(ui.includes('confirm: true'), 'confirm sheet sends explicit confirm');
  assert.ok(ui.includes('in pipeline'), 'honest pipeline labelling');
  assert.ok(ui.includes('Meta:'), 'Meta count shown beside pipeline');
  assert.ok(ui.includes('Estimated monthly impact'), 'budget monthly estimate labelled');
  // Attribution: new leads carry the ad account id.
  assert.ok(read('src/lib/integrations/meta/client.ts').includes('account_id'));
  assert.ok(read('src/app/api/webhooks/facebook/route.ts').includes('metaAdAccountId: adAccountId'));
  // Encrypted-token discipline untouched: no new ENCRYPTION_KEY creation.
  assert.ok(!read('src/lib/ads/adsManager.ts').includes('ENCRYPTION_KEY'));
  assert.ok(!read('src/lib/integrations/meta/adsClient.ts').includes('access_token='));
});
