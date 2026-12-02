const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');

// The CC-06 renderer (src/lib/email/templates/closecraft.ts, CC06Data in
// src/lib/email/types.ts) reads snake_case keys. The one production call
// site (Paystack webhook, charge.failed) historically passed camelCase
// keys, so the payment-failed email rendered "undefined" for the amount,
// workspace, billing link and reference. The same camelCase disease lived
// in the two admin fixture sources — the DSS admin preview dataset
// (src/app/dss/admin/emails/page.tsx) and the admin test-send payload
// (src/app/api/admin/emails/test/route.ts) — making previews and test
// sends render broken for every snake_case template. This suite renders
// the real templates with each source's payload shape and pins all three
// sources to the renderers' snake_case contract.

const ALL_TEMPLATES = [
  'CC-01', 'CC-02', 'CC-03', 'CC-04', 'CC-05', 'CC-06', 'CC-07', 'CC-08',
  'CC-09', 'CC-10', 'CC-11', 'CC-12', 'CC-13',
  'DSS-01', 'DSS-02', 'DSS-03', 'DSS-04', 'DSS-05', 'DSS-06', 'DSS-07',
  'DSS-08', 'DSS-09', 'DSS-10', 'DSS-11',
];

const CC06_SNAKE_KEYS = [
  'first_name',
  'workspace_name',
  'amount_due',
  'billing_url',
  'order_reference',
];

const CC06_CAMEL_KEYS = [
  'firstName',
  'workspaceName',
  'amountDue',
  'billingUrl',
  'orderReference',
];

// Render one or more templates with the real dispatchers via tsx, the
// same mechanism tests/cc05_receipt_data_keys.test.cjs uses. `jobs` is an
// array of { templateId, payload }; returns the rendered emails in order.
function renderJobs(jobs) {
  const scriptPath = path.join(os.tmpdir(), `cc06-render-${process.pid}.mts`);
  const ccModule = path.join(ROOT, 'src/lib/email/templates/closecraft.ts');
  const dssModule = path.join(ROOT, 'src/lib/email/templates/dss.ts');
  fs.writeFileSync(
    scriptPath,
    [
      `import { renderClosecraftEmail } from ${JSON.stringify(ccModule)};`,
      `import { renderDSSEmail } from ${JSON.stringify(dssModule)};`,
      `const jobs = JSON.parse(process.env.CC06_JOBS || '[]');`,
      `const out = jobs.map((job) => job.templateId.startsWith('DSS')`,
      `  ? renderDSSEmail(job.templateId, job.payload)`,
      `  : renderClosecraftEmail(job.templateId, job.payload));`,
      `process.stdout.write(JSON.stringify(out));`,
    ].join('\n')
  );
  try {
    const out = execFileSync(path.join(ROOT, 'node_modules', '.bin', 'tsx'), [scriptPath], {
      cwd: ROOT,
      env: { ...process.env, CC06_JOBS: JSON.stringify(jobs) },
      encoding: 'utf8',
      timeout: 120000,
      maxBuffer: 64 * 1024 * 1024,
    });
    return JSON.parse(out);
  } finally {
    fs.rmSync(scriptPath, { force: true });
  }
}

function assertNoUndefined(rendered, label) {
  for (const surface of ['subject', 'preheader', 'html', 'text']) {
    assert.ok(
      !String(rendered[surface]).includes('undefined'),
      `${label} ${surface} must not contain "undefined"`
    );
  }
  assert.ok(rendered.subject.length > 0, `${label} subject must not be empty`);
}

// Extract the object literal assigned to `const <name>` in a TS/TSX source
// file (brace-matched) and evaluate it with the given stub bindings. The
// fixture literals contain only strings, booleans and template literals.
function extractObjectLiteral(relPath, constName, bindings) {
  const source = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
  const anchor = source.indexOf(`const ${constName}`);
  assert.ok(anchor >= 0, `${relPath} must declare const ${constName}`);
  const start = source.indexOf('{', anchor);
  let depth = 0;
  let end = -1;
  let inString = null;
  for (let i = start; i < source.length; i++) {
    const ch = source[i];
    if (inString) {
      if (ch === '\\') i++;
      else if (ch === inString) inString = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') inString = ch;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) { end = i; break; }
    }
  }
  assert.ok(end > start, `${relPath}: could not brace-match const ${constName}`);
  const literal = source.slice(start, end + 1);
  const names = Object.keys(bindings);
  const fn = new Function(...names, `'use strict'; return (${literal});`);
  return fn(...names.map((n) => bindings[n]));
}

// Required (non-optional) data keys per template, parsed from the *Data
// types in src/lib/email/types.ts so the fixture assertions track the
// renderer contract instead of a hand-copied list.
function requiredKeysByTemplate() {
  const types = fs.readFileSync(path.join(ROOT, 'src/lib/email/types.ts'), 'utf8');
  const base = new Set();
  const baseMatch = types.match(/export type BaseEmailData = \{([^}]*)\}/);
  for (const m of baseMatch[1].matchAll(/(\w+)(\?)?:/g)) {
    if (!m[2]) base.add(m[1]);
  }
  const required = {};
  for (const m of types.matchAll(/export type ((?:CC|DSS)\d+)Data = BaseEmailData & \{([^}]*)\}/g)) {
    const keys = new Set(base);
    for (const km of m[2].matchAll(/(\w+)(\?)?:/g)) {
      if (!km[2]) keys.add(km[1]);
    }
    required[`${m[1].slice(0, 2)}-${m[1].slice(2)}`] = keys;
  }
  return required;
}

const BASE_URL = 'https://www.closecrafthq.com';

// Payload shaped exactly like the Paystack webhook call site
// (src/app/api/webhooks/paystack/route.ts) passes after the fix.
const WEBHOOK_PAYLOAD = {
  first_name: 'there',
  workspace_name: 'Beta Ventures',
  amount_due: '₦35,000',
  billing_url: 'https://www.closecrafthq.com/billing',
  order_reference: 'PSK_REF_123456',
};

test('CC-06 payment-failed email renders real values, never "undefined"', async (t) => {
  await t.test('Webhook call-site payload shape renders amount, workspace and reference', () => {
    const [rendered] = renderJobs([{ templateId: 'CC-06', payload: WEBHOOK_PAYLOAD }]);
    assertNoUndefined(rendered, 'CC-06');
    assert.ok(rendered.html.includes(WEBHOOK_PAYLOAD.workspace_name), 'HTML must show the workspace name');
    assert.ok(rendered.html.includes(WEBHOOK_PAYLOAD.amount_due), 'HTML must show the amount due');
    assert.ok(rendered.text.includes(WEBHOOK_PAYLOAD.amount_due), 'Text must show the amount due');
    assert.ok(rendered.text.includes(WEBHOOK_PAYLOAD.order_reference), 'Text must show the order reference');
    assert.ok(rendered.html.includes(WEBHOOK_PAYLOAD.billing_url), 'HTML must link to billing');
  });

  await t.test('Negative control: the old camelCase payload reproduces the bug', () => {
    const legacyCamelPayload = {
      firstName: 'there',
      workspaceName: 'Beta Ventures',
      amountDue: '₦35,000',
      billingUrl: 'https://www.closecrafthq.com/billing',
      orderReference: 'PSK_REF_123456',
    };
    const [rendered] = renderJobs([{ templateId: 'CC-06', payload: legacyCamelPayload }]);
    // With camelCase keys the HTML fields render blank (escapeHtml maps
    // undefined to '') while the plain-text body interpolates the missing
    // values literally — "payment of undefined for undefined".
    assert.ok(
      rendered.text.includes('undefined'),
      'camelCase keys must still produce the broken email (guards the assertions above)'
    );
  });
});

test('CC-06 production call site passes the renderer snake_case keys', () => {
  const rel = 'src/app/api/webhooks/paystack/route.ts';
  const source = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  const anchor = source.indexOf("templateId: 'CC-06'");
  assert.ok(anchor >= 0, `${rel} must contain a CC-06 dispatch`);
  const window = source.slice(anchor, anchor + 1200);
  for (const key of CC06_SNAKE_KEYS) {
    assert.ok(window.includes(`${key}:`), `${rel} CC-06 data must include ${key}`);
  }
  for (const key of CC06_CAMEL_KEYS) {
    assert.ok(!window.includes(`${key}:`), `${rel} CC-06 data must not include camelCase ${key}`);
  }
});

test('Admin preview dataset (dss/admin/emails/page.tsx) matches every renderer contract', async (t) => {
  const dataset = extractObjectLiteral(
    'src/app/dss/admin/emails/page.tsx',
    'syntheticDataset',
    { baseUrl: BASE_URL }
  );
  const required = requiredKeysByTemplate();

  await t.test('every dataset entry uses snake_case keys and covers the required renderer keys', () => {
    for (const templateId of ALL_TEMPLATES) {
      const entry = dataset[templateId];
      assert.ok(entry, `preview dataset must include ${templateId}`);
      for (const key of Object.keys(entry)) {
        assert.match(key, /^[a-z][a-z0-9_]*$/, `${templateId} preview key "${key}" must be snake_case`);
      }
      for (const key of required[templateId] || []) {
        assert.ok(key in entry, `${templateId} preview data must include required key ${key}`);
      }
    }
  });

  await t.test('every template renders cleanly from its preview fixture', () => {
    const jobs = ALL_TEMPLATES.map((templateId) => ({ templateId, payload: dataset[templateId] }));
    const rendered = renderJobs(jobs);
    rendered.forEach((r, i) => assertNoUndefined(r, `preview ${ALL_TEMPLATES[i]}`));
  });
});

test('Admin test-send payload (api/admin/emails/test/route.ts) matches every renderer contract', async (t) => {
  const testData = extractObjectLiteral(
    'src/app/api/admin/emails/test/route.ts',
    'testData',
    { baseUrl: BASE_URL, session: { user: { name: 'Test Admin' } } }
  );
  const required = requiredKeysByTemplate();

  await t.test('the shared payload uses snake_case keys and covers every required renderer key', () => {
    for (const key of Object.keys(testData)) {
      assert.match(key, /^[a-z][a-z0-9_]*$/, `test-send key "${key}" must be snake_case`);
    }
    for (const templateId of ALL_TEMPLATES) {
      for (const key of required[templateId] || []) {
        assert.ok(key in testData, `test-send payload must include ${key} (required by ${templateId})`);
      }
    }
  });

  await t.test('every template renders cleanly from the test-send payload', () => {
    const jobs = ALL_TEMPLATES.map((templateId) => ({ templateId, payload: testData }));
    const rendered = renderJobs(jobs);
    rendered.forEach((r, i) => assertNoUndefined(r, `test-send ${ALL_TEMPLATES[i]}`));
  });
});
