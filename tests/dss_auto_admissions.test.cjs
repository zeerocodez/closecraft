const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
require('tsx/cjs');
const {
  decideAdmission,
  isDisposableEmail,
  processApplicant,
  sweepWaitingApplicants,
  admissionExceptions,
  DEFAULT_ADMISSIONS_SETTINGS,
} = require('../src/lib/dss/auto-admissions.ts');
const { renderDSSEmail } = require('../src/lib/email/templates/dss.ts');

const settings = { ...DEFAULT_ADMISSIONS_SETTINGS };

test('decision matrix: ready auto-accepts, not-yet supported, flags excepted', () => {
  assert.equal(decideAdmission({ email: 'a@gmail.com', readinessResult: 'READY', settings }), 'AUTO_ACCEPT');
  assert.equal(decideAdmission({ email: 'a@gmail.com', readinessResult: 'READY_WITH_SUPPORT', settings }), 'AUTO_ACCEPT');
  assert.equal(
    decideAdmission({ email: 'a@gmail.com', readinessResult: 'READY_WITH_SUPPORT', settings: { ...settings, readinessThreshold: 'READY' } }),
    'EXCEPTION_BELOW_THRESHOLD',
  );
  assert.equal(decideAdmission({ email: 'a@gmail.com', readinessResult: 'NOT_YET', settings }), 'NOT_YET_SUPPORT');
  assert.equal(decideAdmission({ email: 'a@gmail.com', readinessResult: null, settings }), 'INVITE_READINESS');
  assert.equal(decideAdmission({ email: 'a@mailinator.com', readinessResult: 'READY', settings }), 'EXCEPTION_DISPOSABLE');
  assert.equal(decideAdmission({ email: 'a@gmail.com', readinessResult: 'READY', sponsoredInterest: true, settings }), 'EXCEPTION_SPONSORED');
  assert.equal(decideAdmission({ email: 'a@gmail.com', readinessResult: 'READY', settings: { ...settings, autoAccept: false } }), 'DISABLED');
  assert.equal(isDisposableEmail('x@YOPMAIL.com'), true);
  assert.equal(isDisposableEmail('x@gmail.com'), false);
});

function fakeDb() {
  const audits = [];
  return {
    audits,
    platformSettings: { findUnique: async () => null },
    auditLog: {
      create: async ({ data }) => { audits.push(data); return data; },
      findFirst: async ({ where }) => audits.find((a) => a.leadId === where.leadId && a.action === where.action) || null,
      findMany: async () => audits,
    },
    lead: { findMany: async () => [] },
    dssReadinessCheck: { findMany: async () => [] },
  };
}

function fakeDeps({ awardOk = true, already = false } = {}) {
  const emails = [];
  const calls = { accept: 0, award: 0 };
  return {
    emails,
    calls,
    deps: {
      award: async () => { calls.award += 1; return awardOk ? { ok: true, award: { id: 'aw1' } } : { ok: false, error: 'All 25 scholarship seats have been awarded.' }; },
      accept: async (db, input) => {
        calls.accept += 1;
        return {
          ok: true, alreadyAccepted: already, enrollmentId: 'en1', cohortId: 'co1',
          cohortName: 'January 2027 cohort', podId: 'pod1', accountCreated: true,
          claimToken: 'tok123', funding: input.mode, message: 'accepted',
        };
      },
      sendEmail: async (opts) => { emails.push(opts); return { ok: true }; },
    },
  };
}

const lead = { id: 'lead1', name: 'Mariam Bala', email: 'mariam@example.com' };

test('ready applicant: auto-accept + 50% award + full/pay/saved email', async () => {
  const db = fakeDb();
  const { deps, emails } = fakeDeps();
  const out = await processApplicant(db, {
    lead, organizationId: 'org1', programme: 'SPRINT', readinessResult: 'READY_WITH_SUPPORT', settings,
  }, deps);
  assert.equal(out.outcome, 'ACCEPTED_SCHOLARSHIP');
  assert.equal(emails.length, 1);
  assert.equal(emails[0].templateId, 'DSS-26');
  assert.match(emails[0].data.price_line, /Full tuition ₦150,000 · First-cohort scholarship \(locked rate\): you pay ₦50,000 · You save ₦100,000/);
  assert.match(emails[0].data.cta_url, /\/dss\/claim\?token=tok123/);
  assert.equal(db.audits[0].action, 'DSS_AUTO_ACCEPTED_SCHOLARSHIP');
});

test('seats exhausted: auto-accept at published tuition + waitlist email', async () => {
  const db = fakeDb();
  const { deps, emails } = fakeDeps({ awardOk: false });
  const out = await processApplicant(db, {
    lead, organizationId: 'org1', programme: 'SPRINT', readinessResult: 'READY', settings,
  }, deps);
  assert.equal(out.outcome, 'ACCEPTED_STANDARD');
  assert.equal(emails[0].templateId, 'DSS-27');
  const rendered = renderDSSEmail('DSS-27', emails[0].data);
  assert.match(rendered.text, /scholarship waitlist/i);
  assert.match(rendered.text, /₦150,000/);
  assert.equal(db.audits[0].action, 'DSS_AUTO_ACCEPTED');
});

test('duplicate: already accepted sends no second email', async () => {
  const db = fakeDb();
  const { deps, emails } = fakeDeps({ already: true });
  const out = await processApplicant(db, {
    lead, organizationId: 'org1', readinessResult: 'READY', settings,
  }, deps);
  assert.equal(out.outcome, 'ALREADY_ACCEPTED');
  assert.equal(emails.length, 0);
});

test('NOT_YET: supportive email once, exception audit, no rejection', async () => {
  const db = fakeDb();
  const { deps, emails, calls } = fakeDeps();
  const first = await processApplicant(db, { lead, organizationId: 'org1', readinessResult: 'NOT_YET', settings }, deps);
  const second = await processApplicant(db, { lead, organizationId: 'org1', readinessResult: 'NOT_YET', settings }, deps);
  assert.equal(first.outcome, 'NOT_YET_SUPPORT');
  assert.equal(second.outcome, 'NOT_YET_SUPPORT');
  assert.equal(emails.length, 1);
  assert.equal(emails[0].templateId, 'DSS-28');
  assert.equal(calls.accept, 0);
  const rendered = renderDSSEmail('DSS-28', emails[0].data);
  assert.match(rendered.text, /not a rejection/i);
});

test('no readiness (Mariam case): invite sent once, never silently accepted', async () => {
  const db = fakeDb();
  const { deps, emails, calls } = fakeDeps();
  await processApplicant(db, { lead, organizationId: 'org1', readinessResult: null, settings }, deps);
  await processApplicant(db, { lead, organizationId: 'org1', readinessResult: null, settings }, deps);
  assert.equal(emails.length, 1);
  assert.equal(emails[0].templateId, 'DSS-29');
  assert.equal(calls.accept, 0);
  assert.equal(calls.award, 0);
});

test('disposable email: flagged to exceptions, not accepted, not blocked', async () => {
  const db = fakeDb();
  const { deps, emails, calls } = fakeDeps();
  const out = await processApplicant(db, {
    lead: { ...lead, email: 'x@mailinator.com' }, organizationId: 'org1', readinessResult: 'READY', settings,
  }, deps);
  assert.equal(out.outcome, 'EXCEPTION_DISPOSABLE');
  assert.equal(calls.accept, 0);
  assert.equal(emails.length, 0);
  assert.equal(db.audits[0].action, 'DSS_AUTO_EXCEPTION');
});

test('sweep: waiting applicants processed, idempotent on re-run', async () => {
  const db = fakeDb();
  const leads = [
    { id: 'l-ready', name: 'Ready One', email: 'ready@example.com', phone: '1', source: 'DSS Application Form', message: 'Route: Sprint', status: 'NEW', createdAt: new Date(), qualificationData: { customData: '{}' } },
    { id: 'l-noread', name: 'No Readiness', email: 'noread@example.com', phone: '2', source: 'DSS 4-Week Sprint Application', message: 'Flagship 4-Week Sprint Application', status: 'NEW', createdAt: new Date(), qualificationData: { customData: '{}' } },
    { id: 'l-done', name: 'Done One', email: 'done@example.com', phone: '3', source: 'DSS Application Form', message: '', status: 'WON', createdAt: new Date(), qualificationData: null },
  ];
  db.lead.findMany = async () => leads;
  db.dssReadinessCheck.findMany = async () => [
    { id: 'r1', leadId: 'l-ready', email: 'ready@example.com', name: 'Ready One', result: 'READY', supportFlags: '[]', sponsoredInterest: false, createdAt: new Date() },
  ];
  const { deps, emails } = fakeDeps();
  const first = await sweepWaitingApplicants(db, 'org1', deps);
  assert.equal(first.processed, 2);
  assert.equal(first.outcomes.ACCEPTED_SCHOLARSHIP, 1);
  assert.equal(first.outcomes.INVITE_READINESS, 1);
  const emailCount = emails.length;
  // Re-run: invite not re-sent (audit guard); accepted lead still NEW
  // in the fake, so accept is re-attempted but dedupe keys/audit in
  // production (lead WON) stop it — here assert invite idempotency.
  await sweepWaitingApplicants(db, 'org1', deps);
  const invites = emails.filter((e) => e.templateId === 'DSS-29');
  assert.equal(invites.length, 1);
  assert.ok(emailCount >= 2);
});

test('exception queue derivation: not-yet, sponsored, disposable only', () => {
  const apps = [
    { leadId: '1', name: 'A', email: 'a@gmail.com', kind: 'application', status: 'NEW', appliedAt: '', readiness: { result: 'NOT_YET', sponsoredInterest: false } },
    { leadId: '2', name: 'B', email: 'b@gmail.com', kind: 'application', status: 'NEW', appliedAt: '', readiness: { result: 'READY', sponsoredInterest: true } },
    { leadId: '3', name: 'C', email: 'c@yopmail.com', kind: 'application', status: 'NEW', appliedAt: '', readiness: null },
    { leadId: '4', name: 'D', email: 'd@gmail.com', kind: 'application', status: 'NEW', appliedAt: '', readiness: { result: 'READY', sponsoredInterest: false } },
    { leadId: '5', name: 'E', email: 'e@gmail.com', kind: 'application', status: 'ACCEPTED', appliedAt: '', readiness: { result: 'NOT_YET', sponsoredInterest: false } },
  ];
  const ex = admissionExceptions(apps);
  assert.deepEqual(ex.map((e) => e.leadId), ['1', '2', '3']);
});

test('templates DSS-26..29 render with honest copy', () => {
  const data = {
    first_name: 'Adeola', programme_name: '4-Week Career Sprint', cohort_name: 'January 2027 cohort',
    price_line: 'Full tuition ₦100,000 · With 50% scholarship you pay ₦50,000 · You save ₦50,000',
    full_tuition: '₦100,000', claim_line: 'Set your password.', cta_url: 'https://x/dss/dashboard',
    apply_url: 'https://x/dss/apply',
  };
  for (const id of ['DSS-26', 'DSS-27', 'DSS-28', 'DSS-29']) {
    const r = renderDSSEmail(id, data);
    assert.ok(r.subject.length > 5, id);
    assert.match(r.text, /Adeola/);
  }
  assert.match(renderDSSEmail('DSS-26', data).text, /You save ₦50,000/);
});

test('wiring pins: apply paths, cron sweep, settings API, admin panel', () => {
  const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
  assert.match(read('src/app/dss/apply/actions.ts'), /processApplicant/);
  assert.match(read('src/app/api/dss/apply/route.ts'), /processApplicant/);
  assert.match(read('src/app/api/cron/dss-reminders/route.ts'), /sweepWaitingApplicants/);
  assert.match(read('src/app/api/dss/admin/admissions-settings/route.ts'), /requireDssAdmin/);
  assert.match(read('src/app/dss/admin/applications/page.tsx'), /AutoAdmissionsPanel/);
  assert.match(read('prisma/schema.prisma'), /dssAutoAccept\s+Boolean\s+@default\(true\)/);
});
