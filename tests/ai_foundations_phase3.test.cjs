// Phase AI-3a (AI foundations): one central AI config. Pins that the
// config exists with both tiers, that no call site in src hardcodes a
// model literal anymore, and that the shared key gate is the one the
// core services use. (Commitments/recovery keep stricter
// service-specific key gates on purpose — they also reject build/test
// placeholder keys — so they are only pinned to the model config.)
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

test('central AI config defines both model tiers and the shared key gate', () => {
  const config = read('src/lib/ai/config.ts');
  assert.ok(config.includes("fast: 'gpt-4o-mini'"));
  assert.ok(config.includes("quality: 'gpt-4o'"));
  assert.ok(config.includes('export function hasOpenAiKey()'));
  assert.ok(config.includes('OPENAI_API_KEY'));
});

test('no AI call site hardcodes a model literal anymore', () => {
  const offenders = [];
  for (const file of walk(path.join(root, 'src'))) {
    const text = fs.readFileSync(file, 'utf8');
    if (/openai\('gpt-/.test(text)) offenders.push(path.relative(root, file));
  }
  assert.deepStrictEqual(offenders, [], `model literals remain in: ${offenders.join(', ')}`);
});

test('every migrated call site reads its model from the config', () => {
  const sites = [
    'src/lib/ai/extractor.ts',
    'src/lib/ai/draftReply.ts',
    'src/lib/ai/leadBrief.ts',
    'src/lib/commitments/commitmentService.ts',
    'src/lib/recovery/intelligenceService.ts',
    'src/lib/practice/evaluation.ts',
    'src/lib/practice/simulation.ts',
    'src/lib/inngest/dss.ts',
    'src/app/api/dss/ask/route.ts',
    // 11 Dec 2026: legacy /api/dss/roleplay routes retired (410) in the
    // buyer-engine upgrade — they accepted client-supplied history.
  ];
  for (const site of sites) {
    const text = read(site);
    assert.ok(text.includes('AI_MODELS.'), `${site} does not use AI_MODELS`);
    assert.ok(text.includes("from '@/lib/ai/config'"), `${site} does not import the config`);
  }
  // The quality tier is used exactly where conversations/grading demand it.
  // 11 Dec 2026: grading now uses the quality tier in evaluation.ts.
  assert.ok(read('src/lib/practice/evaluation.ts').includes('AI_MODELS.quality'));
  assert.ok(read('src/lib/inngest/dss.ts').includes('AI_MODELS.quality'));
});

test('the core services share the central key gate', () => {
  for (const site of ['src/lib/ai/extractor.ts', 'src/lib/ai/draftReply.ts', 'src/lib/ai/leadBrief.ts']) {
    assert.ok(read(site).includes('const hasKey = hasOpenAiKey();'), `${site} does not use hasOpenAiKey`);
  }
});
