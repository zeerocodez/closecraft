// Funnel Phase C1: Trial Conversion Engine.
//
// Before this change the trial lifecycle was silent — CC-03 ("trial ends
// tomorrow") and CC-04 ("trial has ended") existed as templates but no
// code sent them, CC-02 ("workspace ready") was never dispatched, and
// trial users got no activation guidance. These tests execute the REAL
// trial lifecycle sweep, the REAL transactional email service and the
// REAL CC template renderers (transpiled) against a stubbed database
// and a stubbed mail transport, and pin:
//   - CC-03 fires once for a trial ending within 24h, not for one
//     ending in 5 days
//   - CC-04 fires once after the trial ends (never-paid orgs only)
//   - converted organizations receive nothing at any step
//   - drip steps CC-11/CC-12/CC-13 fire on days 1/3/5 and stop on
//     conversion
//   - a second sweep is a no-op (durable once-only via the email log)
//   - a FAILED send is retried; a SENT one never repeats
//   - CC-02 workspace-ready dispatch sends once per organization
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('module');
const ts = require('typescript');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const T0 = new Date('2026-12-10T09:00:00.000Z').getTime();

// ---- transpile the real modules into a tmp tree ---------------------------
function transpileTree() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trial-lifecycle-'));
  const files = [
    'src/lib/email/types.ts',
    'src/lib/email/base-layout.ts',
    'src/lib/email/templates/closecraft.ts',
    'src/lib/email/templates/dss.ts',
    'src/lib/email/service.ts',
    'src/lib/marketing/trialLifecycle.ts',
  ];
  for (const rel of files) {
    const { outputText } = ts.transpileModule(read(rel), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        esModuleInterop: true,
      },
      fileName: path.basename(rel),
    });
    const out = path.join(tmp, rel.replace(/\.ts$/, '.js'));
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, outputText);
  }
  return tmp;
}

// ---- shared, reconfigurable stub state ------------------------------------
let state;
function freshState() {
  return {
    subscriptions: [],
    organizations: new Map(),
    emailLogs: new Map(),
  };
}

const fakeDb = {
  workspaceSubscription: {
    findMany: async ({ where = {}, take } = {}) => {
      let rows = state.subscriptions.slice();
      if (where.status) rows = rows.filter((r) => r.status === where.status);
      if (where.paidThroughDate === null) rows = rows.filter((r) => r.paidThroughDate === null);
      if (where.trialEndsAt?.gte) rows = rows.filter((r) => r.trialEndsAt >= where.trialEndsAt.gte);
      rows.sort((a, b) => a.trialEndsAt - b.trialEndsAt);
      if (take) rows = rows.slice(0, take);
      return rows;
    },
    findUnique: async ({ where }) =>
      state.subscriptions.find((r) => r.organizationId === where.organizationId) || null,
  },
  organization: {
    findUnique: async ({ where }) => state.organizations.get(where.id) || null,
  },
  transactionalEmailLog: {
    findUnique: async ({ where }) => state.emailLogs.get(where.deduplicationKey) || null,
    create: async ({ data }) => {
      if (state.emailLogs.has(data.deduplicationKey)) {
        throw new Error('Unique constraint failed on deduplicationKey');
      }
      const row = { id: `log-${state.emailLogs.size + 1}`, ...data };
      state.emailLogs.set(data.deduplicationKey, row);
      return row;
    },
    delete: async ({ where }) => {
      state.emailLogs.delete(where.deduplicationKey);
    },
  },
};

let transportMode;
let transportCalls;
async function fakeSendTransactionalEmail({ to, subject, html, text }) {
  if (transportMode === 'fail') {
    return { success: false, error: 'provider unavailable' };
  }
  transportCalls.push({ to, subject, html, text });
  return { success: true, data: { id: `mock-${transportCalls.length}` } };
}

// ---- fixture helpers -------------------------------------------------------
function addOrg(orgId, { ownerEmail, ownerName = 'Ada Owner', workspaceName }) {
  state.organizations.set(orgId, {
    id: orgId,
    name: workspaceName || `${orgId} Workspace`,
    members: [
      {
        role: 'ADMIN',
        createdAt: new Date(T0 - 30 * DAY),
        user: { email: ownerEmail, name: ownerName },
      },
    ],
  });
}

function addSub(orgId, { status = 'TRIALING', trialStartedAt, trialEndsAt, paidThroughDate = null }) {
  const row = { organizationId: orgId, status, trialStartedAt, trialEndsAt, paidThroughDate };
  state.subscriptions.push(row);
  return row;
}

function sendsTo(email) {
  return transportCalls.filter((c) => c.to === email);
}

let trialLifecycle;
let emailService;

describe('Funnel C1 — Trial Conversion Engine', () => {
  before(() => {
    delete process.env.EMAIL_TEST_MODE;
    delete process.env.EMAIL_ALLOWLIST;
    process.env.NEXT_PUBLIC_APP_URL = 'https://app.test';

    const tmp = transpileTree();
    const servicePath = path.join(tmp, 'src/lib/email/service.js');
    const lifecyclePath = path.join(tmp, 'src/lib/marketing/trialLifecycle.js');

    const originalLoad = Module._load;
    Module._load = function (request, parent, isMain) {
      if (request === '@/lib/db') return { db: fakeDb };
      if (request === '@/lib/email') return { sendTransactionalEmail: fakeSendTransactionalEmail };
      if (request === '@/lib/email/service') return originalLoad.call(this, servicePath, parent, isMain);
      return originalLoad.call(this, request, parent, isMain);
    };
    try {
      emailService = require(servicePath);
      trialLifecycle = require(lifecyclePath);
    } finally {
      Module._load = originalLoad;
    }
  });

  after(() => {
    delete process.env.NEXT_PUBLIC_APP_URL;
  });

  beforeEach(() => {
    state = freshState();
    transportMode = 'ok';
    transportCalls = [];
  });

  it('CC-03 fires once for a trial ending within 24h, and not for one ending in 5 days', async () => {
    addOrg('org-a', { ownerEmail: 'a@example.com' });
    addSub('org-a', {
      trialStartedAt: new Date(T0 - 6 * DAY),
      trialEndsAt: new Date(T0 + 12 * HOUR),
    });
    addOrg('org-b', { ownerEmail: 'b@example.com' });
    addSub('org-b', {
      trialStartedAt: new Date(T0 - 2 * DAY),
      trialEndsAt: new Date(T0 + 5 * DAY),
    });
    addOrg('org-c', { ownerEmail: 'c@example.com' });
    addSub('org-c', {
      trialStartedAt: new Date(T0 - 2 * HOUR),
      trialEndsAt: new Date(T0 + 5 * DAY),
    });

    const summary = await trialLifecycle.runTrialLifecycleSweep(new Date(T0));

    const aSends = sendsTo('a@example.com');
    assert.strictEqual(aSends.length, 1, 'org-a receives exactly one email');
    assert.strictEqual(aSends[0].subject, 'Your Closecraft trial ends tomorrow');

    const bSends = sendsTo('b@example.com');
    assert.ok(
      !bSends.some((s) => s.subject === 'Your Closecraft trial ends tomorrow'),
      'org-b (5 days left) must not receive CC-03'
    );
    assert.strictEqual(bSends.length, 1, 'org-b is on day 2 and receives the day-1 drip email');
    assert.strictEqual(bSends[0].subject, 'Connect WhatsApp and Meta Ads to your Closecraft workspace');

    assert.strictEqual(sendsTo('c@example.com').length, 0, 'org-c (2 hours old) receives nothing');
    assert.strictEqual(summary.sent, 2);

    // Second sweep at the same moment: a durable no-op.
    const again = await trialLifecycle.runTrialLifecycleSweep(new Date(T0));
    assert.strictEqual(again.sent, 0, 'second sweep sends nothing');
    assert.strictEqual(transportCalls.length, 2, 'no additional mail transport calls');
  });

  it('CC-04 fires once after the trial ends for never-paid orgs; lapsed payers and stale trials get nothing', async () => {
    addOrg('org-d', { ownerEmail: 'd@example.com' });
    addSub('org-d', {
      trialStartedAt: new Date(T0 - 8 * DAY),
      trialEndsAt: new Date(T0 - 1 * DAY),
    });
    addOrg('org-e', { ownerEmail: 'e@example.com' });
    addSub('org-e', {
      status: 'EXPIRED',
      trialStartedAt: new Date(T0 - 9 * DAY),
      trialEndsAt: new Date(T0 - 2 * DAY),
    });
    addOrg('org-f', { ownerEmail: 'f@example.com' });
    addSub('org-f', {
      status: 'EXPIRED',
      trialStartedAt: new Date(T0 - 40 * DAY),
      trialEndsAt: new Date(T0 - 2 * DAY),
      paidThroughDate: new Date(T0 - 20 * DAY), // paid once, then lapsed
    });
    addOrg('org-g', { ownerEmail: 'g@example.com' });
    addSub('org-g', {
      trialStartedAt: new Date(T0 - 30 * DAY),
      trialEndsAt: new Date(T0 - 20 * DAY), // ended beyond the recency window
    });

    const summary = await trialLifecycle.runTrialLifecycleSweep(new Date(T0));
    assert.strictEqual(summary.sent, 2);
    assert.strictEqual(sendsTo('d@example.com').length, 1);
    assert.strictEqual(sendsTo('d@example.com')[0].subject, 'Your Closecraft trial has ended');
    assert.strictEqual(sendsTo('e@example.com').length, 1);
    assert.strictEqual(sendsTo('e@example.com')[0].subject, 'Your Closecraft trial has ended');
    assert.strictEqual(sendsTo('f@example.com').length, 0, 'lapsed payer is not a trial case');
    assert.strictEqual(sendsTo('g@example.com').length, 0, 'trial that ended 20 days ago is stale');

    const again = await trialLifecycle.runTrialLifecycleSweep(new Date(T0));
    assert.strictEqual(again.sent, 0, 'second sweep is a no-op');
    assert.strictEqual(transportCalls.length, 2);
  });

  it('converted organizations receive nothing at any step', async () => {
    addOrg('org-h', { ownerEmail: 'h@example.com' });
    addSub('org-h', {
      trialStartedAt: new Date(T0 - 1 * DAY),
      trialEndsAt: new Date(T0 + 6 * DAY),
      paidThroughDate: new Date(T0 + 30 * DAY), // paid on trial day 1
    });
    addOrg('org-i', { ownerEmail: 'i@example.com' });
    addSub('org-i', {
      trialStartedAt: new Date(T0 - 8 * DAY),
      trialEndsAt: new Date(T0 - 1 * DAY),
      paidThroughDate: new Date(T0 + 30 * DAY), // paid after the trial ended
    });

    for (const offset of [0, 2 * DAY, 4 * DAY, 5 * DAY, 6 * DAY, 8 * DAY]) {
      const summary = await trialLifecycle.runTrialLifecycleSweep(new Date(T0 + offset));
      assert.strictEqual(summary.sent, 0, `no sends at offset ${offset}`);
    }
    assert.strictEqual(transportCalls.length, 0);
  });

  it('drip steps fire on their days, in order, ending with CC-04 as the last word', async () => {
    addOrg('org-j', { ownerEmail: 'j@example.com' });
    addSub('org-j', {
      trialStartedAt: new Date(T0),
      trialEndsAt: new Date(T0 + 7 * DAY),
    });

    await trialLifecycle.runTrialLifecycleSweep(new Date(T0 + 12 * HOUR));
    assert.strictEqual(transportCalls.length, 0, 'nothing before day 1');

    await trialLifecycle.runTrialLifecycleSweep(new Date(T0 + 1 * DAY));
    assert.strictEqual(transportCalls.length, 1, 'day 1: CC-11');

    await trialLifecycle.runTrialLifecycleSweep(new Date(T0 + 2 * DAY));
    assert.strictEqual(transportCalls.length, 1, 'day 2: nothing new');

    await trialLifecycle.runTrialLifecycleSweep(new Date(T0 + 3 * DAY));
    assert.strictEqual(transportCalls.length, 2, 'day 3: CC-12');

    await trialLifecycle.runTrialLifecycleSweep(new Date(T0 + 5 * DAY));
    assert.strictEqual(transportCalls.length, 3, 'day 5: CC-13');

    await trialLifecycle.runTrialLifecycleSweep(new Date(T0 + 6 * DAY));
    assert.strictEqual(transportCalls.length, 4, 'day 6: CC-03');

    await trialLifecycle.runTrialLifecycleSweep(new Date(T0 + 7 * DAY + HOUR));
    assert.strictEqual(transportCalls.length, 5, 'after end: CC-04');

    assert.deepStrictEqual(
      transportCalls.map((c) => c.subject),
      [
        'Connect WhatsApp and Meta Ads to your Closecraft workspace',
        'Work your first follow-up in Closecraft',
        'Two days left on your Closecraft trial',
        'Your Closecraft trial ends tomorrow',
        'Your Closecraft trial has ended',
      ]
    );
    for (const call of transportCalls) {
      assert.ok(!call.text.includes('undefined'), 'rendered email contains no undefined fields');
    }
    assert.ok(
      transportCalls[0].text.includes('https://app.test/onboarding'),
      'CC-11 links the onboarding checklist'
    );
  });

  it('the drip stops the moment the organization converts', async () => {
    addOrg('org-k', { ownerEmail: 'k@example.com' });
    const row = addSub('org-k', {
      trialStartedAt: new Date(T0),
      trialEndsAt: new Date(T0 + 7 * DAY),
    });

    await trialLifecycle.runTrialLifecycleSweep(new Date(T0 + 1 * DAY));
    assert.strictEqual(transportCalls.length, 1, 'day 1 drip sent before conversion');

    row.paidThroughDate = new Date(T0 + 30 * DAY); // converts on day 2

    for (const offset of [3 * DAY, 5 * DAY, 6 * DAY, 8 * DAY]) {
      const summary = await trialLifecycle.runTrialLifecycleSweep(new Date(T0 + offset));
      assert.strictEqual(summary.sent, 0, `no sends after conversion (offset ${offset})`);
    }
    assert.strictEqual(transportCalls.length, 1, 'CC-11 was the last email the org received');
  });

  it('a FAILED send is retried on the next sweep; a SENT one never repeats', async () => {
    addOrg('org-l', { ownerEmail: 'l@example.com' });
    addSub('org-l', {
      trialStartedAt: new Date(T0 - 6 * DAY),
      trialEndsAt: new Date(T0 + 12 * HOUR),
    });

    transportMode = 'fail';
    const failed = await trialLifecycle.runTrialLifecycleSweep(new Date(T0));
    assert.strictEqual(failed.sent, 0);
    assert.strictEqual(failed.failed, 1);
    assert.strictEqual(state.emailLogs.get('cc-03-org-l')?.status, 'FAILED');

    transportMode = 'ok';
    const retried = await trialLifecycle.runTrialLifecycleSweep(new Date(T0));
    assert.strictEqual(retried.sent, 1, 'the failed CC-03 is retried and delivered');
    assert.strictEqual(sendsTo('l@example.com').length, 1);
    assert.strictEqual(state.emailLogs.get('cc-03-org-l')?.status, 'SENT');

    const again = await trialLifecycle.runTrialLifecycleSweep(new Date(T0));
    assert.strictEqual(again.sent, 0);
    assert.strictEqual(sendsTo('l@example.com').length, 1, 'still exactly one CC-03');
  });

  it('CC-02 workspace-ready dispatch sends once per organization', async () => {
    addOrg('org-m', { ownerEmail: 'm@example.com', workspaceName: 'M Workspace' });
    addSub('org-m', {
      trialStartedAt: new Date(T0),
      trialEndsAt: new Date(T0 + 7 * DAY),
    });

    const first = await trialLifecycle.dispatchWorkspaceReadyEmail({
      organizationId: 'org-m',
      email: 'm@example.com',
      name: 'Ada Owner',
    });
    assert.strictEqual(first.status, 'SENT');
    assert.strictEqual(transportCalls.length, 1);
    assert.strictEqual(transportCalls[0].subject, 'Your Closecraft workspace is ready');
    assert.ok(transportCalls[0].text.includes('M Workspace'));
    assert.ok(transportCalls[0].text.includes('Hi Ada,'));

    const second = await trialLifecycle.dispatchWorkspaceReadyEmail({
      organizationId: 'org-m',
      email: 'm@example.com',
      name: 'Ada Owner',
    });
    assert.strictEqual(second.status, 'DEDUPLICATED');
    assert.strictEqual(transportCalls.length, 1, 'CC-02 is never sent twice to one org');
  });

  it('the new drip templates render with exact subjects and complete data', () => {
    const cc11 = emailService.renderEmail('CC-11', {
      first_name: 'Ada',
      workspace_name: 'Acme',
      onboarding_url: 'https://app.test/onboarding',
    });
    assert.strictEqual(cc11.subject, 'Connect WhatsApp and Meta Ads to your Closecraft workspace');
    assert.ok(cc11.text.includes('Acme'));
    assert.ok(!cc11.text.includes('undefined'));

    const cc12 = emailService.renderEmail('CC-12', {
      first_name: 'Ada',
      workspace_name: 'Acme',
      inbox_url: 'https://app.test/inbox',
    });
    assert.strictEqual(cc12.subject, 'Work your first follow-up in Closecraft');
    assert.ok(!cc12.text.includes('undefined'));

    const cc13 = emailService.renderEmail('CC-13', {
      first_name: 'Ada',
      workspace_name: 'Acme',
      trial_end_datetime: '17 December 2026 at 09:00 WAT',
      billing_url: 'https://app.test/billing',
    });
    assert.strictEqual(cc13.subject, 'Two days left on your Closecraft trial');
    assert.ok(cc13.text.includes('17 December 2026 at 09:00 WAT'));
    assert.ok(!cc13.text.includes('undefined'));
  });

  it('wiring: the sweep is registered as a daily Inngest cron and CC-02 is dispatched on verification', () => {
    const cron = read('src/lib/inngest/cron.ts');
    assert.match(cron, /trialLifecycleSweep/);
    assert.match(cron, /cron: '0 8 \* \* \*'/);

    const route = read('src/app/api/inngest/route.ts');
    assert.match(route, /trialLifecycleSweep/);

    const verify = read('src/app/api/auth/verify-email/route.ts');
    assert.match(verify, /dispatchWorkspaceReadyEmail/);
  });
});
