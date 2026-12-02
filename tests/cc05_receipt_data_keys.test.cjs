const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');

// The CC-05 renderer (src/lib/email/templates/closecraft.ts, CC05Data in
// src/lib/email/types.ts) reads snake_case keys. The two production call
// sites historically passed camelCase keys, so every rendered field came
// out as "undefined" (subject: "Payment received for undefined") or blank.
// This suite renders the real template with each call site's payload shape
// and pins the call sites to the renderer's snake_case contract.

const SNAKE_KEYS = [
  'first_name',
  'workspace_name',
  'plan_name',
  'billing_period',
  'amount_paid',
  'payment_reference',
  'dashboard_url',
  'billing_url',
];

const CAMEL_KEYS = [
  'firstName',
  'workspaceName',
  'planName',
  'billingPeriod',
  'amountPaid',
  'paymentReference',
  'dashboardUrl',
  'billingUrl',
];

function renderCC05(payload) {
  const scriptPath = path.join(os.tmpdir(), `cc05-render-${process.pid}.mts`);
  const templateModule = path.join(ROOT, 'src/lib/email/templates/closecraft.ts');
  fs.writeFileSync(
    scriptPath,
    [
      `import { renderClosecraftEmail } from ${JSON.stringify(templateModule)};`,
      `const payload = JSON.parse(process.env.CC05_PAYLOAD || '{}');`,
      `const rendered = renderClosecraftEmail('CC-05', payload);`,
      `process.stdout.write(JSON.stringify(rendered));`,
    ].join('\n')
  );
  try {
    const out = execFileSync(path.join(ROOT, 'node_modules', '.bin', 'tsx'), [scriptPath], {
      cwd: ROOT,
      env: { ...process.env, CC05_PAYLOAD: JSON.stringify(payload) },
      encoding: 'utf8',
      timeout: 60000,
    });
    return JSON.parse(out);
  } finally {
    fs.rmSync(scriptPath, { force: true });
  }
}

function assertReceiptRenders(rendered, expected) {
  const surfaces = {
    subject: rendered.subject,
    preheader: rendered.preheader,
    html: rendered.html,
    text: rendered.text,
  };
  for (const [name, surface] of Object.entries(surfaces)) {
    assert.ok(!surface.includes('undefined'), `CC-05 ${name} must not contain "undefined"`);
  }
  assert.equal(rendered.subject, `Payment received for ${expected.workspace_name}`);
  assert.ok(rendered.html.includes(expected.workspace_name), 'HTML must show the workspace name');
  assert.ok(rendered.html.includes(expected.amount_paid), 'HTML must show the amount paid');
  assert.ok(rendered.html.includes(expected.plan_name), 'HTML must show the plan name');
  assert.ok(rendered.text.includes(expected.amount_paid), 'Text must show the amount paid');
  assert.ok(rendered.text.includes(expected.plan_name), 'Text must show the plan name');
  assert.ok(rendered.text.includes(expected.payment_reference), 'Text must show the payment reference');
  assert.ok(rendered.html.includes(expected.dashboard_url), 'HTML must link to the dashboard');
  assert.ok(rendered.html.includes(expected.billing_url), 'HTML must link to billing');
}

// Payload shaped exactly like the Bachs call site (src/lib/payments/bachs.ts)
// passes after the fix: snake_case keys, formatted amount, plan + interval.
const BACHS_PAYLOAD = {
  first_name: 'Ada',
  workspace_name: 'Acme Growth Labs',
  plan_name: 'GROWTH',
  billing_period: 'Annual (12 Months)',
  amount_paid: '₦420,000',
  payment_reference: 'INV-2026-001 / Receipt RCP-1001',
  dashboard_url: 'https://www.closecrafthq.com/dashboard',
  billing_url: 'https://www.closecrafthq.com/billing',
};

// Payload shaped exactly like the Paystack webhook call site
// (src/app/api/webhooks/paystack/route.ts) passes after the fix.
const PAYSTACK_PAYLOAD = {
  first_name: 'there',
  workspace_name: 'Beta Ventures',
  plan_name: 'Pro',
  billing_period: 'Monthly',
  amount_paid: '₦35,000',
  payment_reference: 'PSK_REF_123456',
  dashboard_url: 'https://www.closecrafthq.com/dashboard',
  billing_url: 'https://www.closecrafthq.com/billing',
};

test('CC-05 payment receipt renders real values, never "undefined"', async (t) => {
  await t.test('Bachs call-site payload shape renders workspace, amount and plan', () => {
    assertReceiptRenders(renderCC05(BACHS_PAYLOAD), BACHS_PAYLOAD);
  });

  await t.test('Paystack call-site payload shape renders workspace, amount and plan', () => {
    assertReceiptRenders(renderCC05(PAYSTACK_PAYLOAD), PAYSTACK_PAYLOAD);
  });

  await t.test('Negative control: the old camelCase payload reproduces the bug', () => {
    const legacyCamelPayload = {
      firstName: 'Ada',
      workspaceName: 'Acme Growth Labs',
      planName: 'GROWTH',
      billingPeriod: 'Annual (12 Months)',
      amountPaid: '₦420,000',
      paymentReference: 'INV-2026-001 / Receipt RCP-1001',
      dashboardUrl: 'https://www.closecrafthq.com/dashboard',
      billingUrl: 'https://www.closecrafthq.com/billing',
    };
    const rendered = renderCC05(legacyCamelPayload);
    assert.ok(
      rendered.subject.includes('undefined'),
      'camelCase keys must still produce the broken subject (guards the assertions above)'
    );
  });
});

test('CC-05 production call sites pass the renderer snake_case keys', async (t) => {
  const callSites = [
    'src/lib/payments/bachs.ts',
    'src/app/api/webhooks/paystack/route.ts',
  ];

  for (const rel of callSites) {
    await t.test(`${rel} sends snake_case data for CC-05`, () => {
      const source = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      const anchor = source.indexOf("templateId: 'CC-05'");
      assert.ok(anchor >= 0, `${rel} must contain a CC-05 dispatch`);
      // The data object for the CC-05 dispatch sits within this window;
      // scoping to it keeps later dispatches (e.g. CC-06) out of the check.
      const window = source.slice(anchor, anchor + 1200);
      for (const key of SNAKE_KEYS) {
        assert.ok(window.includes(`${key}:`), `${rel} CC-05 data must include ${key}`);
      }
      for (const key of CAMEL_KEYS) {
        assert.ok(!window.includes(`${key}:`), `${rel} CC-05 data must not include camelCase ${key}`);
      }
    });
  }
});
