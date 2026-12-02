const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');

// The DSS renderers (src/lib/email/templates/dss.ts, *Data types in
// src/lib/email/types.ts) read snake_case keys. All five DSS production
// dispatches historically passed camelCase keys, so the application
// (DSS-01), receipt (DSS-03), enrolment (DSS-04), payment-failed
// (DSS-10) and refund (DSS-11) emails rendered blank/"undefined" for
// students. DSS-03 additionally never passed the required access_status
// at all (the value sat in the junk key enrolmentStatus). This suite
// renders the real templates with each call site's payload shape and
// pins all five call sites to the renderers' snake_case contract.
// Same pattern as tests/cc05_receipt_data_keys.test.cjs and
// tests/cc06_payment_failed_data_keys.test.cjs.

// Render DSS templates with the real dispatcher via tsx. `jobs` is an
// array of { templateId, payload }; returns the rendered emails in order.
function renderJobs(jobs) {
  const scriptPath = path.join(os.tmpdir(), `dss-render-${process.pid}.mts`);
  const dssModule = path.join(ROOT, 'src/lib/email/templates/dss.ts');
  fs.writeFileSync(
    scriptPath,
    [
      `import { renderDSSEmail } from ${JSON.stringify(dssModule)};`,
      `const jobs = JSON.parse(process.env.DSS_JOBS || '[]');`,
      `const out = jobs.map((job) => renderDSSEmail(job.templateId, job.payload));`,
      `process.stdout.write(JSON.stringify(out));`,
    ].join('\n')
  );
  try {
    const out = execFileSync(path.join(ROOT, 'node_modules', '.bin', 'tsx'), [scriptPath], {
      cwd: ROOT,
      env: { ...process.env, DSS_JOBS: JSON.stringify(jobs) },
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

const BASE = 'https://www.closecrafthq.com';

// Payloads shaped exactly like the production call sites pass after the
// fix, with representative values in the same formats the sites build.
const CALL_SITE_PAYLOADS = {
  // src/app/api/dss/apply/route.ts
  'DSS-01': {
    first_name: 'Adaeze',
    programme_name: 'DSS Four-Week Remote Sales Sprint',
    cohort_name: 'Cohort 001',
    review_required: true,
    application_url: `${BASE}/dss/apply`,
    application_reference: 'DSS-APP-ABCD1234',
  },
  // src/app/api/webhooks/paystack/route.ts (charge.success, DSS branch)
  'DSS-03': {
    first_name: 'Adaeze',
    programme_name: 'DSS Programme',
    cohort_name: 'Cohort 001',
    original_fee: '₦120,000',
    discount_amount: '₦20,000',
    amount_paid: '₦100,000',
    payment_reference: 'PSK_REF_123456',
    order_reference: 'DSS-ORD-789',
    access_status: 'ACTIVE',
    receipt_url: `${BASE}/dss/dashboard?order=DSS-ORD-789`,
  },
  'DSS-04': {
    first_name: 'Adaeze',
    programme_name: 'DSS Programme',
    cohort_name: 'Cohort 001',
    dashboard_url: `${BASE}/dss/dashboard`,
  },
  // src/app/api/webhooks/paystack/route.ts (charge.failed, DSS branch)
  'DSS-10': {
    first_name: 'Adaeze',
    programme_name: 'DSS Programme',
    order_url: `${BASE}/dss/dashboard?order=DSS-ORD-789`,
    order_reference: 'DSS-ORD-789',
  },
  // src/app/api/webhooks/paystack/route.ts (refund.processed)
  'DSS-11': {
    first_name: 'Adaeze',
    programme_name: 'DSS Programme',
    order_reference: 'DSS-ORD-789',
    refund_reference: 'REF-PSK_REF_123456',
    refund_amount: '₦100,000',
    refund_processed_datetime: '2 December 2026',
    refund_details_url: `${BASE}/dss/dashboard`,
  },
};

// The exact payloads the call sites passed before the fix (camelCase,
// including the junk keys) — the negative controls.
const LEGACY_CAMEL_PAYLOADS = {
  'DSS-01': {
    firstName: 'Adaeze',
    programmeName: 'DSS Four-Week Remote Sales Sprint',
    cohortName: 'Cohort 001',
    reviewRequired: true,
    applicationUrl: `${BASE}/dss/apply`,
    applicationReference: 'DSS-APP-ABCD1234',
  },
  'DSS-03': {
    firstName: 'Adaeze',
    programmeName: 'DSS Programme',
    cohortName: 'Cohort 001',
    originalFee: '₦120,000',
    earlyBirdApplied: true,
    discountAmount: '₦20,000',
    amountPaid: '₦100,000',
    paymentReference: 'PSK_REF_123456',
    orderReference: 'DSS-ORD-789',
    enrolmentStatus: 'ACTIVE',
    receiptUrl: `${BASE}/dss/dashboard?order=DSS-ORD-789`,
  },
  'DSS-04': {
    firstName: 'Adaeze',
    programmeName: 'DSS Programme',
    cohortName: 'Cohort 001',
    dashboardUrl: `${BASE}/dss/dashboard`,
    isStartConfirmed: false,
  },
  'DSS-10': {
    firstName: 'Adaeze',
    programmeName: 'DSS Programme',
    orderUrl: `${BASE}/dss/dashboard?order=DSS-ORD-789`,
    orderReference: 'DSS-ORD-789',
  },
  'DSS-11': {
    firstName: 'Adaeze',
    programmeName: 'DSS Programme',
    orderReference: 'DSS-ORD-789',
    refundReference: 'REF-PSK_REF_123456',
    refundAmount: '₦100,000',
    refundProcessedDatetime: '2 December 2026',
    refundDetailsUrl: `${BASE}/dss/dashboard`,
  },
};

const TEMPLATE_IDS = Object.keys(CALL_SITE_PAYLOADS);

test('DSS production emails render real values, never "undefined"', async (t) => {
  const rendered = renderJobs(
    TEMPLATE_IDS.map((templateId) => ({ templateId, payload: CALL_SITE_PAYLOADS[templateId] }))
  );
  const byId = Object.fromEntries(TEMPLATE_IDS.map((id, i) => [id, rendered[i]]));

  await t.test('DSS-01 application email shows programme, cohort and reference', () => {
    const r = byId['DSS-01'];
    assertNoUndefined(r, 'DSS-01');
    assert.ok(r.html.includes('DSS Four-Week Remote Sales Sprint'), 'HTML must show the programme name');
    assert.ok(r.html.includes('Cohort 001'), 'HTML must show the cohort');
    assert.ok(r.html.includes('DSS-APP-ABCD1234'), 'HTML must show the application reference');
    assert.ok(r.text.includes(`${BASE}/dss/apply`), 'Text must link to the application page');
    assert.ok(r.text.includes('DSS-APP-ABCD1234'), 'Text must show the application reference');
  });

  await t.test('DSS-03 receipt shows fee, amount paid and both references', () => {
    const r = byId['DSS-03'];
    assertNoUndefined(r, 'DSS-03');
    assert.ok(r.subject.includes('DSS-ORD-789'), 'Subject must show the order reference');
    assert.ok(r.html.includes('₦120,000'), 'HTML must show the original fee');
    assert.ok(r.html.includes('₦100,000'), 'HTML must show the amount paid');
    assert.ok(r.text.includes('₦100,000'), 'Text must show the amount paid');
    assert.ok(r.text.includes('PSK_REF_123456'), 'Text must show the payment reference');
    assert.ok(r.html.includes(`${BASE}/dss/dashboard?order=DSS-ORD-789`), 'HTML must link to the receipt');
  });

  await t.test('DSS-04 enrolment email shows programme and dashboard link', () => {
    const r = byId['DSS-04'];
    assertNoUndefined(r, 'DSS-04');
    assert.ok(r.html.includes('DSS Programme'), 'HTML must show the programme name');
    assert.ok(r.text.includes('Cohort 001'), 'Text must show the cohort');
    assert.ok(r.text.includes(`${BASE}/dss/dashboard`), 'Text must link to the dashboard');
  });

  await t.test('DSS-10 payment-failed email shows programme, order link and reference', () => {
    const r = byId['DSS-10'];
    assertNoUndefined(r, 'DSS-10');
    assert.ok(r.html.includes('DSS Programme'), 'HTML must show the programme name');
    assert.ok(r.text.includes(`${BASE}/dss/dashboard?order=DSS-ORD-789`), 'Text must link to the order');
    assert.ok(r.text.includes('DSS-ORD-789'), 'Text must show the order reference');
  });

  await t.test('DSS-11 refund email shows refund amount, references and date', () => {
    const r = byId['DSS-11'];
    assertNoUndefined(r, 'DSS-11');
    assert.ok(r.preheader.includes('DSS-ORD-789'), 'Preheader must show the order reference');
    assert.ok(r.html.includes('₦100,000'), 'HTML must show the refund amount');
    assert.ok(r.text.includes('REF-PSK_REF_123456'), 'Text must show the refund reference');
    assert.ok(r.text.includes('2 December 2026'), 'Text must show the processed date');
    assert.ok(r.html.includes(`${BASE}/dss/dashboard`), 'HTML must link to the refund details');
  });
});

test('Negative controls: the old camelCase payloads reproduce the bug', () => {
  const rendered = renderJobs(
    TEMPLATE_IDS.map((templateId) => ({ templateId, payload: LEGACY_CAMEL_PAYLOADS[templateId] }))
  );
  rendered.forEach((r, i) => {
    // Every DSS renderer interpolates the missing snake_case values
    // directly into its plain-text body, so camelCase keys produce a
    // text body full of "undefined" (HTML fields render blank instead).
    assert.ok(
      r.text.includes('undefined'),
      `${TEMPLATE_IDS[i]} camelCase payload must still produce the broken email (guards the assertions above)`
    );
  });
});

test('DSS production call sites pass the renderer snake_case keys', async (t) => {
  const applySource = fs.readFileSync(path.join(ROOT, 'src/app/api/dss/apply/route.ts'), 'utf8');
  const webhookSource = fs.readFileSync(path.join(ROOT, 'src/app/api/webhooks/paystack/route.ts'), 'utf8');

  const SITES = [
    {
      templateId: 'DSS-01',
      source: applySource,
      file: 'src/app/api/dss/apply/route.ts',
      snake: ['first_name', 'programme_name', 'cohort_name', 'review_required', 'application_url', 'application_reference'],
      camel: ['firstName', 'programmeName', 'cohortName', 'reviewRequired', 'applicationUrl', 'applicationReference'],
    },
    {
      templateId: 'DSS-03',
      source: webhookSource,
      file: 'src/app/api/webhooks/paystack/route.ts',
      snake: ['first_name', 'programme_name', 'cohort_name', 'original_fee', 'discount_amount', 'amount_paid', 'payment_reference', 'order_reference', 'access_status', 'receipt_url'],
      camel: ['firstName', 'programmeName', 'cohortName', 'originalFee', 'earlyBirdApplied', 'discountAmount', 'amountPaid', 'paymentReference', 'orderReference', 'enrolmentStatus', 'receiptUrl'],
    },
    {
      templateId: 'DSS-04',
      source: webhookSource,
      file: 'src/app/api/webhooks/paystack/route.ts',
      snake: ['first_name', 'programme_name', 'cohort_name', 'dashboard_url'],
      camel: ['firstName', 'programmeName', 'cohortName', 'dashboardUrl', 'isStartConfirmed'],
    },
    {
      templateId: 'DSS-10',
      source: webhookSource,
      file: 'src/app/api/webhooks/paystack/route.ts',
      snake: ['first_name', 'programme_name', 'order_url', 'order_reference'],
      camel: ['firstName', 'programmeName', 'orderUrl', 'orderReference'],
    },
    {
      templateId: 'DSS-11',
      source: webhookSource,
      file: 'src/app/api/webhooks/paystack/route.ts',
      snake: ['first_name', 'programme_name', 'order_reference', 'refund_reference', 'refund_amount', 'refund_processed_datetime', 'refund_details_url'],
      camel: ['firstName', 'programmeName', 'orderReference', 'refundReference', 'refundAmount', 'refundProcessedDatetime', 'refundDetailsUrl'],
    },
  ];

  for (const site of SITES) {
    await t.test(`${site.templateId} dispatch in ${site.file}`, () => {
      const anchor = site.source.indexOf(`templateId: '${site.templateId}'`);
      assert.ok(anchor >= 0, `${site.file} must contain a ${site.templateId} dispatch`);
      const window = site.source.slice(anchor, anchor + 1200);
      for (const key of site.snake) {
        assert.ok(window.includes(`${key}:`), `${site.templateId} data must include ${key}`);
      }
      for (const key of site.camel) {
        assert.ok(!window.includes(`${key}:`), `${site.templateId} data must not include camelCase/junk ${key}`);
      }
    });
  }
});
