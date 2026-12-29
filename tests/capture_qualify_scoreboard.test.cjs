/**
 * Slice A — Capture + Qualify + Scoreboard (29 Dec 2026).
 *
 * Behavioural tests drive the real libs (src/lib/capture/*) with an
 * in-memory db fake. No live database, no Meta call, no schema change:
 * attribution + verdict persist in QualificationData.customData, tenant
 * config in Organization.qualificationPolicy.
 *
 * Pins:
 *  - source normalisation: Lead Ads / CTWA / landing / form / IG / FB /
 *    website / referral, campaign/ad/form/UTM/referral extraction;
 *  - legacy free-text qualificationPolicy still works (KB fact + defaults);
 *  - deterministic scoring: qualified / needs-info / disqualified, with
 *    reasons; opt-out always disqualifies;
 *  - first-touch attribution wins; customData merge preserves other keys;
 *  - scoreboard denominators, CPL + cost per stage, currencies never
 *    mixed, cost null (not fabricated) without spend;
 *  - one dominant human next action; AI-drafts/human-sends copy;
 *  - wiring: every capture route records attribution failure-isolated,
 *    APIs take organization from session/guard, DSS + homepage untouched.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('tsx/cjs');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const attribution = require('../src/lib/capture/attribution.ts');
const scoring = require('../src/lib/capture/scoring.ts');
const scoreboard = require('../src/lib/capture/scoreboard.ts');
const service = require('../src/lib/capture/service.ts');

// ---------------------------------------------------------------------------
// Attribution normalisation
// ---------------------------------------------------------------------------

test('Meta Lead Ads capture keeps campaign/ad/form/page', () => {
  const a = attribution.normalizeAttribution({
    source: 'FACEBOOK_LEAD_AD', campaignId: 'c1', campaignName: 'Implants Lagos',
    adSetId: 'as1', adId: 'ad1', formId: 'f1', formName: 'Instant Form', pageId: 'p1',
  });
  assert.equal(a.channel, 'META_LEAD_AD');
  assert.equal(a.sourceLabel, 'META_LEAD_AD');
  assert.equal(a.campaignName, 'Implants Lagos');
  assert.equal(a.adId, 'ad1');
  assert.equal(a.formId, 'f1');
});

test('WhatsApp CTWA referral becomes CTWA with ad id + click id', () => {
  const a = attribution.normalizeAttribution({
    source: 'WHATSAPP',
    whatsappReferral: {
      source_url: 'https://fb.me/xyz', source_id: '120210000',
      source_type: 'ad', headline: 'Book a consultation', ctwa_clid: 'clid_123',
    },
  });
  assert.equal(a.channel, 'CTWA');
  assert.equal(a.adId, '120210000');
  assert.equal(a.ctwaClid, 'clid_123');
  assert.equal(a.adName, 'Book a consultation');
});

test('plain WhatsApp without referral stays WHATSAPP', () => {
  assert.equal(attribution.normalizeAttribution({ source: 'WHATSAPP' }).channel, 'WHATSAPP');
});

test('landing URL UTM + referral are parsed; explicit fields win', () => {
  const a = attribution.normalizeAttribution({
    landingUrl: 'https://clinic.example/book?utm_source=instagram&utm_medium=cpc&utm_campaign=implants&ref=partner7',
  });
  assert.equal(a.channel, 'INSTAGRAM');
  assert.equal(a.utmMedium, 'cpc');
  assert.equal(a.campaignName, 'implants');
  assert.equal(a.referralCode, 'partner7');

  const b = attribution.normalizeAttribution({
    source: 'LANDING_PAGE', utmCampaign: 'explicit',
    landingUrl: 'https://x.example/?utm_campaign=from-url',
  });
  assert.equal(b.channel, 'LANDING_PAGE');
  assert.equal(b.utmCampaign, 'explicit');
});

test('historical source spellings map to canonical channels', () => {
  const cases = {
    'Website Widget': 'WEB_FORM',
    PUBLIC_WEBSITE: 'WEBSITE',
    'Marketing Website': 'WEBSITE',
    'Instagram DM': 'INSTAGRAM',
    Messenger: 'FACEBOOK',
    'DSS Referral (abc)': 'REFERRAL',
    'Manual Import': 'MANUAL',
    '': 'UNKNOWN',
    nonsense: 'UNKNOWN',
  };
  for (const [raw, expected] of Object.entries(cases)) {
    assert.equal(attribution.channelFromSource(raw), expected, raw);
  }
});

test('form id alone implies Meta Lead Ads; referral code alone implies referral', () => {
  assert.equal(attribution.normalizeAttribution({ formId: 'f9' }).channel, 'META_LEAD_AD');
  assert.equal(attribution.normalizeAttribution({ referralCode: 'r1' }).channel, 'REFERRAL');
});

test('customData merge preserves unrelated keys (DSS referral survives)', () => {
  const merged = attribution.mergeCustomData(
    JSON.stringify({ referral: 'dss-code', answersText: 'keep me' }),
    { capture: { channel: 'CTWA' } },
  );
  const parsed = JSON.parse(merged);
  assert.equal(parsed.referral, 'dss-code');
  assert.equal(parsed.answersText, 'keep me');
  assert.equal(parsed.capture.channel, 'CTWA');
  assert.deepEqual(attribution.parseCustomData('not json'), {});
});

test('legacy lead without capture record reconstructs from meta columns', () => {
  const a = attribution.readAttribution({
    source: 'FACEBOOK_LEAD_AD', metaCampaignName: 'Old Campaign', metaFormId: 'f-old',
    createdAt: '2026-12-01T00:00:00.000Z', qualificationData: null,
  });
  assert.equal(a.channel, 'META_LEAD_AD');
  assert.equal(a.campaignName, 'Old Campaign');
  assert.equal(a.capturedAt, '2026-12-01T00:00:00.000Z');
});

// ---------------------------------------------------------------------------
// Tenant config + deterministic scoring
// ---------------------------------------------------------------------------

test('legacy free-text policy becomes KB fact with default criteria', () => {
  const config = scoring.parseQualificationConfig('Only Lagos clinics. Minimum budget ₦500k.');
  assert.deepEqual(config.knowledgeBase, ['Only Lagos clinics. Minimum budget ₦500k.']);
  assert.ok(config.fitCriteria.length > 0);
  assert.equal(scoring.parseQualificationConfig(null).offer, '');
  assert.equal(scoring.parseQualificationConfig('{broken json').knowledgeBase.length, 1);
});

test('structured config round-trips through the policy column', () => {
  const config = {
    ...scoring.DEFAULT_CONFIG,
    offer: 'Implants in Lagos',
    knowledgeBase: ['Lekki Phase 1'],
    fitCriteria: [{ key: 'need', label: 'Needs implant', keywords: ['implant'], weight: 100, required: true }],
    disqualifiers: [{ key: 'outside', label: 'Outside Lagos', keywords: ['abuja'], reason: 'Outside service area.' }],
  };
  const parsed = scoring.parseQualificationConfig(scoring.serializeQualificationConfig(config));
  assert.equal(parsed.offer, 'Implants in Lagos');
  assert.equal(parsed.fitCriteria[0].label, 'Needs implant');
  assert.equal(parsed.disqualifiers[0].reason, 'Outside service area.');
});

test('scoring is deterministic and explainable', () => {
  const config = scoring.parseQualificationConfig(null);
  const evidence = {
    message: 'I need help, I own my business, budget is ₦800,000, urgent this week',
  };
  const first = scoring.scoreLead(config, evidence, new Date('2026-12-29T00:00:00Z'));
  const second = scoring.scoreLead(config, evidence, new Date('2026-12-29T00:00:00Z'));
  assert.deepEqual(first, second);
  assert.equal(first.verdict, 'QUALIFIED');
  assert.ok(first.score >= config.qualifiedThreshold);
  assert.ok(first.reasons.length > 0);
  assert.match(first.nextAction, /Human:/);
  assert.match(first.nextAction, /AI may draft; you review and send/);
});

test('missing required evidence is NEEDS_INFO with a question, not a rejection', () => {
  const result = scoring.scoreLead(scoring.parseQualificationConfig(null), { message: 'Hello' });
  assert.equal(result.verdict, 'NEEDS_INFO');
  assert.match(result.nextAction, /Human: ask/);
});

test('disqualifiers and opt-out always win over fit', () => {
  const config = scoring.parseQualificationConfig(null);
  const jobSeeker = scoring.scoreLead(config, {
    message: 'I need a job urgently, I own my business, budget ₦1m',
  });
  assert.equal(jobSeeker.verdict, 'DISQUALIFIED');
  const optedOut = scoring.scoreLead(config, {
    message: 'I need help, budget ₦1m, urgent, my company', optedOut: true,
  });
  assert.equal(optedOut.verdict, 'DISQUALIFIED');
});

test('config validation refuses criteria with no keywords', () => {
  const bad = scoring.validateQualificationConfig({
    fitCriteria: [{ label: 'Vibes', keywords: [], weight: 10 }],
  });
  assert.equal(bad.ok, false);
});

// ---------------------------------------------------------------------------
// Scoreboard aggregation
// ---------------------------------------------------------------------------

function lead(overrides = {}) {
  return {
    leadId: Math.random().toString(36).slice(2),
    channel: 'META_LEAD_AD', campaignName: 'Implants Lagos',
    hasConversation: false, verdict: null, leadStatus: 'NEW',
    hasBooking: false, hasShowed: false, hasClosed: false, disqualified: false,
    ...overrides,
  };
}

test('scoreboard: denominators, CPL and cost per stage', () => {
  const leads = [
    lead({ hasConversation: true, verdict: 'QUALIFIED', hasBooking: true, hasShowed: true, hasClosed: true }),
    lead({ hasConversation: true, verdict: 'QUALIFIED', hasBooking: true }),
    lead({ hasConversation: true, verdict: 'NEEDS_INFO' }),
    lead({}),
  ];
  const board = scoreboard.aggregateScoreboard(leads, [{ currency: 'NGN', amount: 40000 }]);
  assert.deepEqual(board.stages.map((s) => s.count), [4, 3, 2, 2, 1, 1]);
  assert.equal(board.cpl, 10000);
  assert.equal(board.stages[5].costPerStage, 40000);
  assert.equal(board.stages[1].denominator, 4);
  assert.equal(board.stages[1].conversionFromPrevious, 0.75);
  assert.equal(board.stages[5].conversionFromCaptured, 0.25);
  assert.equal(board.byChannel[0].captured, 4);
  assert.equal(board.byCampaign[0].campaignName, 'Implants Lagos');
});

test('scoreboard: no spend means cost unknown, never fabricated; currencies never mixed', () => {
  const noSpend = scoreboard.aggregateScoreboard([lead({})], []);
  assert.equal(noSpend.cpl, null);
  assert.equal(noSpend.spend, null);

  const mixed = scoreboard.aggregateScoreboard(
    [lead({}), lead({})],
    [{ currency: 'NGN', amount: 20000 }, { currency: 'USD', amount: 500 }],
  );
  assert.equal(mixed.spend.currency, 'NGN');
  assert.equal(mixed.cpl, 10000);
  assert.deepEqual(mixed.otherSpendCurrencies, ['USD']);
});

test('scoreboard: disqualified leads never count as qualified', () => {
  const board = scoreboard.aggregateScoreboard(
    [lead({ verdict: 'QUALIFIED', disqualified: true, hasConversation: true })],
    [],
  );
  assert.equal(board.stages[2].count, 0);
  assert.equal(board.disqualified, 1);
});

test('dominant next action follows the leak and stays human-owned', () => {
  assert.match(scoreboard.dominantNextAction([0, 0, 0, 0, 0, 0], 0).label, /Connect a lead source/);
  assert.match(scoreboard.dominantNextAction([10, 2, 0, 0, 0, 0], 0).label, /Reply to 8 leads/);
  assert.match(scoreboard.dominantNextAction([10, 9, 3, 0, 0, 0], 5).label, /Qualify 5 leads/);
  assert.match(scoreboard.dominantNextAction([10, 9, 8, 2, 0, 0], 0).label, /booked call/);
  assert.match(scoreboard.dominantNextAction([10, 9, 8, 7, 3, 0], 0).label, /Confirm upcoming/);
});

// ---------------------------------------------------------------------------
// Service with in-memory db fake
// ---------------------------------------------------------------------------

function makeDb() {
  const state = {
    lead: {
      id: 'lead_1', organizationId: 'org_1', source: 'WHATSAPP', status: 'NEW',
      message: 'I need implants, budget ₦900,000, urgent, I run my company',
      estimatedValue: null, optedOutOfMarketing: false, disqualificationReason: null,
      createdAt: new Date('2026-12-29T09:00:00Z'),
      metaCampaignId: null, metaCampaignName: null, metaAdSetId: null, metaAdSetName: null,
      metaAdId: null, metaAdName: null, metaFormId: null, metaFormName: null,
      metaPageId: null, metaPageName: null,
      qualificationData: { customData: JSON.stringify({ referral: 'keep-me' }), budget: null, need: null, timeline: null, authority: null },
      organization: { qualificationPolicy: null },
    },
    leads: [],
    spendError: false,
  };
  const db = {
    state,
    lead: {
      findUnique: async () => state.lead,
      findMany: async () => state.leads,
      update: async ({ data }) => { Object.assign(state.lead, data); return state.lead; },
    },
    qualificationData: {
      findUnique: async () => state.lead.qualificationData,
      upsert: async ({ create, update }) => {
        state.lead.qualificationData.customData = (update || create).customData;
        return state.lead.qualificationData;
      },
    },
    organization: {
      findUnique: async () => ({ qualificationPolicy: state.lead.organization.qualificationPolicy }),
    },
    metaInsightsDaily: {
      groupBy: async () => {
        if (state.spendError) throw new Error('table missing');
        return [{ currency: 'NGN', _sum: { spendMinor: 2500000 } }];
      },
    },
  };
  return db;
}

test('recordCapture persists attribution + verdict, preserves other keys, sets canonical source', async () => {
  const db = makeDb();
  const result = await service.recordCapture(db, 'lead_1', {
    source: 'WHATSAPP',
    whatsappReferral: { source_id: 'ad_9', source_type: 'ad', ctwa_clid: 'clid_9', headline: 'Implants' },
  });
  assert.equal(result.attribution.channel, 'CTWA');
  assert.equal(result.qualification.verdict, 'QUALIFIED');
  assert.equal(db.state.lead.source, 'CTWA');
  assert.equal(db.state.lead.metaAdId, 'ad_9');
  const stored = JSON.parse(db.state.lead.qualificationData.customData);
  assert.equal(stored.referral, 'keep-me');
  assert.equal(stored.capture.channel, 'CTWA');
  assert.equal(stored.qualification.verdict, 'QUALIFIED');
});

test('first-touch attribution wins on later messages', async () => {
  const db = makeDb();
  await service.recordCapture(db, 'lead_1', { source: 'META_LEAD_AD', campaignName: 'First Ad' });
  const second = await service.recordCapture(db, 'lead_1', { source: 'WHATSAPP' });
  assert.equal(second.attribution.channel, 'META_LEAD_AD');
  assert.equal(second.attribution.campaignName, 'First Ad');
  assert.equal(db.state.lead.source, 'META_LEAD_AD');
});

test('recordCaptureSafe never throws into ingestion', async () => {
  const broken = { lead: { findUnique: async () => { throw new Error('db down'); } } };
  assert.equal(await service.recordCaptureSafe(broken, 'x', { source: 'WHATSAPP' }), null);
});

test('getScoreboard builds evidence from conversations/appointments/deals and spend', async () => {
  const db = makeDb();
  db.state.leads = [
    {
      id: 'l1', source: 'CTWA', status: 'WON', createdAt: new Date(),
      disqualificationReason: null, optedOutOfMarketing: false,
      metaCampaignName: 'Implants Lagos',
      qualificationData: { customData: JSON.stringify({ qualification: { verdict: 'QUALIFIED' } }) },
      conversations: [{ messages: [{ id: 'm1' }] }],
      appointments: [{ status: 'COMPLETED' }],
      deals: [{ stage: 'WON' }],
    },
    {
      id: 'l2', source: 'FACEBOOK_LEAD_AD', status: 'NEW', createdAt: new Date(),
      disqualificationReason: null, optedOutOfMarketing: false,
      metaCampaignName: 'Implants Lagos',
      qualificationData: null, conversations: [], appointments: [], deals: [],
    },
  ];
  const { scoreboard: board, spendUnavailable } = await service.getScoreboard(db, 'org_1', 30);
  assert.equal(spendUnavailable, false);
  assert.deepEqual(board.stages.map((s) => s.count), [2, 1, 1, 1, 1, 1]);
  assert.equal(board.cpl, 12500); // ₦25,000 spend / 2 leads

  db.state.spendError = true;
  const degraded = await service.getScoreboard(db, 'org_1', 30);
  assert.equal(degraded.spendUnavailable, true);
  assert.equal(degraded.scoreboard.cpl, null);
  assert.equal(degraded.scoreboard.stages[0].count, 2);
});

// ---------------------------------------------------------------------------
// Static wiring
// ---------------------------------------------------------------------------

test('every capture route records attribution failure-isolated', () => {
  for (const route of [
    'src/app/api/webhooks/facebook/route.ts',
    'src/app/api/webhooks/whatsapp/route.ts',
    'src/app/api/leads/capture/route.ts',
    'src/app/api/leads/embed/route.ts',
    'src/app/api/webhooks/leads/route.ts',
  ]) {
    const src = read(route);
    assert.match(src, /recordCaptureSafe/, route);
    assert.match(src, /from '@\/lib\/capture\/service'/, route);
  }
  // CTWA referral object is actually read off the WhatsApp message.
  assert.match(read('src/app/api/webhooks/whatsapp/route.ts'), /message\.referral/);
});

test('APIs take organization from session/guard, never the request body', () => {
  const scoreboardApi = read('src/app/api/scoreboard/route.ts');
  assert.match(scoreboardApi, /session.*organizationId/s);
  assert.doesNotMatch(scoreboardApi, /searchParams\.get\('organizationId'\)/);
  const configApi = read('src/app/api/qualification-config/route.ts');
  assert.match(configApi, /requireIntegrationManager/);
  assert.match(configApi, /guard\.organizationId/);
});

test('dashboard surface: one dominant action, denominators, human-sends copy', () => {
  const page = read('src/app/(saas)/dashboard/analytics/page.tsx');
  assert.match(page, /Your next move/);
  assert.match(page, /Do it now/);
  assert.match(page, /denominator/);
  assert.match(page, /AI may draft the message\. A human reviews and sends it/);
  assert.doesNotMatch(page, /rendering pending/);
  const editor = read('src/components/capture/QualificationConfigEditor.tsx');
  assert.match(editor, /min-h-\[48px\]/);
  assert.match(editor, /a human reviews and sends it/);
});

test('no autonomy claim anywhere in the slice', () => {
  for (const file of [
    'src/lib/capture/attribution.ts', 'src/lib/capture/scoring.ts',
    'src/lib/capture/scoreboard.ts', 'src/lib/capture/service.ts',
    'src/app/(saas)/dashboard/analytics/page.tsx',
  ]) {
    assert.doesNotMatch(read(file), /autonomous|fully automated|AI (sends|closes|books)/i, file);
  }
});

test('settings free-text save cannot clobber structured config', () => {
  const structured = scoring.serializeQualificationConfig({
    ...scoring.DEFAULT_CONFIG,
    offer: 'Implants',
    knowledgeBase: ['Lekki'],
    fitCriteria: [{ key: 'need', label: 'Needs implant', keywords: ['implant'], weight: 100, required: true }],
  });
  assert.equal(scoring.isStructuredPolicy(structured), true);
  assert.equal(scoring.isStructuredPolicy('plain policy text'), false);
  assert.doesNotMatch(scoring.policyToEditableText(structured), /closecraftQualification/);
  const after = scoring.applyEditableText(structured, 'New fact line');
  const parsed = scoring.parseQualificationConfig(after);
  assert.deepEqual(parsed.knowledgeBase, ['New fact line']);
  assert.equal(parsed.fitCriteria[0].label, 'Needs implant');
  // Legacy tenants keep plain-text storage untouched.
  assert.equal(scoring.applyEditableText('old text', 'new text'), 'new text');
  assert.match(read('src/lib/ai/extractor.ts'), /policyToEditableText/);
});
