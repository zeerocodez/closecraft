// Phase 0 (29 Dec 2026): truth + safety regression tests.
//  - token encryption fails closed, legacy AUTH_SECRET tokens still decrypt
//  - opt-out variants detected, false positives guarded
//  - WhatsApp sender: cross-tenant send blocked, no global env-token
//    fallback, own-workspace config still sends
//  - AI metering: drafting/agent AI_REQUEST usage hits the hard cap
//  - appointments: no fabricated Meet/gcal, update-by-id org-checked
const { describe, it, before, after, beforeEach } = require('node:test');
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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phase0-'));
  const file = path.join(dir, path.basename(relPath, '.ts') + '.cjs');
  fs.writeFileSync(file, outputText);
  return file;
}

// ---- mutable fake DB shared by whatsapp sender / entitlements / appointments
const state = {};
function resetState() {
  state.lead = { id: 'lead-1', organizationId: 'org-1', optedOutOfMarketing: false, assignedUserId: null };
  state.org = { whatsappAccessToken: 'org-token-plain', whatsappPhoneNumberId: 'org-phone-123', metaAccessToken: null, whatsappBusinessAccountId: 'waba-1' };
  state.conversationOwned = true;
  state.messagesCreated = [];
  state.conversationsCreated = [];
  state.fetchCalls = [];
  state.usageRow = { aiRequestsUsed: 199, aiQualificationsUsed: 199, automatedFollowUpsUsed: 0, storageMbUsed: 0, estimatedProviderCostUsd: 0 };
  state.upserts = [];
  state.appointmentExisting = { id: 'appt-1' };
  state.appointmentUpdates = [];
  state.appointmentCreates = [];
  state.closerMember = { id: 'member-2' };
}
resetState();

const fakeDb = {
  lead: {
    findUnique: async () => state.lead,
    findFirst: async () => state.lead,
    count: async () => 0,
    update: async () => ({}),
  },
  conversation: {
    findFirst: async ({ where }) => {
      if (where.id) return state.conversationOwned ? { id: where.id } : null;
      return { id: 'conv-1' };
    },
    create: async ({ data }) => { state.conversationsCreated.push(data); return { id: 'conv-new', ...data }; },
  },
  message: {
    findFirst: async () => ({ createdAt: new Date() }), // 24h window open
    create: async ({ data }) => { state.messagesCreated.push(data); return { id: 'msg-1', ...data }; },
  },
  organization: { findUnique: async () => state.org },
  workspaceSubscription: {
    findUnique: async () => ({ plan: 'STARTER', status: 'TRIALING', trialEndsAt: new Date(Date.now() + 86400000) }),
  },
  subscriptionPlan: { findUnique: async () => null },
  organizationMember: {
    count: async () => 1,
    findFirst: async () => state.closerMember,
  },
  usageRecord: {
    findUnique: async () => state.usageRow,
    upsert: async (args) => { state.upserts.push(args); return {}; },
  },
  usageCredit: { findMany: async () => [], findFirst: async () => null, update: async () => ({}) },
  metaConnectedPage: { count: async () => 0 },
  reactivationCampaign: { count: async () => 0 },
  appointment: {
    findFirst: async () => state.appointmentExisting,
    update: async (args) => { state.appointmentUpdates.push(args); return { id: args.where.id, ...args.data }; },
    create: async ({ data }) => { state.appointmentCreates.push(data); return { id: 'appt-new', ...data }; },
  },
};

const catalogStub = {
  DEFAULT_SUBSCRIPTION_PLANS: [{
    code: 'STARTER', name: 'Starter',
    entitlements: {
      maxWorkspaces: 1, maxActiveLeads: 500, maxTeamMembers: 2,
      maxAiRequestsPerMonth: 200, maxAiQualificationsPerMonth: 200,
      maxAutomatedFollowUpsPerMonth: 500, maxConnectedChannels: 2,
      maxCampaigns: 1, maxStorageMb: 500, featureFlags: {},
    },
  }],
  ensureCommercialCatalogInitialized: async () => {},
  normalizePlanCode: () => 'STARTER',
};

let cryptoMod, optOutMod, whatsappMod, entitlementsMod, appointmentActions;
let originalLoad, originalFetch;
const savedEnv = {};

before(() => {
  for (const k of ['ENCRYPTION_KEY', 'AUTH_SECRET', 'NEXTAUTH_SECRET', 'NODE_ENV', 'WHATSAPP_LIVE_DISPATCH_ENABLED', 'WHATSAPP_ACCESS_TOKEN', 'META_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID']) {
    savedEnv[k] = process.env[k];
  }
  cryptoMod = require(transpileToTmp('src/lib/integrations/meta/crypto.ts'));
  optOutMod = require(transpileToTmp('src/lib/whatsapp/optOut.ts'));

  const stubs = {
    './db': { db: fakeDb },
    '@/lib/db': { db: fakeDb },
    './catalog': catalogStub,
    './integrations/meta/crypto': cryptoMod,
    './whatsapp/templates': { isTemplateSendApproved: async () => true },
    '@/lib/auth': { auth: async () => ({ user: { id: 'user-1', email: 'owner@example.com' }, organizationId: 'org-1' }) },
    'next/cache': { revalidatePath: () => {} },
  };
  originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (Object.prototype.hasOwnProperty.call(stubs, request)) return stubs[request];
    return originalLoad.apply(this, arguments);
  };
  whatsappMod = require(transpileToTmp('src/lib/whatsapp.ts'));
  entitlementsMod = require(transpileToTmp('src/lib/billing/entitlements.ts'));
  appointmentActions = require(transpileToTmp('src/app/(saas)/actions/appointmentActions.ts'));

  originalFetch = global.fetch;
  global.fetch = async (url, opts) => {
    state.fetchCalls.push({ url, opts });
    return { ok: true, status: 200, json: async () => ({ messages: [{ id: 'wamid.test123' }] }) };
  };
});

after(() => {
  Module._load = originalLoad;
  global.fetch = originalFetch;
  for (const [k, v] of Object.entries(savedEnv)) {
    if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
});

beforeEach(() => {
  resetState();
  delete process.env.ENCRYPTION_KEY;
  process.env.AUTH_SECRET = 'legacy-auth-secret-value';
  delete process.env.NEXTAUTH_SECRET;
  process.env.NODE_ENV = 'test';
  process.env.WHATSAPP_LIVE_DISPATCH_ENABLED = 'true';
  // Global env credentials are set on purpose: the sender must ignore them.
  process.env.WHATSAPP_ACCESS_TOKEN = 'global-env-token';
  process.env.META_ACCESS_TOKEN = 'global-meta-token';
  process.env.WHATSAPP_PHONE_NUMBER_ID = 'global-phone-id';
});

describe('token encryption fails closed', () => {
  it('round-trips with AUTH_SECRET and decrypts via NEXTAUTH_SECRET fallback (legacy compat)', () => {
    const enc = cryptoMod.encryptToken('secret-token-abc');
    assert.match(enc, /^enc:/);
    assert.equal(cryptoMod.decryptToken(enc), 'secret-token-abc');
    delete process.env.AUTH_SECRET;
    process.env.NEXTAUTH_SECRET = 'legacy-auth-secret-value';
    assert.equal(cryptoMod.decryptToken(enc), 'secret-token-abc');
  });

  it('passes legacy plaintext through unchanged', () => {
    assert.equal(cryptoMod.decryptToken('plain-legacy-token'), 'plain-legacy-token');
  });

  it('throws on tampered or malformed ciphertext instead of returning it as a token', () => {
    const enc = cryptoMod.encryptToken('secret-token-abc');
    const tampered = enc.slice(0, -2) + (enc.endsWith('00') ? 'ff' : '00');
    assert.throws(() => cryptoMod.decryptToken(tampered), /Could not decrypt/);
    assert.throws(() => cryptoMod.decryptToken('enc:not-a-real-payload'), /malformed/);
    assert.throws(() => cryptoMod.decryptToken('enc:zz:zz:zz'), /malformed/);
  });

  it('throws in production with no secret instead of storing plaintext', () => {
    delete process.env.AUTH_SECRET;
    process.env.NODE_ENV = 'production';
    assert.throws(() => cryptoMod.encryptToken('secret-token-abc'), /must be set in production/);
  });
});

describe('opt-out detection', () => {
  const optOuts = [
    'STOP', 'stop', 'Stop!', 'please stop messaging me', 'Please stop.',
    'stop messaging me', 'unsubscribe', 'unsubscribe me', 'please unsubscribe me',
    'opt out', 'I want to opt out', 'remove me', 'please remove me',
    "don't message me", 'do not contact me again', 'never call me again',
    'stop contacting me', 'stop sending me messages', 'no more messages',
    'leave me alone', 'delete my number', 'take me off your list',
    'kindly stop', 'stop now',
  ];
  const notOptOuts = [
    "don't stop", "please don't stop sending offers", 'bus stop',
    'stop by our office', 'please stop by tomorrow', 'can we stop at 5pm?',
    'cancel my appointment', 'remove me from the meeting',
    'I will stop by the shop later', 'the next stop is Lekki',
    'yes please send the price list', 'stop by and see the property',
  ];
  it('detects natural opt-out variants', () => {
    for (const text of optOuts) assert.equal(optOutMod.isOptOutMessage(text), true, text);
  });
  it('does not opt out on false positives', () => {
    for (const text of notOptOuts) assert.equal(optOutMod.isOptOutMessage(text), false, text);
  });
  it('handles empty input', () => {
    assert.equal(optOutMod.isOptOutMessage(''), false);
    assert.equal(optOutMod.isOptOutMessage(null), false);
    assert.equal(optOutMod.isOptOutMessage(undefined), false);
  });
});

describe('WhatsApp sender tenant checks', () => {
  const send = (overrides = {}) => whatsappMod.sendWhatsAppMessage({
    organizationId: 'org-1', leadId: 'lead-1', recipientPhone: '08031234567',
    messageType: 'text', text: 'Hello', ...overrides,
  });

  it('blocks a cross-tenant send (lead belongs to another workspace)', async () => {
    state.lead = { ...state.lead, organizationId: 'org-2' };
    const res = await send();
    assert.equal(res.success, false);
    assert.match(res.error, /does not belong to this workspace/);
    assert.equal(state.fetchCalls.length, 0, 'nothing dispatched');
    assert.equal(state.messagesCreated.length, 0, 'nothing logged into the wrong thread');
  });

  it('blocks a caller-supplied conversation from another workspace', async () => {
    state.conversationOwned = false;
    const res = await send({ conversationId: 'conv-other-org' });
    assert.equal(res.success, false);
    assert.match(res.error, /Conversation does not belong/);
    assert.equal(state.fetchCalls.length, 0);
  });

  it('fails closed with no tenant config even when global env tokens exist', async () => {
    state.org = { whatsappAccessToken: null, whatsappPhoneNumberId: null, metaAccessToken: null, whatsappBusinessAccountId: null };
    const res = await send();
    assert.equal(res.success, false);
    assert.match(res.error, /no connected WhatsApp number/);
    assert.equal(state.fetchCalls.length, 0, 'global env token must never be used');
  });

  it('fails closed when the stored tenant credential cannot be decrypted', async () => {
    state.org = { ...state.org, whatsappAccessToken: 'enc:zz:zz:zz' };
    const res = await send();
    assert.equal(res.success, false);
    assert.equal(state.fetchCalls.length, 0, 'ciphertext must never be sent as a token');
  });

  it('still sends from the workspace own connected number', async () => {
    const res = await send();
    assert.equal(res.success, true);
    assert.equal(res.deliveryStatus, 'SENT');
    assert.equal(state.fetchCalls.length, 1);
    assert.match(state.fetchCalls[0].url, /org-phone-123\/messages/);
    assert.equal(state.fetchCalls[0].opts.headers.Authorization, 'Bearer org-token-plain');
  });

  it('source has no global env-token fallback', () => {
    const src = read('src/lib/whatsapp.ts');
    assert.doesNotMatch(src, /process\.env\.WHATSAPP_ACCESS_TOKEN/);
    assert.doesNotMatch(src, /process\.env\.META_ACCESS_TOKEN/);
    assert.doesNotMatch(src, /process\.env\.WHATSAPP_PHONE_NUMBER_ID/);
  });
});

describe('AI metering hard cap', () => {
  it('drafting/agent AI_REQUEST usage increments the pool the cap checks', async () => {
    await entitlementsMod.recordMeteredUsage({ organizationId: 'org-1', type: 'AI_REQUEST', units: 1, estimatedProviderCostUsd: 0.002 });
    assert.equal(state.upserts.length, 1);
    assert.deepEqual(state.upserts[0].update.aiQualificationsUsed, { increment: 1 },
      'AI_REQUEST must draw from the shared AI-operations pool');
    assert.deepEqual(state.upserts[0].update.aiRequestsUsed, { increment: 1 });
  });

  it('create path also seeds the pool counter for AI_REQUEST', async () => {
    state.usageRow = null;
    await entitlementsMod.recordMeteredUsage({ organizationId: 'org-1', type: 'AI_REQUEST', units: 1 });
    assert.equal(state.upserts[0].create.aiQualificationsUsed, 1);
  });

  it('cap exceeded throws a clear entitlement error once drafting reaches it', async () => {
    // 199/200 used: one more draft allowed, then the pool is full.
    await entitlementsMod.assertEntitlementLimit('org-1', 'AI_REQUESTS');
    state.usageRow = { ...state.usageRow, aiRequestsUsed: 200, aiQualificationsUsed: 200 };
    await assert.rejects(
      () => entitlementsMod.assertEntitlementLimit('org-1', 'AI_REQUESTS'),
      /Monthly AI allowance exhausted \(200 \/ 200\)/
    );
    await assert.rejects(
      () => entitlementsMod.assertEntitlementLimit('org-1', 'AI_QUALIFICATIONS'),
      /Monthly AI allowance exhausted/
    );
  });
});

describe('appointments truth + tenant isolation', () => {
  it('create stores no fabricated Meet URL or googleEventId', async () => {
    await appointmentActions.bookOrUpdateAppointment({
      leadId: 'lead-1', title: 'Demo', scheduledAt: new Date().toISOString(), durationMinutes: 30,
    });
    assert.equal(state.appointmentCreates.length, 1);
    assert.equal(state.appointmentCreates[0].meetingUrl, null);
    assert.equal(state.appointmentCreates[0].googleEventId, null);
  });

  it('preserves a real user-supplied meeting link', async () => {
    await appointmentActions.bookOrUpdateAppointment({
      leadId: 'lead-1', title: 'Demo', scheduledAt: new Date().toISOString(),
      meetingUrl: 'https://meet.google.com/real-link-abc',
    });
    assert.equal(state.appointmentCreates[0].meetingUrl, 'https://meet.google.com/real-link-abc');
  });

  it('update-by-id is org-checked (cross-tenant id rejected, nothing written)', async () => {
    state.appointmentExisting = null;
    await assert.rejects(
      () => appointmentActions.bookOrUpdateAppointment({
        id: 'appt-other-org', leadId: 'lead-1', title: 'Hijack', scheduledAt: new Date().toISOString(),
      }),
      /Appointment not found or unauthorized/
    );
    assert.equal(state.appointmentUpdates.length, 0);
  });

  it('rejects a closer who is not a member of the workspace', async () => {
    state.closerMember = null;
    await assert.rejects(
      () => appointmentActions.bookOrUpdateAppointment({
        leadId: 'lead-1', title: 'Demo', scheduledAt: new Date().toISOString(), closerId: 'user-other-org',
      }),
      /not a member of this workspace/
    );
    assert.equal(state.appointmentCreates.length, 0);
  });

  it('source contains no fabricated calendar artefacts', () => {
    const src = read('src/app/(saas)/actions/appointmentActions.ts');
    assert.doesNotMatch(src, /gcal_/);
    assert.doesNotMatch(src, /meet\.google\.com\/cls-/);
  });
});
