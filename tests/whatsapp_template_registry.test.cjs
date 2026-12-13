/**
 * WhatsApp approved-template registry + Agent #1 out-of-24h touches.
 *
 * Behavioural tests drive the real registry module
 * (src/lib/whatsapp/templates.ts) and the real Lead Recovery service
 * with in-memory fakes — the repo's acceptance style. No live
 * database, Meta call or LLM is touched.
 *
 * Pins:
 *  - registry validation (name/language/category/status/purpose/WABA,
 *    placeholder <-> parameter agreement);
 *  - Meta status mapping (only APPROVED is sendable; PAUSED/DISABLED
 *    never map to APPROVED) and Meta template parsing;
 *  - sync upsert preserving local purpose/parameter keys, new rows
 *    arriving GENERAL with placeholder keys;
 *  - missing-table failure isolation (setupRequired / empty / false,
 *    never a throw on a send path);
 *  - Agent #1: out-of-window follow-up queues as the APPROVED registry
 *    template with rendered text for Tier-3 approval, approve sends a
 *    template message with exact components, edits are refused, a
 *    template revoked after approval blocks the send, PENDING /
 *    REJECTED / wrong-WABA / unknown-parameter templates are never
 *    selected (email fallback / visible no-channel instead), opt-out
 *    and send-hours hard stops still apply to template touches;
 *  - static wiring: schema, migration, admin API guard, Settings card,
 *    approval panel, sender-level registry check.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('tsx/cjs');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const registry = require('../src/lib/whatsapp/templates.ts');
const service = require('../src/lib/agents/lead-recovery/service.ts');

const WABA = '2242477400000310';
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
let clockMs = new Date('2026-01-05T09:00:00.000Z').getTime(); // 10:00 Lagos
const now = () => new Date(clockMs);
test.beforeEach(() => {
  clockMs = new Date('2026-01-05T09:00:00.000Z').getTime();
});

// ---------------------------------------------------------------------------
// Fakes
// ---------------------------------------------------------------------------
function matches(row, where) {
  return Object.entries(where || {}).every(([key, cond]) => {
    if (cond && typeof cond === 'object' && !(cond instanceof Date) && !Array.isArray(cond)) {
      if (Array.isArray(cond.in)) return cond.in.includes(row[key]);
      if ('not' in cond) return row[key] !== cond.not;
      if ('lte' in cond) return row[key] <= cond.lte;
      if ('gte' in cond) return row[key] >= cond.gte;
      return Object.entries(cond).every(([k, v]) => row[k] === v);
    }
    return row[key] === cond;
  });
}

function makeDb() {
  let seq = 0;
  const tables = {
    leads: [], organizations: [], revenueActions: [], followUpTasks: [],
    conversations: [], messages: [], auditLogs: [], whatsAppTemplates: [],
  };
  const delegate = (table, prefix) => ({
    create: async ({ data }) => {
      const row = { id: `${prefix}_${++seq}`, createdAt: now(), updatedAt: now(), ...data };
      tables[table].push(row);
      return row;
    },
    findUnique: async ({ where }) => tables[table].find((r) => matches(r, where)) || null,
    findFirst: async ({ where } = {}) => tables[table].find((r) => matches(r, where)) || null,
    findMany: async ({ where, orderBy, take } = {}) => {
      let rows = tables[table].filter((r) => matches(r, where));
      if (orderBy?.createdAt === 'asc') rows.sort((a, b) => a.createdAt - b.createdAt);
      if (orderBy?.scheduledAt === 'asc') rows.sort((a, b) => a.scheduledAt - b.scheduledAt);
      if (take) rows = rows.slice(0, take);
      return rows;
    },
    update: async ({ where, data }) => {
      const row = tables[table].find((r) => matches(r, where));
      if (!row) throw new Error(`Row not found in ${table}`);
      for (const [k, v] of Object.entries(data)) if (v !== undefined) row[k] = v;
      row.updatedAt = now();
      return row;
    },
    updateMany: async ({ where, data }) => {
      let count = 0;
      for (const row of tables[table]) {
        if (matches(row, where)) {
          for (const [k, v] of Object.entries(data)) if (v !== undefined) row[k] = v;
          count++;
        }
      }
      return { count };
    },
    deleteMany: async ({ where }) => {
      const before = tables[table].length;
      tables[table] = tables[table].filter((r) => !matches(r, where));
      return { count: before - tables[table].length };
    },
    count: async ({ where } = {}) => tables[table].filter((r) => matches(r, where)).length,
  });
  return {
    tables,
    lead: delegate('leads', 'lead'),
    organization: delegate('organizations', 'org'),
    revenueAction: delegate('revenueActions', 'act'),
    followUpTask: delegate('followUpTasks', 'task'),
    conversation: delegate('conversations', 'conv'),
    message: delegate('messages', 'msg'),
    auditLog: delegate('auditLogs', 'audit'),
    whatsAppTemplate: delegate('whatsAppTemplates', 'tpl'),
  };
}

function missingTableDb() {
  const err = Object.assign(new Error('The table `public.WhatsAppTemplate` does not exist in the current database.'), { code: 'P2021' });
  const boom = async () => { throw err; };
  return { whatsAppTemplate: { findMany: boom, findFirst: boom, create: boom, update: boom, deleteMany: boom } };
}

function approvedTemplate(overrides = {}) {
  return {
    id: 'tpl_1',
    organizationId: 'org_a',
    wabaId: WABA,
    name: 'lead_follow_up',
    language: 'en_US',
    category: 'UTILITY',
    status: 'APPROVED',
    purpose: 'LEAD_RECOVERY',
    bodyText: 'Hello {{1}}, following up on your enquiry with {{2}}. Reply here whenever you are ready.',
    bodyParams: [{ key: 'lead_first_name' }, { key: 'business_name' }],
    createdAt: now(),
    ...overrides,
  };
}

function seedOrgAndLead(db, { leadOverrides = {}, orgOverrides = {}, enquiryAgeMs = 0 } = {}) {
  db.tables.organizations.push({
    id: 'org_a', name: 'Acme Solar Ltd', slug: 'org_a',
    whatsappPhoneNumberId: 'pn_123', whatsappNumber: '+2348000000000',
    whatsappBusinessAccountId: WABA, qualificationPolicy: null,
    ...orgOverrides,
  });
  const lead = {
    id: 'lead_1', organizationId: 'org_a', name: 'Adaeze Okafor',
    email: 'adaeze@example.com', phone: '+2348012345678',
    message: 'I need solar panels for my shop in Yaba', source: 'Meta Lead Ads',
    status: 'NEW', buyingIntent: 72, optedOutOfMarketing: false,
    isArchived: false, mergedIntoLeadId: null, createdAt: now(), updatedAt: now(),
    ...leadOverrides,
  };
  db.tables.leads.push(lead);
  db.tables.conversations.push({
    id: 'conv_1', leadId: lead.id, organizationId: 'org_a', channel: 'WHATSAPP',
    status: 'ACTIVE', createdAt: now(), updatedAt: now(),
  });
  db.tables.messages.push({
    id: 'msg_1', conversationId: 'conv_1', senderType: 'PROSPECT',
    content: lead.message, status: 'DELIVERED',
    createdAt: new Date(clockMs - enquiryAgeMs), updatedAt: now(),
  });
  return lead;
}

function makeDeps(db, overrides = {}) {
  const state = { whatsappCalls: [], emailCalls: [], ...overrides };
  const deps = {
    now,
    getAiSettings: async () => ({ leadRecoveryAgent: true }),
    assertEntitlement: async () => ({}),
    recordUsage: async () => {},
    draftReply: async () => ({ draft: '', source: 'FALLBACK' }),
    sendWhatsApp: async (params) => {
      state.whatsappCalls.push(params);
      return { success: true, deliveryStatus: 'DRY_RUN_LOGGED', dryRun: true };
    },
    sendEmail: async (params) => {
      state.emailCalls.push(params);
      return { success: true };
    },
    getSubscriptionOperational: async () => true,
    findApprovedWhatsAppTemplates: (orgId, wabaId) =>
      registry.findApprovedLeadRecoveryTemplates(db, orgId, wabaId),
    verifyApprovedWhatsAppTemplate: (params) => registry.verifyApprovedTemplate(db, params),
  };
  return { deps, state };
}

// ---------------------------------------------------------------------------
// Registry validation + pure helpers
// ---------------------------------------------------------------------------
test('validateTemplateInput accepts a well-formed template and normalises params', () => {
  const ok = registry.validateTemplateInput({
    wabaId: WABA, name: 'lead_follow_up', language: 'en_US', category: 'utility',
    status: 'approved', purpose: 'lead_recovery',
    bodyText: 'Hello {{1}}, from {{2}}', bodyParams: 'lead_first_name, business_name',
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.value.category, 'UTILITY');
  assert.equal(ok.value.status, 'APPROVED');
  assert.deepEqual(ok.value.bodyParams, [{ key: 'lead_first_name' }, { key: 'business_name' }]);
});

test('validateTemplateInput rejects bad name, WABA, status and placeholder mismatch', () => {
  const base = {
    wabaId: WABA, name: 'lead_follow_up', language: 'en_US', category: 'UTILITY',
    status: 'APPROVED', purpose: 'LEAD_RECOVERY', bodyText: 'Hello {{1}}',
    bodyParams: [{ key: 'lead_first_name' }],
  };
  assert.equal(registry.validateTemplateInput({ ...base, name: 'Lead Follow Up' }).ok, false);
  assert.equal(registry.validateTemplateInput({ ...base, wabaId: 'abc' }).ok, false);
  assert.equal(registry.validateTemplateInput({ ...base, status: 'PAUSED' }).ok, false);
  assert.equal(registry.validateTemplateInput({ ...base, category: 'PROMO' }).ok, false);
  assert.equal(registry.validateTemplateInput({ ...base, bodyText: 'Hello {{1}} {{2}}' }).ok, false,
    'placeholder count must match declared params');
  assert.equal(registry.validateTemplateInput({ ...base, bodyText: 'Hello {{2}}' }).ok, false,
    'placeholders must be sequential from {{1}}');
  assert.equal(registry.validateTemplateInput({ ...base, bodyText: null }).ok, false,
    'Lead Recovery template with params needs body text for the approver');
});

test('Meta status mapping: only APPROVED is sendable', () => {
  assert.equal(registry.mapMetaTemplateStatus('APPROVED'), 'APPROVED');
  assert.equal(registry.mapMetaTemplateStatus('REJECTED'), 'REJECTED');
  for (const raw of ['PENDING', 'IN_APPEAL', 'PAUSED', 'DISABLED', 'PENDING_DELETION', '', null]) {
    assert.equal(registry.mapMetaTemplateStatus(raw), 'PENDING', `${raw} must not be sendable`);
  }
});

test('parseMetaMessageTemplate extracts body, params and rejection reason', () => {
  const parsed = registry.parseMetaMessageTemplate({
    id: '12345', name: 'lead_follow_up', language: 'en_US', category: 'UTILITY',
    status: 'APPROVED', rejected_reason: 'NONE',
    components: [
      { type: 'HEADER', text: 'Following up' },
      { type: 'BODY', text: 'Hello {{1}}, from {{2}}', example: { body_text: [['Adaeze', 'Acme']] } },
    ],
  });
  assert.equal(parsed.bodyText, 'Hello {{1}}, from {{2}}');
  assert.equal(parsed.paramCount, 2);
  assert.equal(parsed.rejectionReason, null);
  assert.equal(registry.parseMetaMessageTemplate({ name: 'Bad Name', language: 'en_US' }), null);
});

test('resolveTemplateForLead fills only known keys and only when APPROVED', () => {
  const ctx = { leadName: 'Adaeze Okafor', businessName: 'Acme Solar Ltd' };
  const resolved = registry.resolveTemplateForLead(approvedTemplate(), ctx);
  assert.deepEqual(resolved.paramValues, ['Adaeze', 'Acme Solar Ltd']);
  assert.equal(
    resolved.renderedText,
    'Hello Adaeze, following up on your enquiry with Acme Solar Ltd. Reply here whenever you are ready.'
  );
  assert.equal(registry.resolveTemplateForLead(approvedTemplate({ status: 'PENDING' }), ctx), null);
  assert.equal(registry.resolveTemplateForLead(approvedTemplate({ status: 'REJECTED' }), ctx), null);
  assert.equal(
    registry.resolveTemplateForLead(
      approvedTemplate({ bodyParams: [{ key: 'lead_first_name' }, { key: 'price_quote' }] }), ctx),
    null, 'unknown parameter key is never guessed');
  assert.equal(registry.resolveTemplateForLead(approvedTemplate({ bodyText: null }), ctx), null);
});

// ---------------------------------------------------------------------------
// Missing-table failure isolation
// ---------------------------------------------------------------------------
test('missing registry table degrades soft on reads, closed on sends', async () => {
  const db = missingTableDb();
  assert.deepEqual(await registry.listTemplates(db, 'org_a'), { templates: [], setupRequired: true });
  assert.deepEqual(await registry.findApprovedLeadRecoveryTemplates(db, 'org_a', WABA), []);
  assert.equal(await registry.verifyApprovedTemplate(db, { organizationId: 'org_a', templateId: 'tpl_1', wabaId: WABA }), false);
  assert.equal(await registry.isTemplateSendApproved(db, {
    organizationId: 'org_a', wabaId: WABA, templateName: 'lead_follow_up', templateLanguage: 'en_US',
  }), false);
  const sync = await registry.syncTemplatesFromMeta(db, {
    organizationId: 'org_a', wabaId: WABA, accessToken: 'token',
    fetchFn: async () => { throw new Error('must not be called before setup check'); },
  });
  assert.equal(sync.setupRequired, true);
});

// ---------------------------------------------------------------------------
// Meta sync
// ---------------------------------------------------------------------------
test('sync upserts Meta templates, preserving local purpose and param keys', async () => {
  const db = makeDb();
  db.tables.whatsAppTemplates.push(approvedTemplate({ status: 'PENDING', rawMetaStatus: 'PENDING' }));
  const fetchFn = async (url, opts) => {
    assert.ok(url.includes(`/${WABA}/message_templates`));
    assert.equal(opts.headers.Authorization, 'Bearer test-token');
    return {
      ok: true,
      json: async () => ({
        data: [
          {
            id: 'm1', name: 'lead_follow_up', language: 'en_US', category: 'UTILITY',
            status: 'APPROVED',
            components: [{ type: 'BODY', text: 'Hello {{1}}, following up on your enquiry with {{2}}. Reply here whenever you are ready.' }],
          },
          {
            id: 'm2', name: 'promo_blast', language: 'en_US', category: 'MARKETING',
            status: 'PAUSED',
            components: [{ type: 'BODY', text: 'Hello {{1}}, a promo for you.' }],
          },
        ],
      }),
    };
  };
  const result = await registry.syncTemplatesFromMeta(db, {
    organizationId: 'org_a', wabaId: WABA, accessToken: 'test-token', fetchFn, now,
  });
  assert.deepEqual(
    { fetched: result.fetched, created: result.created, updated: result.updated, approved: result.approved, pending: result.pending },
    { fetched: 2, created: 1, updated: 1, approved: 1, pending: 1 }
  );
  const [existing, created] = db.tables.whatsAppTemplates;
  assert.equal(existing.status, 'APPROVED', 'Meta approval lands on the existing row');
  assert.equal(existing.purpose, 'LEAD_RECOVERY', 'local purpose preserved across sync');
  assert.deepEqual(existing.bodyParams, [{ key: 'lead_first_name' }, { key: 'business_name' }],
    'local parameter keys preserved while count matches');
  assert.equal(created.purpose, 'GENERAL', 'new synced templates are not agent-usable until an admin opts in');
  assert.deepEqual(created.bodyParams, [{ key: 'param_1' }]);
  assert.equal(created.status, 'PENDING', 'PAUSED at Meta is never APPROVED here');
  assert.equal(created.rawMetaStatus, 'PAUSED');
});

// ---------------------------------------------------------------------------
// Agent #1 out-of-window behaviour
// ---------------------------------------------------------------------------
test('out-of-window first touch queues as APPROVED template; approve sends template components', async () => {
  const db = makeDb();
  seedOrgAndLead(db, { enquiryAgeMs: 2 * DAY }); // window closed
  db.tables.whatsAppTemplates.push(approvedTemplate());
  const { deps, state } = makeDeps(db);

  const started = await service.maybeStartLeadRecoveryChain(db, deps, 'lead_1');
  assert.equal(started.started, true);
  const [action] = db.tables.revenueActions;
  assert.equal(action.status, 'PENDING', 'Tier 3: queued for human approval, nothing sent');
  assert.equal(action.payload.channel, 'WHATSAPP');
  assert.equal(action.payload.whatsappTemplate.name, 'lead_follow_up');
  assert.deepEqual(action.payload.whatsappTemplate.paramValues, ['Adaeze', 'Acme Solar Ltd']);
  assert.equal(
    action.payload.draftText,
    'Hello Adaeze, following up on your enquiry with Acme Solar Ltd. Reply here whenever you are ready.',
    'approver sees exactly what the prospect receives');
  assert.equal(state.whatsappCalls.length, 0);

  const approved = await service.approveAgentAction(db, deps, {
    organizationId: 'org_a', userId: 'user_1', actionId: action.id,
  });
  assert.deepEqual(approved, { success: true, sent: true });
  assert.equal(state.whatsappCalls.length, 1);
  const call = state.whatsappCalls[0];
  assert.equal(call.messageType, 'template');
  assert.equal(call.templateName, 'lead_follow_up');
  assert.equal(call.templateLanguage, 'en_US');
  assert.deepEqual(call.templateComponents, [
    { type: 'body', parameters: [{ type: 'text', text: 'Adaeze' }, { type: 'text', text: 'Acme Solar Ltd' }] },
  ]);
  assert.equal(state.emailCalls.length, 0);
});

test('PENDING, REJECTED, wrong-WABA and unknown-param templates are never selected', async () => {
  for (const bad of [
    approvedTemplate({ status: 'PENDING' }),
    approvedTemplate({ status: 'REJECTED' }),
    approvedTemplate({ wabaId: '999999999999999' }),
    approvedTemplate({ purpose: 'GENERAL' }),
    approvedTemplate({ bodyParams: [{ key: 'lead_first_name' }, { key: 'price_quote' }] }),
    approvedTemplate({ organizationId: 'org_other' }),
  ]) {
    const db = makeDb();
    seedOrgAndLead(db, { enquiryAgeMs: 2 * DAY });
    db.tables.whatsAppTemplates.push(bad);
    const { deps, state } = makeDeps(db);
    await service.maybeStartLeadRecoveryChain(db, deps, 'lead_1');
    const [action] = db.tables.revenueActions;
    assert.equal(action.payload.channel, 'EMAIL',
      `template status=${bad.status} waba=${bad.wabaId} purpose=${bad.purpose} must fall back to email`);
    assert.equal(action.payload.whatsappTemplate ?? null, null);
    assert.equal(state.whatsappCalls.length, 0);
  }
});

test('out-of-window WhatsApp-only lead with no approved template fails visibly, sends nothing', async () => {
  const db = makeDb();
  seedOrgAndLead(db, {
    enquiryAgeMs: 2 * DAY,
    leadOverrides: { email: 'lead_1@inbound.whatsapp.internal' },
  });
  const { deps, state } = makeDeps(db);
  await service.maybeStartLeadRecoveryChain(db, deps, 'lead_1');
  const [action] = db.tables.revenueActions;
  assert.equal(action.status, 'FAILED');
  assert.match(action.result, /no approved template registered/);
  assert.equal(state.whatsappCalls.length + state.emailCalls.length, 0);
});

test('template revoked between queue and approval blocks the send', async () => {
  const db = makeDb();
  seedOrgAndLead(db, { enquiryAgeMs: 2 * DAY });
  db.tables.whatsAppTemplates.push(approvedTemplate());
  const { deps, state } = makeDeps(db);
  await service.maybeStartLeadRecoveryChain(db, deps, 'lead_1');
  const [action] = db.tables.revenueActions;
  db.tables.whatsAppTemplates[0].status = 'REJECTED'; // Meta/admin revokes after queueing

  const approved = await service.approveAgentAction(db, deps, {
    organizationId: 'org_a', userId: 'user_1', actionId: action.id,
  });
  assert.equal(approved.success, true);
  assert.equal(approved.sent, false);
  assert.equal(state.whatsappCalls.length, 0, 'revoked template never sends');
  assert.equal(action.status, 'FAILED');
  assert.equal(action.payload.stopReason, 'TEMPLATE_NOT_APPROVED');
});

test('editing a template touch at approval is refused; action stays pending', async () => {
  const db = makeDb();
  seedOrgAndLead(db, { enquiryAgeMs: 2 * DAY });
  db.tables.whatsAppTemplates.push(approvedTemplate());
  const { deps, state } = makeDeps(db);
  await service.maybeStartLeadRecoveryChain(db, deps, 'lead_1');
  const [action] = db.tables.revenueActions;

  const result = await service.approveAgentAction(db, deps, {
    organizationId: 'org_a', userId: 'user_1', actionId: action.id,
    editedText: 'Hello Adaeze, special price just for you!',
  });
  assert.equal(result.success, false);
  assert.match(result.error, /cannot be edited/);
  assert.equal(action.status, 'PENDING');
  assert.equal(state.whatsappCalls.length, 0);
});

test('hard stops intact for template touches: opt-out cancels, send hours queue', async () => {
  // Opt-out before approval: pre-send stop cancels, nothing sends.
  {
    const db = makeDb();
    seedOrgAndLead(db, { enquiryAgeMs: 2 * DAY });
    db.tables.whatsAppTemplates.push(approvedTemplate());
    const { deps, state } = makeDeps(db);
    await service.maybeStartLeadRecoveryChain(db, deps, 'lead_1');
    const [action] = db.tables.revenueActions;
    db.tables.leads[0].optedOutOfMarketing = true;
    const approved = await service.approveAgentAction(db, deps, {
      organizationId: 'org_a', userId: 'user_1', actionId: action.id,
    });
    assert.equal(approved.sent, false);
    assert.equal(state.whatsappCalls.length, 0);
  }
  // Approval at 23:00 Lagos queues for the next 08:00 window.
  {
    const db = makeDb();
    seedOrgAndLead(db, { enquiryAgeMs: 2 * DAY });
    db.tables.whatsAppTemplates.push(approvedTemplate());
    const { deps, state } = makeDeps(db);
    await service.maybeStartLeadRecoveryChain(db, deps, 'lead_1');
    const [action] = db.tables.revenueActions;
    clockMs = new Date('2026-01-05T22:00:00.000Z').getTime(); // 23:00 Lagos
    const approved = await service.approveAgentAction(db, deps, {
      organizationId: 'org_a', userId: 'user_1', actionId: action.id,
    });
    assert.equal(approved.queuedForWindow, true);
    assert.equal(state.whatsappCalls.length, 0, 'no template leaves outside 08:00-20:00');
    // Executor next morning sends it (template still approved).
    clockMs = new Date('2026-01-06T07:30:00.000Z').getTime(); // 08:30 Lagos
    const tick = await service.runLeadRecoveryExecutor(db, deps);
    assert.equal(tick.sentFromWindow, 1);
    assert.equal(state.whatsappCalls.length, 1);
    assert.equal(state.whatsappCalls[0].messageType, 'template');
  }
});

test('in-window touch stays free-form even when an approved template exists', async () => {
  const db = makeDb();
  seedOrgAndLead(db, { enquiryAgeMs: 1 * HOUR }); // window open
  db.tables.whatsAppTemplates.push(approvedTemplate());
  const { deps, state } = makeDeps(db);
  await service.maybeStartLeadRecoveryChain(db, deps, 'lead_1');
  const [action] = db.tables.revenueActions;
  assert.equal(action.payload.channel, 'WHATSAPP');
  assert.equal(action.payload.whatsappTemplate ?? null, null);
  await service.approveAgentAction(db, deps, {
    organizationId: 'org_a', userId: 'user_1', actionId: action.id,
  });
  assert.equal(state.whatsappCalls[0].messageType, undefined, 'free-form inside the window');
});

// ---------------------------------------------------------------------------
// Static wiring
// ---------------------------------------------------------------------------
test('wiring: schema, migration, admin API, settings UI, panel, sender check', () => {
  const schema = read('prisma/schema.prisma');
  assert.ok(schema.includes('model WhatsAppTemplate'));
  assert.ok(schema.includes('@@unique([organizationId, wabaId, name, language])'));
  assert.ok(schema.includes('whatsAppTemplates    WhatsAppTemplate[]'));

  const migration = read('prisma/migrations/20261213_whatsapp_template_registry/migration.sql');
  assert.ok(migration.includes('CREATE TABLE IF NOT EXISTS "WhatsAppTemplate"'), 'idempotent for Supabase');
  assert.ok(migration.includes('WhatsAppTemplate_organizationId_fkey'));

  const api = read('src/app/api/integrations/whatsapp/templates/route.ts');
  assert.ok(api.includes('requireIntegrationManager'), 'admin CRUD is manager-guarded');
  assert.ok(api.includes('setupRequired'), 'missing table is reported, not a 500');
  for (const method of ['export async function GET', 'export async function POST',
    'export async function PATCH', 'export async function DELETE']) {
    assert.ok(api.includes(method), `${method} exists`);
  }
  const sync = read('src/app/api/integrations/whatsapp/templates/sync/route.ts');
  assert.ok(sync.includes('syncTemplatesFromMeta') && sync.includes('requireIntegrationManager'));

  const settings = read('src/app/(saas)/settings/page.tsx');
  assert.ok(settings.includes('WhatsAppTemplateRegistryCard'));
  assert.ok(settings.includes('canManageTemplates'));
  const card = read('src/app/(saas)/settings/WhatsAppTemplateRegistryCard.tsx');
  assert.ok(card.includes('Sync templates from Meta'));
  assert.ok(card.includes('min-h-12'), 'mobile tap targets');
  assert.ok(card.includes('setupRequired'));

  const panel = read('src/components/revenue-engine/AgentApprovalPanel.tsx');
  assert.ok(panel.includes('whatsappTemplate'));
  assert.ok(panel.includes('readOnly={isTemplate}'), 'template text locked in approval panel');

  const sender = read('src/lib/whatsapp.ts');
  assert.ok(sender.includes('isTemplateSendApproved'), 'sender re-checks registry approval');
  const runtime = read('src/lib/agents/lead-recovery/runtime.ts');
  assert.ok(runtime.includes('findApprovedLeadRecoveryTemplates'));
  assert.ok(runtime.includes('verifyApprovedTemplate'));
});
