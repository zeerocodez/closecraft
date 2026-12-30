// Slice C (29 Dec 2026): guardrails + client ownership + respond SLA.
//  - first-response SLA breach maths (pure)
//  - ownership checklist honesty (IG not verifiable, no fake connected)
//  - aiSettings kill switch + SLA target parsing/clamping
//  - WhatsApp sender: automation kill switch blocks AI sends, human
//    replies still send
//  - integration mutations role-gated + audited, page token never returned
//  - messages route cross-tenant lead write blocked
//  - export truncation reported, commitments/intelligence AI metered
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('module');
const ts = require('typescript');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

function transpileToTmp(relPath) {
  const source = read(relPath);
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
    fileName: path.basename(relPath),
  });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'guardrails-'));
  const file = path.join(dir, path.basename(relPath, '.ts') + '.cjs');
  fs.writeFileSync(file, outputText);
  return file;
}

const sla = require(transpileToTmp('src/lib/guardrails/sla.ts'));
const ownership = require(transpileToTmp('src/lib/guardrails/ownership.ts'));

describe('first-response SLA maths', () => {
  const created = new Date('2026-12-29T10:00:00Z');
  const at = (minutes) => new Date(created.getTime() + minutes * 60000);

  it('responded inside target is MET, exactly at target is MET', () => {
    assert.equal(
      sla.computeFirstResponseSla({ leadCreatedAt: created, firstResponseAt: at(10), now: at(60), targetMinutes: 15 }).status,
      'MET'
    );
    assert.equal(
      sla.computeFirstResponseSla({ leadCreatedAt: created, firstResponseAt: at(15), now: at(60), targetMinutes: 15 }).status,
      'MET'
    );
  });

  it('responded after target is BREACHED_RESPONDED with response time', () => {
    const r = sla.computeFirstResponseSla({
      leadCreatedAt: created, firstResponseAt: at(45), now: at(60), targetMinutes: 15,
    });
    assert.equal(r.status, 'BREACHED_RESPONDED');
    assert.equal(r.responseMinutes, 45);
    assert.equal(r.breachAt.toISOString(), at(15).toISOString());
  });

  it('waiting past target is BREACHED_WAITING, inside is WITHIN_SLA_WAITING with remaining', () => {
    const breached = sla.computeFirstResponseSla({
      leadCreatedAt: created, firstResponseAt: null, now: at(20), targetMinutes: 15,
    });
    assert.equal(breached.status, 'BREACHED_WAITING');
    assert.equal(breached.remainingMinutes, 0);
    const within = sla.computeFirstResponseSla({
      leadCreatedAt: created, firstResponseAt: null, now: at(9), targetMinutes: 15,
    });
    assert.equal(within.status, 'WITHIN_SLA_WAITING');
    assert.equal(within.remainingMinutes, 6);
  });

  it('summary counts, breach rate, median/p90 and breached-waiting ids', () => {
    const now = at(120);
    const rows = [
      { leadId: 'a', leadCreatedAt: created, firstResponseAt: at(5) },
      { leadId: 'b', leadCreatedAt: created, firstResponseAt: at(30) },
      { leadId: 'c', leadCreatedAt: created, firstResponseAt: null },
      { leadId: 'd', leadCreatedAt: at(110), firstResponseAt: null },
    ];
    const s = sla.summarizeFirstResponseSla(rows, 15, now);
    assert.equal(s.totalLeads, 4);
    assert.equal(s.met, 1);
    assert.equal(s.breachedResponded, 1);
    assert.equal(s.breachedWaiting, 1);
    assert.equal(s.withinSlaWaiting, 1);
    assert.equal(s.breachRatePct, 50);
    assert.equal(s.medianResponseMinutes, 5);
    assert.equal(s.p90ResponseMinutes, 30);
    assert.deepEqual(s.breachedWaitingLeadIds, ['c']);
  });

  it('empty summary is honest (null rates, no invented numbers)', () => {
    const s = sla.summarizeFirstResponseSla([], 15, new Date());
    assert.equal(s.breachRatePct, null);
    assert.equal(s.medianResponseMinutes, null);
    assert.equal(s.totalLeads, 0);
  });
});

describe('ownership checklist honesty', () => {
  const base = {
    metaIntegration: null,
    activePages: [],
    activeAdAccounts: [],
    whatsapp: { connected: false, displayPhoneNumber: null, hasWabaId: false },
    canExportData: false,
    leadCount: 0,
  };

  it('nothing connected -> action needed, IG never claimed connected', () => {
    const items = ownership.buildOwnershipChecklist(base);
    const byKey = Object.fromEntries(items.map((i) => [i.key, i]));
    assert.equal(byKey.facebook_page.status, 'ACTION_NEEDED');
    assert.equal(byKey.ad_account.status, 'ACTION_NEEDED');
    assert.equal(byKey.whatsapp_waba.status, 'ACTION_NEEDED');
    assert.equal(byKey.instagram.status, 'NOT_VERIFIABLE');
    assert.match(byKey.whatsapp_waba.detail, /no shared|own WhatsApp/);
  });

  it('connected assets report CONNECTED with client-ownership detail', () => {
    const items = ownership.buildOwnershipChecklist({
      metaIntegration: { status: 'CONNECTED', businessPortfolioName: 'Client Portfolio' },
      activePages: [{ pageId: 'p1', pageName: 'Client Page' }],
      activeAdAccounts: [{ adAccountId: 'act_1', name: 'Client Ads' }],
      whatsapp: { connected: true, displayPhoneNumber: '+2348000000000', hasWabaId: true },
      canExportData: true,
      leadCount: 42,
    });
    const byKey = Object.fromEntries(items.map((i) => [i.key, i]));
    assert.equal(byKey.facebook_page.status, 'CONNECTED');
    assert.match(byKey.facebook_page.detail, /Client Page/);
    assert.equal(byKey.ad_account.status, 'CONNECTED');
    assert.match(byKey.ad_account.detail, /never bundles or holds your ad spend/);
    assert.equal(byKey.whatsapp_waba.status, 'CONNECTED');
    assert.equal(byKey.lead_data_export.status, 'CONNECTED');
    assert.equal(byKey.instagram.status, 'NOT_VERIFIABLE');
  });

  it('WhatsApp connected without WABA id is ACTION_NEEDED, not green', () => {
    const items = ownership.buildOwnershipChecklist({
      ...base,
      whatsapp: { connected: true, displayPhoneNumber: '+2348000000000', hasWabaId: false },
    });
    assert.equal(items.find((i) => i.key === 'whatsapp_waba').status, 'ACTION_NEEDED');
  });
});

describe('aiSettings kill switch + SLA target parsing', () => {
  // settings.ts imports db; stub it so the pure parser can load.
  let settingsMod;
  let originalLoad;
  before(() => {
    originalLoad = Module._load;
    Module._load = function (request, parent, isMain) {
      if (request === '@/lib/db') return { db: {} };
      return originalLoad.apply(this, arguments);
    };
    settingsMod = require(transpileToTmp('src/lib/ai/settings.ts'));
  });
  after(() => {
    Module._load = originalLoad;
  });

  it('defaults: automation running, 15-minute SLA target', () => {
    const s = settingsMod.parseAiSettings(null);
    assert.equal(s.automationPaused, false);
    assert.equal(s.firstResponseSlaMinutes, 15);
    assert.equal(s.leadRecoveryAgent, false);
  });

  it('parses kill switch, clamps SLA target, ignores junk types', () => {
    const s = settingsMod.parseAiSettings({
      automationPaused: true,
      firstResponseSlaMinutes: 99999,
      qualification: 'yes',
    });
    assert.equal(s.automationPaused, true);
    assert.equal(s.firstResponseSlaMinutes, 1440);
    assert.equal(s.qualification, true); // non-boolean ignored, default kept
    assert.equal(settingsMod.parseAiSettings({ firstResponseSlaMinutes: 1 }).firstResponseSlaMinutes, 5);
    assert.equal(settingsMod.parseAiSettings({ automationPaused: 'true' }).automationPaused, false);
  });
});

describe('WhatsApp sender kill switch', () => {
  const state = {};
  function reset(paused) {
    state.paused = paused;
    state.messagesCreated = [];
    state.fetchCalls = [];
  }
  const fakeDb = {
    lead: {
      findUnique: async () => ({ id: 'lead-1', organizationId: 'org-1', optedOutOfMarketing: false }),
    },
    conversation: {
      findFirst: async () => ({ id: 'conv-1' }),
      create: async ({ data }) => ({ id: 'conv-new', ...data }),
    },
    message: {
      findFirst: async () => ({ createdAt: new Date() }),
      create: async ({ data }) => {
        state.messagesCreated.push(data);
        return { id: 'msg-1', ...data };
      },
    },
    organization: {
      findUnique: async () => ({
        whatsappAccessToken: 'org-token-plain',
        whatsappPhoneNumberId: 'org-phone-123',
        metaAccessToken: null,
        whatsappBusinessAccountId: 'waba-1',
        aiSettings: { automationPaused: state.paused },
      }),
    },
  };

  let whatsappMod;
  let originalLoad;
  let originalFetch;
  const savedEnv = {};
  before(() => {
    for (const k of ['WHATSAPP_LIVE_DISPATCH_ENABLED', 'AUTH_SECRET']) savedEnv[k] = process.env[k];
    process.env.WHATSAPP_LIVE_DISPATCH_ENABLED = 'true';
    process.env.AUTH_SECRET = 'test-secret';
    const cryptoMod = require(transpileToTmp('src/lib/integrations/meta/crypto.ts'));
    const stubs = {
      './db': { db: fakeDb },
      './integrations/meta/crypto': cryptoMod,
      './whatsapp/templates': { isTemplateSendApproved: async () => true },
      './whatsapp/media': require(transpileToTmp('src/lib/whatsapp/media.ts')),
    };
    originalLoad = Module._load;
    Module._load = function (request, parent, isMain) {
      if (Object.prototype.hasOwnProperty.call(stubs, request)) return stubs[request];
      return originalLoad.apply(this, arguments);
    };
    whatsappMod = require(transpileToTmp('src/lib/whatsapp.ts'));
    originalFetch = global.fetch;
    global.fetch = async (url, opts) => {
      state.fetchCalls.push({ url, opts });
      return { ok: true, status: 200, json: async () => ({ messages: [{ id: 'wamid.test' }] }) };
    };
  });
  after(() => {
    Module._load = originalLoad;
    global.fetch = originalFetch;
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  const send = (senderType) =>
    whatsappMod.sendWhatsAppMessage({
      organizationId: 'org-1',
      leadId: 'lead-1',
      recipientPhone: '08030000000',
      messageType: 'text',
      text: 'Hello',
      senderType,
    });

  it('paused automation blocks AI sends at the sender, persisted as CANCELLED', async () => {
    reset(true);
    const res = await send('AI');
    assert.equal(res.success, false);
    assert.equal(res.deliveryStatus, 'CANCELLED');
    assert.match(res.error, /kill switch/);
    assert.equal(state.fetchCalls.length, 0, 'nothing may reach Meta while paused');
    assert.equal(state.messagesCreated[0].status, 'CANCELLED');
  });

  it('paused automation still lets human replies send', async () => {
    reset(true);
    const res = await send('HUMAN');
    assert.equal(res.success, true);
    assert.equal(state.fetchCalls.length, 1);
  });

  it('automation running: AI sends proceed', async () => {
    reset(false);
    const res = await send('AI');
    assert.equal(res.success, true);
  });
});

describe('guardrail wiring (source assertions)', () => {
  it('meta disconnect/toggle/import are role-gated and audited', () => {
    for (const route of [
      'src/app/api/integrations/meta/disconnect/route.ts',
      'src/app/api/integrations/meta/toggle-page/route.ts',
      'src/app/api/integrations/meta/toggle-form/route.ts',
      'src/app/api/integrations/meta/import/route.ts',
    ]) {
      const src = read(route);
      assert.ok(src.includes('requireIntegrationManager'), `${route} must role-gate`);
      assert.ok(src.includes('writeSensitiveAuditLog'), `${route} must audit`);
    }
  });

  it('meta disconnect wipes stored tokens; toggle-page never returns the page token', () => {
    const disconnect = read('src/app/api/integrations/meta/disconnect/route.ts');
    assert.ok(disconnect.includes('pageAccessToken: null'));
    assert.ok(disconnect.includes('metaAccessToken: null'));
    const toggle = read('src/app/api/integrations/meta/toggle-page/route.ts');
    assert.ok(toggle.includes('pageAccessToken: _omittedToken'));
    assert.ok(!toggle.includes('page: updated'));
  });

  it('whatsapp connect/disconnect and AI settings changes are audited', () => {
    assert.ok(read('src/app/api/integrations/whatsapp/connect/route.ts').includes("'WHATSAPP_CONNECTED'"));
    assert.ok(read('src/app/api/integrations/whatsapp/disconnect/route.ts').includes("'WHATSAPP_DISCONNECTED'"));
    const ai = read('src/app/api/settings/ai/route.ts');
    assert.ok(ai.includes('AI_SETTINGS_CHANGED'));
    assert.ok(ai.includes('automationPaused'));
  });

  it('kill switch reaches agent runtime and qualification gate', () => {
    assert.ok(read('src/lib/agents/lead-recovery/runtime.ts').includes('!settings.automationPaused'));
    assert.ok(read('src/lib/ai/qualificationGate.ts').includes('settings.automationPaused'));
  });

  it('messages route blocks cross-tenant lead writes', () => {
    const src = read('src/app/api/messages/route.ts');
    assert.ok(src.includes('where: { id: leadId, organizationId: session.organizationId }'));
    assert.ok(src.includes('conversation.lead.organizationId !== session.organizationId'));
  });

  it('export reports truncation instead of silently capping', () => {
    const src = read('src/app/api/privacy/export/route.ts');
    assert.ok(src.includes('nextLeadCursor'));
    assert.ok(src.includes('truncated'));
  });

  it('commitments extraction and recovery intelligence are metered with hard stop', () => {
    const extract = read('src/app/api/commitments/extract/route.ts');
    assert.ok(extract.includes("assertEntitlementLimit(organizationId, 'AI_REQUESTS')"));
    assert.ok(extract.includes('recordMeteredUsage'));
    const intel = read('src/lib/recovery/intelligenceService.ts');
    assert.ok(intel.includes("assertEntitlementLimit(organizationId, 'AI_REQUESTS')"));
    assert.ok(intel.includes('recordMeteredUsage'));
  });

  it('guardrails API is manager-gated, SLA counts only real sends, no ENCRYPTION_KEY creation', () => {
    const route = read('src/app/api/settings/guardrails/route.ts');
    assert.ok(route.includes('requireIntegrationManager'));
    assert.ok(route.includes("status: { in: ['SENT', 'DELIVERED'] }"));
    assert.ok(route.includes('optedOutOfMarketing: false'));
    assert.ok(!route.includes('ENCRYPTION_KEY'));
    const page = read('src/app/(saas)/settings/page.tsx');
    assert.ok(page.includes('GuardrailsCard'));
  });

  it('AI settings card no longer claims drafting/briefs are unmetered', () => {
    const card = read('src/app/(saas)/settings/AiSettingsCard.tsx');
    assert.ok(!card.includes('are not metered'));
    assert.ok(card.includes('no automatic overage charges'));
  });
});
