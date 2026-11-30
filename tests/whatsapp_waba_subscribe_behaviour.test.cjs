// Behavioural tests for the WABA auto-subscription helpers.
//
// Unlike the source-assertion tests in meta_whatsapp_hardening.test.cjs,
// these execute the real subscribeWabaToApp / isWabaSubscribedToApp from
// src/lib/integrations/whatsapp/config.ts (transpiled in-memory with the
// repo's own TypeScript) against a mocked global fetch standing in for the
// Meta Graph API. The module's four imports are stubbed: db/auth are never
// touched by these helpers, crypto is identity, and the Meta client stub
// pins the Graph version + app ID the helpers must use.
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');
const ts = require('typescript');

const root = path.join(__dirname, '..');
const APP_ID = '123456789012345'; // fictional app ID for the stubbed Meta config
const WABA_ID = '987654321098765'; // fictional WABA ID
const TOKEN = 'tenant-system-user-token';

let helpers;
let fetchCalls;
let fetchHandler;
let metaConfigStub;
const originalFetch = global.fetch;

function jsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

before(() => {
  const source = fs.readFileSync(
    path.join(root, 'src/lib/integrations/whatsapp/config.ts'),
    'utf8',
  );
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
    fileName: 'config.ts',
  });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-config-'));
  const tmpFile = path.join(tmpDir, 'config.cjs');
  fs.writeFileSync(tmpFile, outputText);

  metaConfigStub = { appId: APP_ID, appSecret: 'stub', verifyToken: 'stub' };
  const stubs = {
    '@/lib/db': { db: {} },
    '@/lib/auth': { auth: async () => null },
    '@/lib/integrations/meta/crypto': {
      decryptCredential: (value) => value,
      encryptToken: (value) => value,
    },
    '@/lib/integrations/meta/client': {
      META_GRAPH_VERSION: 'v21.0',
      getMetaConfig: () => metaConfigStub,
    },
  };
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (Object.prototype.hasOwnProperty.call(stubs, request)) {
      return stubs[request];
    }
    return originalLoad.apply(this, arguments);
  };
  try {
    helpers = require(tmpFile);
  } finally {
    Module._load = originalLoad;
  }
  assert.equal(typeof helpers.subscribeWabaToApp, 'function');
  assert.equal(typeof helpers.isWabaSubscribedToApp, 'function');
});

beforeEach(() => {
  fetchCalls = [];
  fetchHandler = async () => jsonResponse(200, { success: true });
  global.fetch = async (url, init) => {
    fetchCalls.push({ url: String(url), init });
    return fetchHandler(url, init);
  };
  metaConfigStub = { appId: APP_ID, appSecret: 'stub', verifyToken: 'stub' };
});

after(() => {
  global.fetch = originalFetch;
});

describe('subscribeWabaToApp behaviour (mocked Graph API)', () => {
  it('POSTs to the WABA subscribed_apps edge with the tenant token and reports success', async () => {
    const result = await helpers.subscribeWabaToApp(WABA_ID, TOKEN);
    assert.deepEqual(result, { subscribed: true });
    assert.equal(fetchCalls.length, 1);
    assert.equal(
      fetchCalls[0].url,
      `https://graph.facebook.com/v21.0/${WABA_ID}/subscribed_apps`,
    );
    assert.equal(fetchCalls[0].init.method, 'POST');
    assert.equal(fetchCalls[0].init.headers.Authorization, `Bearer ${TOKEN}`);
  });

  it('is idempotent: re-subscribing an already-subscribed WABA succeeds again', async () => {
    // Meta answers { success: true } for a repeat subscription, so a
    // re-connect must be a success, never an error.
    const first = await helpers.subscribeWabaToApp(WABA_ID, TOKEN);
    const second = await helpers.subscribeWabaToApp(WABA_ID, TOKEN);
    assert.deepEqual(first, { subscribed: true });
    assert.deepEqual(second, { subscribed: true });
    assert.equal(fetchCalls.length, 2);
  });

  it('surfaces a Meta refusal with Meta\u2019s own message instead of passing silently', async () => {
    fetchHandler = async () =>
      jsonResponse(403, {
        error: { message: '(#200) Requires whatsapp_business_management permission' },
      });
    const result = await helpers.subscribeWabaToApp(WABA_ID, TOKEN);
    assert.equal(result.subscribed, false);
    assert.match(result.error, /whatsapp_business_management/);
  });

  it('surfaces a refusal without a message with the HTTP status and the permission the token needs', async () => {
    fetchHandler = async () => jsonResponse(500, {});
    const result = await helpers.subscribeWabaToApp(WABA_ID, TOKEN);
    assert.equal(result.subscribed, false);
    assert.match(result.error, /HTTP 500/);
    assert.match(result.error, /whatsapp_business_management/);
  });

  it('does not count a 200 reply without success:true as subscribed', async () => {
    fetchHandler = async () => jsonResponse(200, { success: false });
    const result = await helpers.subscribeWabaToApp(WABA_ID, TOKEN);
    assert.equal(result.subscribed, false);
    assert.ok(result.error, 'a non-success reply must carry an error');
  });

  it('surfaces a network failure as an error result, never a throw or a silent success', async () => {
    fetchHandler = async () => {
      throw new Error('socket hang up');
    };
    const result = await helpers.subscribeWabaToApp(WABA_ID, TOKEN);
    assert.equal(result.subscribed, false);
    assert.match(result.error, /Could not reach Meta/);
  });
});

describe('isWabaSubscribedToApp behaviour (mocked Graph API)', () => {
  it('returns true when the app is listed (nested whatsapp_business_api_data id)', async () => {
    fetchHandler = async () =>
      jsonResponse(200, { data: [{ whatsapp_business_api_data: { id: APP_ID } }] });
    assert.equal(await helpers.isWabaSubscribedToApp(WABA_ID, TOKEN), true);
  });

  it('returns true when the app is listed with a flat id', async () => {
    fetchHandler = async () => jsonResponse(200, { data: [{ id: APP_ID }] });
    assert.equal(await helpers.isWabaSubscribedToApp(WABA_ID, TOKEN), true);
  });

  it('returns false when only other apps are subscribed', async () => {
    fetchHandler = async () =>
      jsonResponse(200, { data: [{ whatsapp_business_api_data: { id: '999999999999999' } }] });
    assert.equal(await helpers.isWabaSubscribedToApp(WABA_ID, TOKEN), false);
  });

  it('returns null (unverifiable), not false, when Meta rejects the listing read', async () => {
    fetchHandler = async () => jsonResponse(403, { error: { message: 'no permission' } });
    assert.equal(await helpers.isWabaSubscribedToApp(WABA_ID, TOKEN), null);
  });

  it('returns null when the listing request itself fails', async () => {
    fetchHandler = async () => {
      throw new Error('network down');
    };
    assert.equal(await helpers.isWabaSubscribedToApp(WABA_ID, TOKEN), null);
  });

  it('returns null without calling Meta when no app ID is configured', async () => {
    metaConfigStub = { appId: '', appSecret: '', verifyToken: '' };
    assert.equal(await helpers.isWabaSubscribedToApp(WABA_ID, TOKEN), null);
    assert.equal(fetchCalls.length, 0);
  });

  it('returns null when the listing payload is unparseable', async () => {
    fetchHandler = async () => jsonResponse(200, { data: 'not-an-array' });
    assert.equal(await helpers.isWabaSubscribedToApp(WABA_ID, TOKEN), null);
  });
});

describe('connect route subscription hygiene', () => {
  it('has exactly one subscription path: the shared helper, no swallowed duplicate POST', () => {
    const src = fs.readFileSync(
      path.join(root, 'src/app/api/integrations/whatsapp/connect/route.ts'),
      'utf8',
    );
    assert.ok(
      !src.includes('Best-effort subscribe'),
      'the duplicate best-effort subscribed_apps POST must not come back',
    );
    assert.ok(
      !src.includes('.catch(() => null)'),
      'a subscription attempt must never be swallowed silently',
    );
    assert.ok(
      src.includes('subscribeWabaToApp(businessAccountId, accessToken)'),
      'the connect flow must subscribe via the shared helper',
    );
  });

  it('test route reads subscription state via the shared helper, not an inline copy', () => {
    const src = fs.readFileSync(
      path.join(root, 'src/app/api/integrations/whatsapp/test/route.ts'),
      'utf8',
    );
    assert.ok(src.includes('isWabaSubscribedToApp'), 'must reuse the shared verify helper');
    assert.ok(
      !src.includes('whatsapp_business_api_data'),
      'the inline listing-parse copy must not come back',
    );
  });
});
