// Behavioural tests for WhatsApp Embedded Signup helpers.
//
// Clients only have a WhatsApp number — no WABA ID, Phone Number ID or
// token. These tests execute the real embeddedSignup.ts (transpiled
// in-memory, Meta client stubbed) against a mocked Graph API, and pin the
// Settings card + route wiring: Facebook popup first, manual IDs fallback,
// code exchanged server-side, IDs validated against granted scopes, WABA
// subscribed, number registered, token never returned to the browser.
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');
const ts = require('typescript');

const root = path.join(__dirname, '..');
const APP_ID = '123456789012345';
const WABA_ID = '987654321098765';
const PHONE_ID = '105234987654321';

let lib;
let fetchCalls;
let fetchHandler;
const originalFetch = global.fetch;

function jsonResponse(status, body) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

before(() => {
  const source = fs.readFileSync(
    path.join(root, 'src/lib/integrations/whatsapp/embeddedSignup.ts'),
    'utf8',
  );
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
    fileName: 'embeddedSignup.ts',
  });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-embedded-'));
  const tmpFile = path.join(tmpDir, 'embeddedSignup.cjs');
  fs.writeFileSync(tmpFile, outputText);
  const stubs = {
    '@/lib/integrations/meta/client': {
      META_GRAPH_VERSION: 'v21.0',
      getMetaConfig: () => ({ appId: APP_ID, appSecret: 'stub-secret', verifyToken: 'stub' }),
    },
  };
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (Object.prototype.hasOwnProperty.call(stubs, request)) return stubs[request];
    return originalLoad.apply(this, arguments);
  };
  try {
    lib = require(tmpFile);
  } finally {
    Module._load = originalLoad;
  }
  global.fetch = async (url, options) => {
    fetchCalls.push({ url: String(url), options });
    return fetchHandler(String(url), options);
  };
});

after(() => {
  global.fetch = originalFetch;
});

beforeEach(() => {
  fetchCalls = [];
  fetchHandler = () => jsonResponse(500, { error: { message: 'unmocked' } });
});

describe('public config gate', () => {
  it('is unavailable until app ID and config ID exist, naming what is missing', () => {
    const cfg = lib.getEmbeddedSignupPublicConfig({});
    assert.equal(cfg.available, false);
    assert.deepEqual(cfg.missing, ['META_APP_ID', 'WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID']);
  });

  it('is available with numeric IDs and never exposes a secret', () => {
    const cfg = lib.getEmbeddedSignupPublicConfig({
      META_APP_ID: APP_ID,
      WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID: '555444333222111',
      META_APP_SECRET: 'should-not-leak',
    });
    assert.equal(cfg.available, true);
    assert.equal(cfg.appId, APP_ID);
    assert.equal(cfg.configId, '555444333222111');
    assert.ok(!JSON.stringify(cfg).includes('should-not-leak'));
  });
});

describe('session info parsing', () => {
  it('parses a FINISH message with waba and phone ids', () => {
    const parsed = lib.parseEmbeddedSignupMessage(
      JSON.stringify({
        type: 'WA_EMBEDDED_SIGNUP',
        event: 'FINISH',
        data: { waba_id: WABA_ID, phone_number_id: PHONE_ID, business_id: '111222333444555' },
      }),
    );
    assert.deepEqual(parsed, {
      wabaId: WABA_ID,
      phoneNumberId: PHONE_ID,
      businessId: '111222333444555',
      event: 'FINISH',
    });
    assert.equal(lib.isEmbeddedSignupFinish(parsed.event), true);
  });

  it('parses v5 messaging_account_ids and tolerates a missing phone id (coexistence)', () => {
    const parsed = lib.parseEmbeddedSignupMessage({
      type: 'WA_EMBEDDED_SIGNUP',
      event: 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING',
      data: { messaging_account_ids: [WABA_ID] },
    });
    assert.equal(parsed.wabaId, WABA_ID);
    assert.equal(parsed.phoneNumberId, null);
  });

  it('rejects non-embedded and malformed messages', () => {
    assert.equal(lib.parseEmbeddedSignupMessage('not json'), null);
    assert.equal(lib.parseEmbeddedSignupMessage({ type: 'OTHER', event: 'FINISH' }), null);
    const forged = lib.parseEmbeddedSignupMessage({
      type: 'WA_EMBEDDED_SIGNUP',
      event: 'FINISH',
      data: { waba_id: 'nuel@example.com', phone_number_id: '09026365853x' },
    });
    assert.equal(forged.wabaId, null);
    assert.equal(forged.phoneNumberId, null);
  });
});

describe('code exchange and granted scopes', () => {
  it('exchanges the code server-side with the app secret', async () => {
    fetchHandler = () => jsonResponse(200, { access_token: 'bisu-token' });
    const { accessToken } = await lib.exchangeEmbeddedSignupCode('the-code');
    assert.equal(accessToken, 'bisu-token');
    assert.ok(fetchCalls[0].url.includes('/oauth/access_token'));
    assert.ok(fetchCalls[0].url.includes('code=the-code'));
    assert.ok(fetchCalls[0].url.includes(`client_id=${APP_ID}`));
  });

  it('a rejected code is terminal with a reconnect message', async () => {
    fetchHandler = () => jsonResponse(400, { error: { message: 'Code expired' } });
    await assert.rejects(() => lib.exchangeEmbeddedSignupCode('stale'), /Code expired/);
  });

  it('reads granted WABA ids from debug_token granular scopes', async () => {
    fetchHandler = () =>
      jsonResponse(200, {
        data: {
          granular_scopes: [
            { scope: 'whatsapp_business_management', target_ids: [WABA_ID] },
            { scope: 'whatsapp_business_messaging', target_ids: [WABA_ID] },
            { scope: 'pages_show_list', target_ids: ['999888777666555'] },
          ],
        },
      });
    assert.deepEqual(await lib.fetchGrantedWabaIds('bisu-token'), [WABA_ID]);
    assert.ok(fetchCalls[0].url.includes('/debug_token'));
  });
});

describe('asset resolution', () => {
  function mockGraph({ granted, numbers }) {
    fetchHandler = (url) => {
      if (url.includes('/debug_token')) {
        return jsonResponse(200, {
          data: {
            granular_scopes: [
              { scope: 'whatsapp_business_management', target_ids: granted },
            ],
          },
        });
      }
      if (url.includes('/phone_numbers')) {
        return jsonResponse(200, { data: numbers });
      }
      return jsonResponse(500, { error: { message: 'unmocked' } });
    };
  }

  it('uses supplied ids when they match the grant', async () => {
    mockGraph({ granted: [WABA_ID], numbers: [] });
    const resolved = await lib.resolveEmbeddedSignupAssets({
      accessToken: 't',
      wabaId: WABA_ID,
      phoneNumberId: PHONE_ID,
    });
    assert.deepEqual(resolved, { wabaId: WABA_ID, phoneNumberId: PHONE_ID });
  });

  it('refuses a supplied WABA the token was not granted', async () => {
    mockGraph({ granted: ['111111111111111'], numbers: [] });
    await assert.rejects(
      () => lib.resolveEmbeddedSignupAssets({ accessToken: 't', wabaId: WABA_ID, phoneNumberId: PHONE_ID }),
      /not among the accounts granted/,
    );
  });

  it('discovers waba and the single phone number when the message omitted them', async () => {
    mockGraph({
      granted: [WABA_ID],
      numbers: [{ id: PHONE_ID, display_phone_number: '+234 902 636 5853', status: 'CONNECTED' }],
    });
    const resolved = await lib.resolveEmbeddedSignupAssets({ accessToken: 't' });
    assert.deepEqual(resolved, { wabaId: WABA_ID, phoneNumberId: PHONE_ID });
  });

  it('never guesses between several numbers', async () => {
    mockGraph({
      granted: [WABA_ID],
      numbers: [
        { id: PHONE_ID, display_phone_number: '+234 111' },
        { id: '105234987654322', display_phone_number: '+234 222' },
      ],
    });
    await assert.rejects(
      () => lib.resolveEmbeddedSignupAssets({ accessToken: 't', wabaId: WABA_ID }),
      /several numbers/,
    );
  });
});

describe('phone registration', () => {
  it('registers with messaging_product and pin', async () => {
    fetchHandler = () => jsonResponse(200, { success: true });
    const result = await lib.registerWhatsAppPhoneNumber(PHONE_ID, 't', '123456');
    assert.equal(result.registered, true);
    assert.ok(fetchCalls[0].url.endsWith(`/${PHONE_ID}/register`));
    assert.deepEqual(JSON.parse(fetchCalls[0].options.body), {
      messaging_product: 'whatsapp',
      pin: '123456',
    });
  });

  it('surfaces Meta refusal with code and subcode', async () => {
    fetchHandler = () =>
      jsonResponse(400, { error: { message: 'PIN mismatch', code: 100, error_subcode: 2388001 } });
    const result = await lib.registerWhatsAppPhoneNumber(PHONE_ID, 't', '000000');
    assert.equal(result.registered, false);
    assert.equal(result.error, 'PIN mismatch');
    assert.equal(result.errorSubcode, 2388001);
  });
});

describe('wiring pins', () => {
  const card = fs.readFileSync(
    path.join(root, 'src/app/(saas)/settings/WhatsAppConfigCard.tsx'),
    'utf8',
  );
  const route = fs.readFileSync(
    path.join(root, 'src/app/api/integrations/whatsapp/embedded-signup/route.ts'),
    'utf8',
  );
  const status = fs.readFileSync(
    path.join(root, 'src/app/api/integrations/whatsapp/status/route.ts'),
    'utf8',
  );

  it('card gives one clear next step and hides operator jargon from clients', () => {
    assert.ok(card.includes('Connect WhatsApp with Facebook'));
    assert.ok(card.includes('You only need your WhatsApp number — no account IDs, no tokens'));
    // Support-assisted until Embedded Signup is live: one dominant action.
    assert.ok(card.includes('Connect my WhatsApp with support'));
    assert.ok(card.includes('We will connect your WhatsApp number with you'));
    // No configuration names or manual form in the client view; the manual
    // form exists only behind the operator ?advanced=1 view.
    assert.ok(!card.includes('missing.join'));
    assert.ok(!card.includes('Facebook connect is not switched on yet'));
    assert.ok(card.includes("get('advanced') === '1'"));
    assert.ok(card.includes('showAdvanced && !connection?.connected'));
  });

  it('card launches FB.login with config_id, code response and coexistence', () => {
    assert.ok(card.includes('config_id: embedded.configId'));
    assert.ok(card.includes("response_type: 'code'"));
    assert.ok(card.includes('override_default_response_type: true'));
    assert.ok(card.includes("featureType: 'whatsapp_business_app_onboarding'"));
    assert.ok(card.includes("event.origin !== 'https://www.facebook.com'"));
    assert.ok(card.includes('connect.facebook.net/en_US/sdk.js'));
  });

  it('route exchanges server-side, subscribes, registers and stores encrypted', () => {
    assert.ok(route.includes('exchangeEmbeddedSignupCode'));
    assert.ok(route.includes('resolveEmbeddedSignupAssets'));
    assert.ok(route.includes('subscribeWabaToApp'));
    assert.ok(route.includes('registerWhatsAppPhoneNumber'));
    assert.ok(route.includes('encryptToken(accessToken)'));
    assert.ok(route.includes('requireIntegrationManager'));
    const successBlock = route.slice(route.indexOf('success: true'));
    assert.ok(!successBlock.includes('accessToken'), 'token must never return to the browser');
  });

  it('status exposes only the public launch config', () => {
    assert.ok(status.includes('embeddedSignup: getEmbeddedSignupPublicConfig()'));
  });
});
