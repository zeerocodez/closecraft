/** Service-provider application portal v1 (29 Dec 2026). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('tsx/cjs');
const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const lib = require('../src/lib/providers/application.ts');

const valid = {
  fullName: 'Adaeze Okafor',
  email: 'Adaeze@Example.com',
  whatsapp: '+2348012345678',
  country: 'Nigeria',
  city: 'Lagos',
  timezone: 'Africa/Lagos (WAT)',
  category: 'whatsapp-setter',
  secondaryCategories: ['closer', 'bogus', 'whatsapp-setter'],
  yearsExperience: 3,
  portfolioUrl: 'https://example.com/portfolio',
  proofSummary: 'Qualified WhatsApp enquiries for two clinics for 18 months, median first response under one minute, booked-call rate tracked weekly with denominators.',
  bestResult: 'Raised booked calls from 9 to 21 per month at the same ad spend over 60 days.',
  references: 'Dr Bello, clinic owner, bello@example.com',
  tools: 'WhatsApp Business, CloseCraft, Google Sheets',
  rateExpectation: '₦150,000/month part-time',
  availabilityHoursPerWeek: 25,
  startAvailability: 'Immediately',
  conflicts: 'None',
  dataHandling: 'No client lists on personal devices; least-privilege access; screenshots redacted; passwords in a manager with 2FA.',
  agreements: {
    confidentiality: true, noPoaching: true, dataHandling: true,
    paidTrial: true, probationQa: true, honestProof: true,
  },
  consent: true,
};

test('valid application passes and normalizes', () => {
  const r = lib.validateProviderApplication(valid);
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(r.value.email, 'adaeze@example.com');
  assert.equal(r.value.secondaryCategories, 'closer');
});

test('missing proof, agreements or consent are rejected', () => {
  assert.equal(lib.validateProviderApplication({ ...valid, proofSummary: 'short' }).ok, false);
  assert.equal(lib.validateProviderApplication({ ...valid, portfolioUrl: 'not-a-url' }).ok, false);
  assert.equal(lib.validateProviderApplication({ ...valid, category: 'ceo' }).ok, false);
  assert.equal(lib.validateProviderApplication({ ...valid, consent: false }).ok, false);
  const noAgree = { ...valid, agreements: { ...valid.agreements, noPoaching: false } };
  assert.equal(lib.validateProviderApplication(noAgree).ok, false);
});

test('all ten foundation categories exist', () => {
  assert.equal(lib.PROVIDER_CATEGORIES.length, 10);
  for (const id of ['meta-ads-buyer','creative-design-video','landing-funnel-builder','copywriter','whatsapp-setter','closer','crm-automation','dss-mentor-coach','client-success','qa']) {
    assert.ok(lib.PROVIDER_CATEGORIES.some((c) => c.id === id), id);
  }
});

test('bench gate needs >=32/40 and no zero', () => {
  const full = Object.fromEntries(lib.SCORECARD_DIMENSIONS.map((d) => [d, 4]));
  assert.equal(lib.scorecardTotal(full), 32);
  assert.equal(lib.canApproveToBench(full), true);
  assert.equal(lib.canApproveToBench({ ...full, references: 0, proofQuality: 5, calibration: 5, communication: 5, reliabilitySla: 5 }), false);
  assert.equal(lib.canApproveToBench({ proofQuality: 5 }), false);
  assert.equal(lib.canApproveToBench(null), false);
});

test('wiring: schema, migration, guarded routes, honest copy', () => {
  assert.match(read('prisma/schema.prisma'), /model ServiceProviderApplication/);
  const mig = read('prisma/migrations/20261229_service_provider_applications/migration.sql');
  assert.match(mig, /ENABLE ROW LEVEL SECURITY/);
  const apply = read('src/app/api/providers/apply/route.ts');
  assert.match(apply, /rateLimit/);
  assert.match(apply, /hpField/);
  assert.match(apply, /does not guarantee work/);
  const admin = read('src/app/api/admin/providers/route.ts');
  assert.match(admin, /requireSuperAdmin/);
  assert.match(admin, /canApproveToBench/);
  const page = read('src/app/(marketing)/providers/apply/page.tsx');
  assert.match(page, /does not guarantee work/);
  const form = read('src/app/(marketing)/providers/apply/ProviderApplyForm.tsx');
  assert.match(form, /min-h-\[48px\]/);
  assert.match(form, /noPoaching|never solicit/);
});
