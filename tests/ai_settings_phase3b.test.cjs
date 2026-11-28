// Phase AI-3b (AI settings + engine metering): per-workspace AI
// toggles stored on Organization.aiSettings, gates on the drafting
// and brief endpoints, and the Revenue Engine's qualification path
// finally honouring the toggle + the plan's AI_QUALIFICATIONS
// entitlement — degrading to the deterministic extractor analysis
// instead of ever throwing into lead ingestion.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('schema and migration add Organization.aiSettings as JSON', () => {
  const schema = read('prisma/schema.prisma');
  assert.ok(/aiSettings\s+Json\?/.test(schema), 'Organization.aiSettings Json? missing from schema');
  const migration = read('prisma/migrations/20261128_add_org_ai_settings/migration.sql');
  assert.ok(migration.includes('ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "aiSettings" JSONB'));
});

test('settings lib: defaults are all-on and parsing only accepts booleans', () => {
  const text = read('src/lib/ai/settings.ts');
  assert.ok(text.includes('qualification: true'));
  assert.ok(text.includes('draftReplies: true'));
  assert.ok(text.includes('leadBriefs: true'));
  assert.ok(text.includes("typeof obj[key] === 'boolean'"), 'parser must ignore non-boolean values');
});

test('settings reads degrade to defaults instead of throwing', () => {
  const text = read('src/lib/ai/settings.ts');
  const getFn = text.slice(text.indexOf('export async function getAiSettings'));
  assert.ok(getFn.includes('try {') && getFn.includes('catch'), 'getAiSettings must be defensive');
  assert.ok(getFn.includes('DEFAULT_AI_SETTINGS'), 'the fallback must be the defaults');
});

test('the qualification gate checks the toggle and the entitlement, and never throws', () => {
  const text = read('src/lib/ai/qualificationGate.ts');
  assert.ok(text.includes('parseAiSettings'));
  assert.ok(text.includes("assertEntitlementLimit(organizationId, 'AI_QUALIFICATIONS')"));
  assert.ok(!text.includes('throw new'), 'the gate must never throw into the ingestion path');
});

test('the engine gates, falls back deterministically, meters, and audits skips', () => {
  const text = read('src/lib/revenue-engine/engine.ts');
  assert.ok(text.includes('shouldRunAiQualification'));
  assert.ok(text.includes('deterministicAnalyze('), 'skip path must reuse the extractor fallback');
  assert.ok(text.includes("type: 'AI_QUALIFICATION'"), 'engine path must record metered usage');
  assert.ok(text.includes('AI_QUALIFICATION_SKIPPED'), 'skips must be audited');
});

test('the extractor exports its deterministic fallback for the engine skip path', () => {
  assert.ok(read('src/lib/ai/extractor.ts').includes('export function deterministicAnalyze('));
});

test('drafting and brief endpoints honour their toggles with an honest 403', () => {
  const draft = read('src/app/api/ai/draft-reply/route.ts');
  assert.ok(draft.includes('aiSettings.draftReplies'));
  assert.ok(draft.includes('status: 403'));
  assert.ok(draft.includes('turned off for this workspace'));
  const brief = read('src/app/api/ai/lead-brief/route.ts');
  assert.ok(brief.includes('aiSettings.leadBriefs'));
  assert.ok(brief.includes('status: 403'));
});

test('the settings API is guarded and validates boolean patches', () => {
  const route = read('src/app/api/settings/ai/route.ts');
  assert.ok(route.includes('requireIntegrationManager'), 'must reuse the integration-manager guard');
  assert.ok(route.includes('updateAiSettings'));
  assert.ok(route.includes("must be true or false"));
});

test('the Settings page mounts the AI toggles card in the AI section', () => {
  const page = read('src/app/(saas)/settings/page.tsx');
  assert.ok(page.includes('AiSettingsCard'));
  assert.ok(page.includes('parseAiSettings'));
  const card = read('src/app/(saas)/settings/AiSettingsCard.tsx');
  assert.ok(card.includes("fetch('/api/settings/ai'"));
  assert.ok(card.includes('role="switch"'));
  for (const key of ['qualification', 'draftReplies', 'leadBriefs']) {
    assert.ok(card.includes(key), `card is missing the ${key} toggle`);
  }
});

test('clients surface the server explanation when a toggle blocks drafting or briefs', () => {
  const inbox = read('src/app/(saas)/inbox/InboxClient.tsx');
  assert.ok(inbox.includes("data?.error || 'draft failed'"));
  assert.ok(inbox.includes("data?.error || 'brief failed'"));
  const today = read('src/components/today/TodayViewClient.tsx');
  assert.ok(today.includes("data?.error || 'draft failed'"));
});
