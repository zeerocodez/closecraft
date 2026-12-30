/**
 * Tenant-tailored responses (30 Dec 2026): different businesses get
 * different drafts — their own offer, catalogue prices, criteria
 * questions, tone, knowledge and guardrails. No generic script.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('tsx/cjs');
const profile = require('../src/lib/ai/tenantProfile.ts');
const draft = require('../src/lib/ai/draftReply.ts');
const scoring = require('../src/lib/capture/scoring.ts');
const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

function policyFor(overrides) {
  return scoring.serializeQualificationConfig({
    ...scoring.DEFAULT_CONFIG,
    ...overrides,
  });
}

const clinic = profile.buildTenantResponseProfile({
  businessName: 'BrightSmile Dental',
  qualificationPolicy: policyFor({
    offer: 'Dental implants for adults in Lagos',
    tone: 'Calm and reassuring, like a doctor explaining clearly.',
    knowledgeBase: ['Clinic is in Lekki Phase 1', 'Consultation credited to treatment'],
    guardrails: ['Never give medical advice — book a consultation instead', 'Never offer discounts'],
    fitCriteria: [
      { key: 'need', label: 'Has a stated need', keywords: ['implant', 'tooth', 'pain'], weight: 50, required: true },
      { key: 'timeline', label: 'Timeline', keywords: ['this week', 'urgent'], weight: 50, required: true },
    ],
    questions: ['Which tooth is troubling you?', 'When would you like to come in?'],
  }),
  catalogue: [
    { name: 'Dental Implant', price: 450000, currency: 'NGN', description: 'Single tooth, crown included' },
    { name: 'Teeth Whitening', price: 80000, currency: 'NGN' },
  ],
});

const school = profile.buildTenantResponseProfile({
  businessName: 'EduVistar Tutors',
  qualificationPolicy: policyFor({
    offer: 'Verified home tutors for primary and secondary students',
    tone: 'Warm and encouraging to parents.',
    guardrails: ['Never guarantee exam results'],
    questions: ['What class is your child in?', 'Which subjects need support?'],
  }),
  catalogue: [{ name: 'Monthly Tutor Plan', price: 60000, currency: 'NGN' }],
});

test('profile carries offer, catalogue, criteria, tone, knowledge, guardrails', () => {
  assert.equal(clinic.tailored, true);
  assert.match(clinic.offer, /dental implants/i);
  assert.equal(clinic.catalogue.length, 2);
  assert.match(clinic.tone, /doctor/);
  assert.ok(clinic.guardrails.some((g) => /medical advice/.test(g)));
  assert.equal(profile.formatCataloguePrice(clinic.catalogue[0]), '₦450,000');
});

test('deterministic draft is tailored: matched catalogue item + own price + missing question', () => {
  const text = draft.deterministicDraft({
    businessName: clinic.businessName, leadName: 'Adaeze Obi', purpose: 'REPLY',
    messages: [{ senderType: 'PROSPECT', content: 'Hello, how much is a dental implant?' }],
    tenantProfile: clinic,
  });
  assert.match(text, /BrightSmile Dental/);
  assert.match(text, /Dental Implant \(₦450,000\)/);
  assert.match(text, /When would you like to come in\?/, 'asks the unanswered required-criterion question');
  assert.doesNotMatch(text, /quick call today so we can move this forward/, 'not the generic script');
});

test('different tenants, different drafts — no generic', () => {
  const clinicText = draft.deterministicDraft({
    businessName: clinic.businessName, leadName: 'Ada', purpose: 'REPLY',
    messages: [{ senderType: 'PROSPECT', content: 'I need help' }], tenantProfile: clinic,
  });
  const schoolText = draft.deterministicDraft({
    businessName: school.businessName, leadName: 'Ada', purpose: 'REPLY',
    messages: [{ senderType: 'PROSPECT', content: 'I need help' }], tenantProfile: school,
  });
  assert.notEqual(clinicText, schoolText);
  assert.match(schoolText, /verified home tutors/i);
  assert.match(clinicText, /dental implants/i);
});

test('AI prompt carries tone, guardrails, catalogue-only prices, knowledge, disqualifiers', () => {
  const { system, user } = draft.buildPrompts({
    businessName: clinic.businessName, leadName: 'Ada', purpose: 'REPLY',
    messages: [{ senderType: 'PROSPECT', content: 'implant price?' }],
    tenantProfile: clinic,
  });
  assert.match(system, /Tone for this business: Calm and reassuring/);
  assert.match(system, /Guardrail: Never give medical advice/);
  assert.match(system, /only prices you may state are these catalogue prices/);
  assert.match(user, /Dental Implant — ₦450,000/);
  assert.match(user, /Clinic is in Lekki Phase 1/);
  assert.match(user, /Qualification still missing/);
});

test('tenant who set nothing: honest untailored profile, defaults still guardrailed', () => {
  const empty = profile.buildTenantResponseProfile({ businessName: 'New Biz', qualificationPolicy: null, catalogue: [] });
  assert.equal(empty.tailored, false);
  assert.ok(empty.guardrails.length > 0, 'default guardrails always apply');
  assert.ok(empty.tone.length > 0);
});

test('wiring: every draft path loads the tenant profile; editor exposes tone/guardrails', () => {
  assert.match(read('src/app/api/ai/draft-reply/route.ts'), /loadTenantResponseProfile/);
  assert.match(read('src/app/api/webhooks/whatsapp/route.ts'), /loadTenantResponseProfile/);
  assert.match(read('src/lib/agents/lead-recovery/service.ts'), /loadTenantResponseProfile/);
  const editor = read('src/components/capture/QualificationConfigEditor.tsx');
  assert.match(editor, /qc-tone/);
  assert.match(editor, /qc-guardrails/);
});
