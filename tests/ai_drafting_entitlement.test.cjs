// Phase AI-1 completion: the Copilot drafting endpoint behind the
// AI_OPS entitlement gate.
//
// The drafting service, route and both UIs shipped in PR #19, but the
// draft-reply route never asserted the workspace's AI allowance the
// way the qualification engine does (assertEntitlementLimit before AI
// work, recordMeteredUsage after). These tests execute the REAL
// transpiled route and service against stubbed modules and pin:
//   - entitlement denied -> 403, no draft produced, nothing metered
//   - entitlement granted -> draft passes lead context through, a real
//     provider call is metered, a fallback draft is not
//   - provider failure / missing key -> honest FALLBACK draft
//   - the draft call never persists or sends a message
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
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
    fileName: path.basename(relPath),
  });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-draft-'));
  const file = path.join(dir, path.basename(relPath, '.ts') + '.cjs');
  fs.writeFileSync(file, outputText);
  return file;
}

// ---- shared, reconfigurable stub state ------------------------------------
const ORG = 'org-1';
const LEAD = {
  id: 'lead-1',
  name: 'Adaeze Obi',
  source: 'WHATSAPP',
  message: 'Hello, I need a quote for a 3-bedroom flat in Lekki',
  aiAssessment: 'High intent, asked about Lekki prices twice',
  nextStepsRecommendation: 'Send the Lekki price list and offer a viewing',
  nextAction: 'Send the Lekki price list',
  organization: { name: 'CloseCraft Realty' },
  conversations: [{ id: 'conv-1' }],
};
const THREAD = [
  { senderType: 'PROSPECT', content: 'Hello, I saw your Lekki listing' },
  { senderType: 'HUMAN', content: 'Welcome in! How can we help?' },
];

let settingsDraftEnabled;
let entitlementDeny;
let draftResult;
let genBehaviour; // string -> generateText resolves { text }; 'throw' -> rejects
let assertCalls;
let meterCalls;
let draftCalls;
let genCalls;
let dbWrites;

const stubs = {
  'next/server': {
    NextResponse: {
      json: (body, init) => ({ body, status: init?.status ?? 200 }),
    },
  },
  '@/lib/db': {
    db: {
      // Security phase 2: route re-reads membership; stub user is a member.
      organizationMember: {
        findFirst: async ({ where }) =>
          where.userId === 'user-1' && where.organizationId === ORG ? { role: 'MEMBER' } : null,
      },
      lead: {
        findFirst: async ({ where }) =>
          where.id === LEAD.id && where.organizationId === ORG ? LEAD : null,
      },
      message: {
        findMany: async () => [...THREAD].reverse(),
        create: async () => {
          dbWrites.push('message.create');
          return {};
        },
        update: async () => {
          dbWrites.push('message.update');
          return {};
        },
      },
    },
  },
  '@/lib/auth': {
    auth: async () => ({ user: { id: 'user-1' }, organizationId: ORG }),
  },
  // Security phase 2: shared guard stub with the real semantics this
  // suite depends on (membership re-read, generic 5xx, 4xx passthrough).
  '@/lib/apiGuard': {
    MUTATING_MEMBER_ROLES: ['OWNER', 'ADMIN', 'MANAGER', 'CLOSER', 'SETTER', 'MEMBER', 'EXTERNAL_PROFESSIONAL'],
    requireWorkspaceMember: async (db, session, roles) => {
      if (!session?.user?.id || !session.organizationId) return { ok: false, status: 401, error: 'Unauthorized' };
      const member = await db.organizationMember.findFirst({
        where: { userId: session.user.id, organizationId: session.organizationId },
      });
      if (!member) return { ok: false, status: 403, error: 'Not a member of this workspace' };
      if (roles && !roles.includes(member.role)) return { ok: false, status: 403, error: 'Your workspace role cannot do this' };
      return { ok: true, caller: { userId: session.user.id, organizationId: session.organizationId }, role: member.role };
    },
    safePublicError: (err, fallback, status = 500) =>
      status >= 500 ? fallback : (err?.message || fallback),
    logApiError: () => {},
  },
  '@/lib/ai/settings': {
    getAiSettings: async () => ({ draftReplies: settingsDraftEnabled }),
  },
  '@/lib/ai/draftReply': {
    draftReply: async (input) => {
      draftCalls.push(input);
      return draftResult;
    },
  },
  '@/lib/billing/entitlements': {
    assertEntitlementLimit: async (organizationId, resource) => {
      assertCalls.push([organizationId, resource]);
      if (entitlementDeny) {
        const err = new Error(
          'Monthly AI allowance exhausted (10 / 10). Upgrade to GROWTH or purchase a prepaid AI credit pack to continue automated AI qualification.'
        );
        err.code = 'ENTITLEMENT_LIMIT_REACHED';
        throw err;
      }
      return {};
    },
    recordMeteredUsage: async (params) => {
      meterCalls.push(params);
    },
  },
  // Security hardening (11 Dec 2026): draft-reply is rate limited;
  // the limiter always allows in this entitlement suite.
  '@/lib/rateLimit': {
    rateLimit: async () => ({ allowed: true, remaining: 29, reset: Date.now() + 60000 }),
    clientIp: () => '127.0.0.1',
  },
  ai: {
    generateText: async (args) => {
      genCalls.push(args);
      if (genBehaviour === 'throw') throw new Error('provider unavailable');
      return { text: genBehaviour };
    },
  },
  '@ai-sdk/openai': {
    openai: (model) => ({ modelId: model }),
  },
};

let route;
let service;
let originalLoad;
let savedApiKey;

before(() => {
  savedApiKey = process.env.OPENAI_API_KEY;
  // The real central config (no imports of its own) backs the service's
  // '@/lib/ai/config' import so the key gate under test is the real one.
  const configFile = transpileToTmp('src/lib/ai/config.ts');
  stubs['@/lib/ai/config'] = require(configFile);
  // Tenant-tailored drafts (30 Dec 2026): real profile builder over
  // the real qualification config; loader returns an untailored
  // profile for this suite's stub tenant.
  stubs['@/lib/capture/scoring'] = require(transpileToTmp('src/lib/capture/scoring.ts'));

  originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (Object.prototype.hasOwnProperty.call(stubs, request)) {
      return stubs[request];
    }
    return originalLoad.apply(this, arguments);
  };
  try {
    const tenantProfile = require(transpileToTmp('src/lib/ai/tenantProfile.ts'));
    stubs['@/lib/ai/tenantProfile'] = {
      ...tenantProfile,
      loadTenantResponseProfile: async () =>
        tenantProfile.buildTenantResponseProfile({ businessName: 'CloseCraft Realty', catalogue: [] }),
    };
    route = require(transpileToTmp('src/app/api/ai/draft-reply/route.ts'));
    service = require(transpileToTmp('src/lib/ai/draftReply.ts'));
  } catch (err) {
    Module._load = originalLoad;
    throw err;
  }
  // Module._load stays patched: the route dynamically imports the
  // entitlements module per request.
});

after(() => {
  Module._load = originalLoad;
  if (savedApiKey === undefined) delete process.env.OPENAI_API_KEY;
  else process.env.OPENAI_API_KEY = savedApiKey;
});

beforeEach(() => {
  settingsDraftEnabled = true;
  entitlementDeny = false;
  draftResult = { draft: 'Drafted reply text', source: 'AI' };
  genBehaviour = 'AI generated draft';
  assertCalls = [];
  meterCalls = [];
  draftCalls = [];
  genCalls = [];
  dbWrites = [];
  delete process.env.OPENAI_API_KEY;
});

const post = (body) =>
  route.POST({ json: async () => body });

describe('draft-reply route: AI_OPS entitlement gate', () => {
  it('denies with 403 and produces no draft when the AI allowance is exhausted', async () => {
    entitlementDeny = true;
    const res = await post({ leadId: 'lead-1', purpose: 'REPLY' });
    assert.equal(res.status, 403);
    assert.match(res.body.error, /AI allowance exhausted/);
    assert.deepEqual(assertCalls, [[ORG, 'AI_REQUESTS']]);
    assert.equal(draftCalls.length, 0, 'no draft is produced when entitlement denies');
    assert.equal(meterCalls.length, 0);
    assert.deepEqual(dbWrites, [], 'nothing is persisted');
  });

  it('drafts with lead context and meters the provider call when entitled', async () => {
    const res = await post({ leadId: 'lead-1', purpose: 'REPLY' });
    assert.equal(res.status, 200);
    assert.equal(res.body.draft, 'Drafted reply text');
    assert.equal(res.body.source, 'AI');
    assert.deepEqual(assertCalls, [[ORG, 'AI_REQUESTS']]);
    assert.equal(draftCalls.length, 1);
    const input = draftCalls[0];
    assert.equal(input.leadName, 'Adaeze Obi');
    assert.equal(input.businessName, 'CloseCraft Realty');
    assert.equal(input.purpose, 'REPLY');
    assert.equal(input.messages.length, 2, 'the recent thread is passed as context');
    assert.equal(meterCalls.length, 1, 'a real AI draft is metered');
    assert.equal(meterCalls[0].organizationId, ORG);
    assert.equal(meterCalls[0].type, 'AI_REQUEST');
    assert.deepEqual(dbWrites, [], 'the draft call persists no message — sending stays human');
  });

  it('does not meter a deterministic fallback draft', async () => {
    draftResult = { draft: 'Template draft', source: 'FALLBACK' };
    const res = await post({ leadId: 'lead-1', purpose: 'FOLLOW_UP' });
    assert.equal(res.status, 200);
    assert.equal(res.body.source, 'FALLBACK');
    assert.equal(draftCalls[0].purpose, 'FOLLOW_UP');
    assert.equal(meterCalls.length, 0, 'no provider call happened, so nothing is metered');
    assert.deepEqual(dbWrites, []);
  });

  it('keeps the workspace toggle behaviour: off means 403 before the entitlement assert', async () => {
    settingsDraftEnabled = false;
    const res = await post({ leadId: 'lead-1', purpose: 'REPLY' });
    assert.equal(res.status, 403);
    assert.match(res.body.error, /turned off for this workspace/);
    assert.equal(assertCalls.length, 0);
    assert.equal(draftCalls.length, 0);
  });

  it('404s a lead outside the session organisation without drafting', async () => {
    const res = await post({ leadId: 'lead-from-another-org', purpose: 'REPLY' });
    assert.equal(res.status, 404);
    assert.equal(draftCalls.length, 0);
    assert.deepEqual(dbWrites, []);
  });
});

describe('drafting service: fallback and context behaviour', () => {
  const baseInput = {
    businessName: 'CloseCraft Realty',
    leadName: 'Adaeze Obi',
    leadSource: 'WHATSAPP',
    aiAssessment: 'High intent, asked about Lekki prices twice',
    nextStepsRecommendation: 'Send the Lekki price list and offer a viewing',
    nextAction: 'Send the Lekki price list',
    purpose: 'REPLY',
    messages: THREAD,
  };

  it('without an API key returns a labelled fallback grounded in lead context', async () => {
    const result = await service.draftReply(baseInput);
    assert.equal(result.source, 'FALLBACK');
    assert.equal(genCalls.length, 0, 'no provider call is attempted without a key');
    assert.match(result.draft, /Hello Adaeze,/);
    assert.match(result.draft, /Lekki price list/, 'the recorded next step shapes the draft');
  });

  it('follow-up fallback carries the scheduled next action', async () => {
    const result = await service.draftReply({ ...baseInput, purpose: 'FOLLOW_UP' });
    assert.equal(result.source, 'FALLBACK');
    assert.match(result.draft, /following up on your enquiry/);
    assert.match(result.draft, /send the Lekki price list/i);
  });

  it('with a key, returns the model draft and grounds the prompt in the conversation', async () => {
    process.env.OPENAI_API_KEY = 'sk-test-123456';
    genBehaviour = 'Hello Adaeze, sharing the Lekki price list now — would a viewing on Saturday work?';
    const result = await service.draftReply(baseInput);
    assert.equal(result.source, 'AI');
    assert.equal(result.draft, genBehaviour);
    assert.equal(genCalls.length, 1);
    const { messages } = genCalls[0];
    const system = messages.find((m) => m.role === 'system').content;
    const user = messages.find((m) => m.role === 'user').content;
    assert.match(system, /Never invent prices, discounts, timelines or commitments/);
    assert.match(user, /Adaeze Obi/);
    assert.match(user, /CloseCraft Realty|Lekki listing/, 'business and conversation context reach the model');
  });

  it('falls back honestly when the provider fails', async () => {
    process.env.OPENAI_API_KEY = 'sk-test-123456';
    genBehaviour = 'throw';
    const result = await service.draftReply(baseInput);
    assert.equal(result.source, 'FALLBACK');
    assert.match(result.draft, /Hello Adaeze,/);
  });
});

describe('draft-reply route: source pins', () => {
  const routeSource = read('src/app/api/ai/draft-reply/route.ts');

  it('asserts the AI entitlement before drafting and meters AI drafts', () => {
    assert.ok(routeSource.includes("assertEntitlementLimit(organizationId, 'AI_REQUESTS')"));
    assert.ok(routeSource.includes("type: 'AI_REQUEST'"));
    assert.ok(routeSource.includes("result.source === 'AI'"), 'metering is limited to real provider calls');
  });
});
