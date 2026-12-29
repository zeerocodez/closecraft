/**
 * AG-1 Lead Recovery Agent — acceptance tests (Agentic Platform Plan §5.8).
 *
 * Behavioural tests drive the real service (src/lib/agents/lead-recovery/
 * service.ts) with an in-memory fake db and fake deps (senders,
 * entitlement, settings, subscription) — the repo's acceptance style.
 * No live database, network or LLM is touched.
 *
 * §5.8 mapping:
 *   1  baseline/build/lint — proven by the build report, plus static
 *      wiring checks here (schedules, hooks, schema, kill-switch default).
 *   2  new lead → exactly one AGENT_FIRST_RESPONSE, no invented facts.
 *   3  approve → exactly one send; re-approve/executor re-run → still one.
 *   4  reject → no send, cadence cancelled, reason + draft preserved.
 *   5  inbound reply mid-cadence → stop + HUMAN hand-off action.
 *   6  opt-out / STOP → no actions; existing chain cancelled.
 *   7  out-of-window, no template → email fallback, no free-form WhatsApp.
 *   8  expired trial → PAUSED; entitlement exhausted → drafting stops.
 *   9  kill switch → no new actions; pending cancelled with reason.
 *   10 tenant isolation → cross-org approval refused; drafts org-scoped.
 *   11 mobile — static checks on the approval panel (≥48px targets).
 *   12 report — delivered as AGENT1_REPORT.md (not a test).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('tsx/cjs');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const service = require('../src/lib/agents/lead-recovery/service.ts');
const { parseAiSettings, DEFAULT_AI_SETTINGS } = require('../src/lib/ai/settings.ts');

// ---------------------------------------------------------------------------
// Controllable clock — shared by the fake db (row timestamps) and deps.now
// ---------------------------------------------------------------------------
let clockMs = new Date('2026-01-05T09:00:00.000Z').getTime(); // 10:00 Lagos (UTC+1) — inside send hours
const now = () => new Date(clockMs);
const advance = (ms) => { clockMs += ms; };
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

// ---------------------------------------------------------------------------
// In-memory fake db implementing the Prisma surface the service uses
// ---------------------------------------------------------------------------
function matches(row, where) {
  return Object.entries(where || {}).every(([key, cond]) => {
    if (cond && typeof cond === 'object' && !(cond instanceof Date) && !Array.isArray(cond)) {
      if (Array.isArray(cond.in)) return cond.in.includes(row[key]);
      if (Array.isArray(cond.notIn)) return !cond.notIn.includes(row[key]);
      if ('not' in cond) return row[key] !== cond.not;
      if ('gt' in cond) return row[key] > cond.gt;
      if ('gte' in cond) return row[key] >= cond.gte;
      if ('lt' in cond) return row[key] < cond.lt;
      if ('lte' in cond) return row[key] <= cond.lte;
      return Object.entries(cond).every(([k, v]) => row[k] === v);
    }
    return row[key] === cond;
  });
}

function makeFakeDb() {
  let seq = 0;
  const nextId = (p) => `${p}_${++seq}`;
  const tables = {
    leads: [],
    organizations: [],
    revenueActions: [],
    followUpTasks: [],
    conversations: [],
    messages: [],
    auditLogs: [],
  };

  const delegate = (table, prefix) => ({
    create: async ({ data }) => {
      const row = { id: nextId(prefix), createdAt: now(), updatedAt: now(), ...data };
      tables[table].push(row);
      return row;
    },
    findUnique: async ({ where }) => tables[table].find((r) => matches(r, where)) || null,
    findFirst: async ({ where, orderBy } = {}) => {
      const rows = tables[table].filter((r) => matches(r, where));
      if (orderBy?.createdAt === 'desc') rows.sort((a, b) => b.createdAt - a.createdAt);
      return rows[0] || null;
    },
    findMany: async ({ where, orderBy, take } = {}) => {
      let rows = tables[table].filter((r) => matches(r, where));
      if (orderBy?.createdAt === 'asc') rows.sort((a, b) => a.createdAt - b.createdAt);
      if (orderBy?.createdAt === 'desc') rows.sort((a, b) => b.createdAt - a.createdAt);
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
          row.updatedAt = now();
          count++;
        }
      }
      return { count };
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
  };
}

// ---------------------------------------------------------------------------
// Fake deps
// ---------------------------------------------------------------------------
function makeDeps(overrides = {}) {
  const state = {
    agentEnabled: true,
    operational: true,
    entitlementError: null,
    draftBehaviour: 'template', // 'template' | 'ai' | 'invented' | 'throw'
    whatsappCalls: [],
    emailCalls: [],
    usage: [],
    draftCalls: 0,
    ...overrides,
  };
  const deps = {
    now,
    getAiSettings: async () => ({ leadRecoveryAgent: state.agentEnabled }),
    assertEntitlement: async () => {
      if (state.entitlementError) throw state.entitlementError;
      return {};
    },
    recordUsage: async (p) => { state.usage.push(p); },
    draftReply: async (input) => {
      state.draftCalls++;
      if (state.draftBehaviour === 'throw') throw new Error('LLM down');
      if (state.draftBehaviour === 'ai') {
        return {
          draft: `Hello ${input.leadName.split(' ')[0]}, thanks for your enquiry — happy to walk you through the next step whenever you are ready.`,
          source: 'AI',
        };
      }
      if (state.draftBehaviour === 'invented') {
        return { draft: 'Hello, we can offer you the full package for ₦250,000 with a 20% discount today only.', source: 'AI' };
      }
      return { draft: '', source: 'FALLBACK' }; // empty → service uses its template
    },
    sendWhatsApp: async (params) => {
      state.whatsappCalls.push(params);
      return { success: true, deliveryStatus: 'DRY_RUN_LOGGED', dryRun: true };
    },
    sendEmail: async (params) => {
      state.emailCalls.push(params);
      return { success: true };
    },
    getSubscriptionOperational: async () => state.operational,
  };
  return { deps, state };
}

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------
async function seedOrg(db, { id = 'org_a', name = 'Acme Solar Ltd' } = {}) {
  const org = { id, name, slug: id, whatsappPhoneNumberId: 'pn_123', whatsappNumber: '+2348000000000', qualificationPolicy: null };
  db.tables.organizations.push(org);
  return org;
}

async function seedLead(db, overrides = {}) {
  const lead = {
    id: 'lead_1',
    organizationId: 'org_a',
    name: 'Adaeze Okafor',
    email: 'adaeze@example.com',
    phone: '+2348012345678',
    message: 'I need solar panels for my shop in Yaba',
    source: 'Meta Lead Ads',
    status: 'NEW',
    buyingIntent: 72,
    aiAssessment: 'Shop owner asking about solar installation.',
    nextStepsRecommendation: 'Reply and offer a site survey.',
    nextAction: null,
    optedOutOfMarketing: false,
    isArchived: false,
    mergedIntoLeadId: null,
    createdAt: now(),
    updatedAt: now(),
    ...overrides,
  };
  db.tables.leads.push(lead);
  // The enquiry thread the Revenue Engine creates: conversation + the
  // prospect's own message (this is what opens the WhatsApp window).
  const conv = {
    id: `conv_${lead.id}`,
    leadId: lead.id,
    organizationId: lead.organizationId,
    channel: 'WHATSAPP',
    status: 'ACTIVE',
    createdAt: now(),
    updatedAt: now(),
  };
  db.tables.conversations.push(conv);
  db.tables.messages.push({
    id: `msg_enquiry_${lead.id}`,
    conversationId: conv.id,
    senderType: 'PROSPECT',
    content: lead.message,
    status: 'DELIVERED',
    createdAt: now(),
    updatedAt: now(),
  });
  return lead;
}

async function agentActions(db, leadId) {
  return db.tables.revenueActions.filter(
    (a) => a.leadId === leadId && a.source === 'LEAD_RECOVERY_AGENT'
  );
}

require('node:test').beforeEach(() => {
  clockMs = new Date('2026-01-05T09:00:00.000Z').getTime(); // Mon 10:00 Lagos
});

// ---------------------------------------------------------------------------
// §5.8.1 — static wiring (baseline/build evidence lives in the report)
// ---------------------------------------------------------------------------
test('wiring: schedules, hooks, schema, defaults', () => {
  const vercel = JSON.parse(read('vercel.json'));
  const engineCron = vercel.crons.find((c) => c.path === '/api/cron/engine');
  const followCron = vercel.crons.find((c) => c.path === '/api/cron/follow-ups');
  assert.equal(engineCron.schedule, '0 0 * * *', 'engine executor runs daily (Vercel plan cron limits; first response is event-driven via Inngest, cadence is +1d/+3d/+7d)');
  assert.equal(followCron.schedule, '0 9 * * *', 'follow-ups cron is scheduled daily');

  assert.ok(read('src/lib/revenue-engine/engine.ts').includes('maybeStartLeadRecoveryForLead'),
    'first response is created in the qualification run');
  const webhook = read('src/app/api/webhooks/whatsapp/route.ts');
  assert.ok(webhook.includes('handleLeadRecoveryInboundReply'), 'webhook hands off on reply');
  assert.ok(webhook.includes('cancelLeadRecoveryChain'), 'webhook cancels the chain on opt-out');
  assert.ok(read('src/app/api/cron/engine/route.ts').includes('runLeadRecoveryTick'),
    'engine cron runs the agent executor');
  assert.ok(/actionType: \{ notIn: \['AGENT_TOUCH'/.test(read('src/app/api/cron/follow-ups/route.ts')),
    'legacy follow-ups cron never executes agent timers (booking tasks excluded alongside)');
  assert.ok(read('prisma/schema.prisma').includes('payload          Json?'),
    'RevenueAction.payload exists');
  assert.ok(fs.existsSync(path.join(ROOT, 'prisma/migrations/20261203_lead_recovery_agent_payload/migration.sql')),
    'payload migration exists');
  assert.equal(DEFAULT_AI_SETTINGS.leadRecoveryAgent, false, 'agent flag defaults OFF');
  assert.equal(parseAiSettings({ leadRecoveryAgent: true }).leadRecoveryAgent, true);
  assert.equal(parseAiSettings(null).leadRecoveryAgent, false);
});

// ---------------------------------------------------------------------------
// §5.8.2 — new lead → exactly one first-response action, no invented facts
// ---------------------------------------------------------------------------
test('new lead queues exactly one first-response action with a clean draft', async () => {
  const db = makeFakeDb();
  await seedOrg(db);
  await seedLead(db);
  const { deps } = makeDeps();

  const result = await service.maybeStartLeadRecoveryChain(db, deps, 'lead_1');
  assert.equal(result.started, true);

  const actions = await agentActions(db, 'lead_1');
  assert.equal(actions.length, 1);
  const [action] = actions;
  assert.equal(action.type, 'AGENT_FIRST_RESPONSE');
  assert.equal(action.status, 'PENDING');
  assert.equal(action.recommendedActor, 'AI');
  assert.equal(action.payload.channel, 'WHATSAPP');
  assert.equal(action.payload.state, 'AWAITING_APPROVAL');
  assert.ok(action.payload.draftText.includes('Acme Solar Ltd'));
  assert.ok(!/₦|NGN/.test(action.payload.draftText), 'draft contains no price');
  assert.equal(action.payload.factCheck, 'PASS');

  // Idempotent chain start: a second qualification run changes nothing.
  const again = await service.maybeStartLeadRecoveryChain(db, deps, 'lead_1');
  assert.equal(again.started, false);
  assert.equal((await agentActions(db, 'lead_1')).length, 1);
});

test('an AI draft that invents a price is blocked and replaced by the template', async () => {
  const db = makeFakeDb();
  await seedOrg(db);
  await seedLead(db);
  const { deps } = makeDeps({ draftBehaviour: 'invented' });

  await service.maybeStartLeadRecoveryChain(db, deps, 'lead_1');
  const [action] = await agentActions(db, 'lead_1');
  assert.equal(action.payload.factCheck, 'BLOCKED_INVENTED_FACT');
  assert.ok(!action.payload.draftText.includes('250,000'), 'invented price is not in the queued draft');
  assert.ok(!action.payload.draftText.includes('discount'));
});

test('findInventedFacts only flags facts absent from the tenant corpus', () => {
  assert.deepEqual(service.findInventedFacts('Our survey fee is ₦50,000', ['the fee is ₦50,000 per survey']), []);
  assert.deepEqual(service.findInventedFacts('It costs ₦75,000', ['no prices here']).length, 1);
  assert.equal(service.findInventedFacts('Get 20% off today', ['we offered 20% off']).length, 0);
  assert.equal(service.findInventedFacts('Guaranteed results', ['sales help']).length, 1);
});

// ---------------------------------------------------------------------------
// §5.8.3 — approve → exactly one send, idempotent under re-runs
// ---------------------------------------------------------------------------
test('approve sends exactly once; re-approve and executor re-runs cannot re-send', async () => {
  const db = makeFakeDb();
  await seedOrg(db);
  await seedLead(db);
  const { deps, state } = makeDeps();

  await service.maybeStartLeadRecoveryChain(db, deps, 'lead_1');
  const [action] = await agentActions(db, 'lead_1');

  const approved = await service.approveAgentAction(db, deps, {
    organizationId: 'org_a', userId: 'user_1', actionId: action.id,
  });
  assert.equal(approved.success, true);
  assert.equal(approved.sent, true);
  assert.equal(state.whatsappCalls.length, 1);
  assert.equal(state.whatsappCalls[0].text, action.payload.draftText);

  const after = await db.revenueAction.findUnique({ where: { id: action.id } });
  assert.equal(after.status, 'COMPLETED');
  assert.equal(after.payload.decidedByUserId, 'user_1');
  assert.equal(after.payload.edited, false);

  // The cadence advanced: one QUEUED follow-up + one AGENT_TOUCH timer.
  const all = await agentActions(db, 'lead_1');
  const queued = all.filter((a) => a.status === 'QUEUED');
  assert.equal(queued.length, 1);
  assert.equal(queued[0].payload.touchIndex, 1);
  const tasks = db.tables.followUpTasks.filter((t) => t.actionType === 'AGENT_TOUCH');
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].scheduledFor.getTime(), clockMs + DAY);

  // Second approval attempt is refused; executor ticks send nothing more.
  const again = await service.approveAgentAction(db, deps, {
    organizationId: 'org_a', userId: 'user_1', actionId: action.id,
  });
  assert.equal(again.success, false);
  await service.runLeadRecoveryExecutor(db, deps);
  assert.equal(state.whatsappCalls.length, 1);
});

test('a duplicate action carrying the same send key can never send twice', async () => {
  const db = makeFakeDb();
  await seedOrg(db);
  await seedLead(db);
  const { deps, state } = makeDeps();

  await service.maybeStartLeadRecoveryChain(db, deps, 'lead_1');
  const [action] = await agentActions(db, 'lead_1');
  await service.approveAgentAction(db, deps, { organizationId: 'org_a', userId: 'user_1', actionId: action.id });
  assert.equal(state.whatsappCalls.length, 1);

  // Simulate a duplicated queue row for the same touch (same send key).
  const dupe = await db.revenueAction.create({
    data: {
      organizationId: 'org_a', leadId: 'lead_1', type: 'AGENT_FIRST_RESPONSE',
      priority: 50, recommendedActor: 'AI', status: 'PENDING', source: 'LEAD_RECOVERY_AGENT',
      payload: {
        agent: 'LEAD_RECOVERY', version: 1, touchIndex: 0, channel: 'WHATSAPP',
        state: 'AWAITING_APPROVAL', draftText: action.payload.draftText,
        draftSource: 'TEMPLATE', sendKey: action.payload.sendKey,
        expiresAt: new Date(clockMs + DAY).toISOString(),
      },
    },
  });
  const outcome = await service.approveAgentAction(db, deps, {
    organizationId: 'org_a', userId: 'user_1', actionId: dupe.id,
  });
  assert.equal(outcome.success, true);
  assert.equal(outcome.sent, false, 'duplicate was blocked, not sent');
  assert.equal(state.whatsappCalls.length, 1);
  const dupeAfter = await db.revenueAction.findUnique({ where: { id: dupe.id } });
  assert.equal(dupeAfter.status, 'CANCELLED');
});

test('edited approval sends the human text and preserves the agent draft', async () => {
  const db = makeFakeDb();
  await seedOrg(db);
  await seedLead(db);
  const { deps, state } = makeDeps();

  await service.maybeStartLeadRecoveryChain(db, deps, 'lead_1');
  const [action] = await agentActions(db, 'lead_1');
  const originalDraft = action.payload.draftText;

  const res = await service.approveAgentAction(db, deps, {
    organizationId: 'org_a', userId: 'user_9', actionId: action.id,
    editedText: 'Hello Adaeze, this is Ngozi from Acme Solar — I will personally handle your survey booking.',
  });
  assert.equal(res.sent, true);
  assert.equal(state.whatsappCalls[0].text, 'Hello Adaeze, this is Ngozi from Acme Solar — I will personally handle your survey booking.');
  const after = await db.revenueAction.findUnique({ where: { id: action.id } });
  assert.equal(after.payload.draftText, originalDraft, 'original AI draft is preserved');
  assert.equal(after.payload.edited, true);
  assert.equal(after.payload.finalText.includes('Ngozi'), true);
});

// ---------------------------------------------------------------------------
// §5.8.4 — reject: no send, cadence cancelled, reason + draft preserved
// ---------------------------------------------------------------------------
test('reject sends nothing, cancels the cadence and preserves the draft + reason', async () => {
  const db = makeFakeDb();
  await seedOrg(db);
  await seedLead(db);
  const { deps, state } = makeDeps();

  await service.maybeStartLeadRecoveryChain(db, deps, 'lead_1');
  const [action] = await agentActions(db, 'lead_1');
  const draft = action.payload.draftText;

  const res = await service.rejectAgentAction(db, deps, {
    organizationId: 'org_a', userId: 'user_1', actionId: action.id, reason: 'Tone is wrong for this client',
  });
  assert.equal(res.success, true);
  assert.equal(state.whatsappCalls.length, 0);
  assert.equal(state.emailCalls.length, 0);

  const after = await db.revenueAction.findUnique({ where: { id: action.id } });
  assert.equal(after.status, 'CANCELLED');
  assert.ok(after.cancellationReason.includes('Tone is wrong for this client'));
  assert.equal(after.payload.draftText, draft);
  assert.equal(after.payload.decidedByUserId, 'user_1');

  // The chain is stopped: it never restarts for this lead.
  const restart = await service.maybeStartLeadRecoveryChain(db, deps, 'lead_1');
  assert.equal(restart.started, false);
});

// ---------------------------------------------------------------------------
// §5.8.5 — inbound reply mid-cadence → stop + human hand-off
// ---------------------------------------------------------------------------
test('a prospect reply mid-cadence cancels pending touches and creates a HUMAN respond action', async () => {
  const db = makeFakeDb();
  await seedOrg(db);
  await seedLead(db);
  const { deps, state } = makeDeps();

  await service.maybeStartLeadRecoveryChain(db, deps, 'lead_1');
  const [first] = await agentActions(db, 'lead_1');
  await service.approveAgentAction(db, deps, { organizationId: 'org_a', userId: 'user_1', actionId: first.id });
  assert.equal(state.whatsappCalls.length, 1);

  // Prospect replies before touch 1 falls due.
  advance(12 * HOUR);
  db.tables.messages.push({
    id: 'msg_reply', conversationId: 'conv_lead_1', senderType: 'PROSPECT',
    content: 'Thanks — how much for a full installation?', status: 'DELIVERED',
    createdAt: now(), updatedAt: now(),
  });

  const handoff = await service.handleInboundReply(db, deps, { organizationId: 'org_a', leadId: 'lead_1' });
  assert.equal(handoff.handedOff, true);

  const all = await agentActions(db, 'lead_1');
  const queued = all.filter((a) => a.type === 'AGENT_FOLLOW_UP');
  assert.equal(queued.length, 1);
  assert.equal(queued[0].status, 'CANCELLED');
  const respond = all.filter((a) => a.type === 'RESPOND' && a.recommendedActor === 'HUMAN' && a.status === 'PENDING');
  assert.equal(respond.length, 1);
  const tasks = db.tables.followUpTasks.filter((t) => t.actionType === 'AGENT_TOUCH');
  assert.equal(tasks[0].status, 'CANCELLED');

  // No further agent touches are ever drafted or sent for this lead.
  advance(30 * DAY);
  await service.runLeadRecoveryExecutor(db, deps);
  assert.equal(state.whatsappCalls.length, 1);
  assert.equal(state.emailCalls.length, 0);
});

// ---------------------------------------------------------------------------
// §5.8.6 — opt-out leads get nothing; a STOP mid-chain cancels everything
// ---------------------------------------------------------------------------
test('opted-out leads never start; opting out mid-chain cancels pending touches', async () => {
  const db = makeFakeDb();
  await seedOrg(db);
  await seedLead(db, { id: 'lead_out', optedOutOfMarketing: true });
  const { deps, state } = makeDeps();

  const res = await service.maybeStartLeadRecoveryChain(db, deps, 'lead_out');
  assert.equal(res.started, false);
  assert.equal(res.reason, 'OPTED_OUT');
  assert.equal((await agentActions(db, 'lead_out')).length, 0);

  // Second lead: chain starts, then the prospect opts out (webhook sets
  // the flag); the executor must cancel instead of drafting.
  await seedLead(db, { id: 'lead_2' });
  await service.maybeStartLeadRecoveryChain(db, deps, 'lead_2');
  const [first] = await agentActions(db, 'lead_2');
  await service.approveAgentAction(db, deps, { organizationId: 'org_a', userId: 'user_1', actionId: first.id });
  const lead2 = db.tables.leads.find((l) => l.id === 'lead_2');
  lead2.optedOutOfMarketing = true;

  advance(2 * DAY);
  await service.runLeadRecoveryExecutor(db, deps);
  const followUps = (await agentActions(db, 'lead_2')).filter((a) => a.type === 'AGENT_FOLLOW_UP');
  assert.equal(followUps[0].status, 'CANCELLED');
  assert.equal(state.whatsappCalls.length, 1, 'only the pre-opt-out send happened');
});

// ---------------------------------------------------------------------------
// §5.8.7 — out-of-window with no template → email fallback action
// ---------------------------------------------------------------------------
test('out-of-window lead falls back to email; free-form WhatsApp is never attempted', async () => {
  const db = makeFakeDb();
  await seedOrg(db);
  // Enquiry arrived 3 days ago — the 24h WhatsApp window is closed and
  // no approved template exists in the codebase.
  const lead = await seedLead(db);
  const enquiry = db.tables.messages.find((m) => m.id === 'msg_enquiry_lead_1');
  enquiry.createdAt = new Date(clockMs - 3 * DAY);
  void lead;
  const { deps, state } = makeDeps();

  const res = await service.maybeStartLeadRecoveryChain(db, deps, 'lead_1');
  assert.equal(res.started, true);
  const [action] = await agentActions(db, 'lead_1');
  assert.equal(action.payload.channel, 'EMAIL');

  const approved = await service.approveAgentAction(db, deps, {
    organizationId: 'org_a', userId: 'user_1', actionId: action.id,
  });
  assert.equal(approved.sent, true);
  assert.equal(state.whatsappCalls.length, 0);
  assert.equal(state.emailCalls.length, 1);
  assert.equal(state.emailCalls[0].to, 'adaeze@example.com');
});

// ---------------------------------------------------------------------------
// §5.8.8 — expired trial pauses; entitlement exhaustion stops drafting
// ---------------------------------------------------------------------------
test('non-operational workspace pauses due touches; entitlement exhaustion fails drafting visibly', async () => {
  const db = makeFakeDb();
  await seedOrg(db);
  await seedLead(db);
  const { deps, state } = makeDeps();

  await service.maybeStartLeadRecoveryChain(db, deps, 'lead_1');
  const [first] = await agentActions(db, 'lead_1');
  await service.approveAgentAction(db, deps, { organizationId: 'org_a', userId: 'user_1', actionId: first.id });

  // Trial lapses before touch 1 falls due → the touch pauses.
  state.operational = false;
  advance(2 * DAY);
  await service.runLeadRecoveryExecutor(db, deps);
  let followUp = (await agentActions(db, 'lead_1')).find((a) => a.type === 'AGENT_FOLLOW_UP');
  assert.equal(followUp.status, 'PAUSED');
  assert.ok(followUp.result.includes('not operational'));

  // Workspace pays → next tick resumes and re-drafts the touch fresh.
  state.operational = true;
  await service.runLeadRecoveryExecutor(db, deps);
  followUp = (await agentActions(db, 'lead_1')).find((a) => a.type === 'AGENT_FOLLOW_UP');
  assert.equal(followUp.status, 'PENDING');
  assert.equal(followUp.payload.state, 'AWAITING_APPROVAL');

  // Entitlement exhaustion at chain start: nothing is queued and the
  // block is written to the audit trail (visible, not silent).
  const db2 = makeFakeDb();
  await seedOrg(db2);
  await seedLead(db2);
  const blocked = makeDeps({ entitlementError: new Error('Monthly AI allowance exhausted (10 / 10).') });
  const res = await service.maybeStartLeadRecoveryChain(db2, blocked.deps, 'lead_1');
  assert.equal(res.started, false);
  assert.equal(res.reason, 'ENTITLEMENT_EXHAUSTED');
  assert.equal((await agentActions(db2, 'lead_1')).length, 0);
  assert.ok(db2.tables.auditLogs.some((a) => a.action === 'LEAD_RECOVERY_BLOCKED_ENTITLEMENT'));
});

// ---------------------------------------------------------------------------
// §5.8.9 — kill switch
// ---------------------------------------------------------------------------
test('kill switch: disabled agent starts nothing and cancels everything pending', async () => {
  const db = makeFakeDb();
  await seedOrg(db);
  await seedLead(db);
  const { deps, state } = makeDeps();

  state.agentEnabled = false;
  const res = await service.maybeStartLeadRecoveryChain(db, deps, 'lead_1');
  assert.equal(res.started, false);
  assert.equal(res.reason, 'AGENT_DISABLED');

  state.agentEnabled = true;
  await service.maybeStartLeadRecoveryChain(db, deps, 'lead_1');
  const [first] = await agentActions(db, 'lead_1');
  await service.approveAgentAction(db, deps, { organizationId: 'org_a', userId: 'user_1', actionId: first.id });

  const { cancelled } = await service.applyLeadRecoveryKillSwitch(db, 'org_a');
  assert.ok(cancelled >= 1);
  const followUp = (await agentActions(db, 'lead_1')).find((a) => a.type === 'AGENT_FOLLOW_UP');
  assert.equal(followUp.status, 'CANCELLED');
  assert.ok(followUp.cancellationReason.includes('turned off'));
  assert.ok(db.tables.auditLogs.some((a) => a.action === 'LEAD_RECOVERY_KILL_SWITCH'));
});

// ---------------------------------------------------------------------------
// §5.8.10 — tenant isolation
// ---------------------------------------------------------------------------
test('tenant isolation: org B cannot decide org A actions; drafts use only own-org data', async () => {
  const db = makeFakeDb();
  await seedOrg(db);
  await seedOrg(db, { id: 'org_b', name: 'Beta Logistics' });
  await seedLead(db);
  await seedLead(db, { id: 'lead_b', organizationId: 'org_b', name: 'Tunde Bello', email: 'tunde@beta.example', message: 'Need haulage quotes' });
  const { deps } = makeDeps();

  await service.maybeStartLeadRecoveryChain(db, deps, 'lead_1');
  await service.maybeStartLeadRecoveryChain(db, deps, 'lead_b');
  const [aAction] = await agentActions(db, 'lead_1');
  const [bAction] = await agentActions(db, 'lead_b');

  assert.ok(aAction.payload.draftText.includes('Acme Solar Ltd'));
  assert.ok(!aAction.payload.draftText.includes('Beta'));
  assert.ok(bAction.payload.draftText.includes('Beta Logistics'));

  const cross = await service.approveAgentAction(db, deps, {
    organizationId: 'org_b', userId: 'user_b', actionId: aAction.id,
  });
  assert.equal(cross.success, false);
  const after = await db.revenueAction.findUnique({ where: { id: aAction.id } });
  assert.equal(after.status, 'PENDING', 'cross-org attempt changed nothing');
});

// ---------------------------------------------------------------------------
// Send-hours guard + approval expiry + cadence walk + graduation stats
// ---------------------------------------------------------------------------
test('send hours: approval outside 08:00–20:00 queues for the next window, then sends', async () => {
  const db = makeFakeDb();
  await seedOrg(db);
  await seedLead(db);
  const { deps, state } = makeDeps();

  // Pure helpers (Africa/Lagos = UTC+1).
  assert.equal(service.isWithinSendHours(new Date('2026-01-05T07:00:00Z'), 'Africa/Lagos'), true); // 08:00
  assert.equal(service.isWithinSendHours(new Date('2026-01-05T19:00:00Z'), 'Africa/Lagos'), false); // 20:00
  assert.equal(
    service.nextSendWindowStart(new Date('2026-01-05T19:30:00Z'), 'Africa/Lagos').toISOString(),
    '2026-01-06T07:00:00.000Z'
  );

  await service.maybeStartLeadRecoveryChain(db, deps, 'lead_1');
  const [action] = await agentActions(db, 'lead_1');

  clockMs = new Date('2026-01-05T19:30:00.000Z').getTime(); // 20:30 Lagos
  const res = await service.approveAgentAction(db, deps, {
    organizationId: 'org_a', userId: 'user_1', actionId: action.id,
  });
  assert.equal(res.success, true);
  assert.equal(res.sent, false);
  assert.equal(res.queuedForWindow, true);
  assert.equal(state.whatsappCalls.length, 0);
  const queued = await db.revenueAction.findUnique({ where: { id: action.id } });
  assert.equal(queued.status, 'QUEUED');
  assert.equal(queued.scheduledAt.toISOString(), '2026-01-06T07:00:00.000Z');

  // A tick that runs after the window opening has passed (the engine
  // cron ticks at 01:00 Lagos) must NOT send at night — it defers to
  // the next window opening.
  clockMs = new Date('2026-01-07T00:00:00.000Z').getTime(); // 01:00 Lagos, due but outside send hours
  const nightTick = await service.runLeadRecoveryExecutor(db, deps);
  assert.equal(state.whatsappCalls.length, 0, 'no send outside 08:00-20:00');
  assert.equal(nightTick.deferredOutsideWindow, 1);
  const deferred = await db.revenueAction.findUnique({ where: { id: action.id } });
  assert.equal(deferred.status, 'QUEUED');
  assert.equal(deferred.scheduledAt.toISOString(), '2026-01-07T07:00:00.000Z');

  clockMs = new Date('2026-01-07T09:00:00.000Z').getTime(); // 10:00 Lagos, window open
  await service.runLeadRecoveryExecutor(db, deps);
  assert.equal(state.whatsappCalls.length, 1);
  const sent = await db.revenueAction.findUnique({ where: { id: action.id } });
  assert.equal(sent.status, 'COMPLETED');
});

test('approval expiry is silence: expired actions cancel and never send', async () => {
  const db = makeFakeDb();
  await seedOrg(db);
  await seedLead(db);
  const { deps, state } = makeDeps();

  await service.maybeStartLeadRecoveryChain(db, deps, 'lead_1');
  advance(25 * HOUR);
  const tick = await service.runLeadRecoveryExecutor(db, deps);
  assert.equal(tick.expired, 1);
  const [action] = await agentActions(db, 'lead_1');
  assert.equal(action.status, 'CANCELLED');
  assert.ok(action.cancellationReason.includes('expired'));
  assert.equal(state.whatsappCalls.length, 0);

  const late = await service.approveAgentAction(db, deps, {
    organizationId: 'org_a', userId: 'user_1', actionId: action.id,
  });
  assert.equal(late.success, false);
  assert.equal(state.whatsappCalls.length, 0);
});

test('full cadence: +1d/+3d/+7d touches, then exhaustion hands the lead to a human', async () => {
  const db = makeFakeDb();
  await seedOrg(db);
  // Email-channel lead so every touch can send (WhatsApp window closes
  // after 24h by design; email is the fallback channel).
  await seedLead(db, { phone: null });
  const { deps, state } = makeDeps({ draftBehaviour: 'ai' });

  await service.maybeStartLeadRecoveryChain(db, deps, 'lead_1');
  let actions = await agentActions(db, 'lead_1');
  assert.equal(actions[0].payload.channel, 'EMAIL');

  const approveAction = async (touch) => {
    const action = (await agentActions(db, 'lead_1')).find(
      (a) => a.type !== 'RESPOND' && a.payload.touchIndex === touch && a.status === 'PENDING'
    );
    assert.ok(action, `touch ${touch} is pending approval`);
    const res = await service.approveAgentAction(db, deps, {
      organizationId: 'org_a', userId: 'user_1', actionId: action.id,
    });
    assert.equal(res.sent, true, `touch ${touch} sent`);
  };

  await approveAction(0);
  advance(1 * DAY + HOUR);
  await service.runLeadRecoveryExecutor(db, deps);
  await approveAction(1);
  advance(3 * DAY + HOUR);
  await service.runLeadRecoveryExecutor(db, deps);
  await approveAction(2);
  advance(7 * DAY + HOUR);
  await service.runLeadRecoveryExecutor(db, deps);
  await approveAction(3);
  assert.equal(state.emailCalls.length, 4, 'four touches sent in total');

  // Exhaustion check after the final grace interval.
  advance(7 * DAY + HOUR);
  await service.runLeadRecoveryExecutor(db, deps);
  actions = await agentActions(db, 'lead_1');
  const handoff = actions.filter((a) => a.type === 'RESPOND' && a.recommendedActor === 'HUMAN');
  assert.equal(handoff.length, 1);
  assert.ok(handoff[0].reason.includes('recovery-campaign'));
  const liveAgent = actions.filter(
    (a) => a.type.startsWith('AGENT_') && ['PENDING', 'QUEUED', 'PAUSED', 'EXECUTING'].includes(a.status)
  );
  assert.equal(liveAgent.length, 0, 'no agent touch remains live after exhaustion');
  assert.equal(state.emailCalls.length, 4, 'exhaustion sends nothing itself');
});

test('graduation stats count human decisions, edits and breaches from the records', async () => {
  const db = makeFakeDb();
  await seedOrg(db);
  await seedLead(db);
  await seedLead(db, { id: 'lead_2', email: 'second@example.com' });
  const { deps } = makeDeps();

  await service.maybeStartLeadRecoveryChain(db, deps, 'lead_1');
  await service.maybeStartLeadRecoveryChain(db, deps, 'lead_2');
  const [a1] = await agentActions(db, 'lead_1');
  const [a2] = await agentActions(db, 'lead_2');
  await service.approveAgentAction(db, deps, { organizationId: 'org_a', userId: 'user_1', actionId: a1.id });
  await service.approveAgentAction(db, deps, {
    organizationId: 'org_a', userId: 'user_1', actionId: a2.id, editedText: 'Hello, a person rewrote this one.',
  });
  await service.rejectAgentAction(db, deps, {
    organizationId: 'org_a', userId: 'user_1',
    actionId: (await agentActions(db, 'lead_1')).find((a) => a.type === 'AGENT_FOLLOW_UP').id,
    reason: 'stop',
  }).catch(() => {});

  const stats = await service.getLeadRecoveryGraduationStats(db, 'org_a', now());
  assert.equal(stats.sent, 2);
  assert.equal(stats.decided, 3, 'two approvals + one rejection were decided by a human');
  assert.equal(stats.approvedUnedited, 1);
  assert.equal(stats.approvedUneditedPct, 50);
  assert.equal(stats.breaches, 0);
  assert.equal(stats.criteria.minDecided100, false);
  assert.equal(stats.criteria.replyRateVsBaseline, null, 'never fabricated');
});

// ---------------------------------------------------------------------------
// §5.8.11 — mobile approval controls (static; live check is post-deploy)
// ---------------------------------------------------------------------------
test('approval panel uses >=48px targets and an editable draft field', () => {
  const panel = read('src/components/revenue-engine/AgentApprovalPanel.tsx');
  assert.ok((panel.match(/min-h-12/g) || []).length >= 3, 'approve/reject/confirm buttons are min-h-12 (48px)');
  assert.ok(panel.includes('<textarea'), 'draft is editable before approval');
  assert.ok(panel.includes('Approve & send'));
  assert.ok(read('src/components/revenue-engine/ActionQueue.tsx').includes('AgentApprovalPanel'),
    'panel is wired into the Action Queue inspector');
  assert.ok(read('src/app/(saas)/leads/LeadsTableClient.tsx').includes('AgentApprovalPanel'),
    'panel is wired into the Leads list');
});
