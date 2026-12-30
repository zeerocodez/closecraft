const { describe, it: test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const { onboardingNextAction, onboardingProgress } = require(
  path.join(ROOT, 'src/lib/onboarding/journey.ts')
);
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const base = {
  whatsappConnected: false,
  metaConnected: false,
  leadCount: 0,
  step: 1,
  totalSteps: 3,
  qualificationComplete: false,
};

describe('Onboarding guided path: WhatsApp → first enquiry → reply (Meta optional)', () => {
  test('new workspace: step 1 is WhatsApp, number only', () => {
    const action = onboardingNextAction(base);
    assert.match(action.title, /Step 1 of 3/);
    assert.match(action.detail, /no account IDs or tokens/);
    assert.equal(action.href, '/settings#whatsapp');
  });

  test('WhatsApp connected, Meta not: Meta never blocks step 2', () => {
    const action = onboardingNextAction({ ...base, whatsappConnected: true });
    assert.match(action.title, /Step 2 of 3/);
    assert.equal(action.href, '/inbox');
  });

  test('first enquiry in: step 3 is reply/qualify/book in the Inbox', () => {
    const action = onboardingNextAction({ ...base, whatsappConnected: true, leadCount: 1 });
    assert.match(action.title, /Step 3 of 3/);
    assert.match(action.detail, /reply, qualify, book/i);
    assert.match(action.detail, /optional/);
  });

  test('progress never capped by optional Meta', () => {
    assert.equal(
      onboardingProgress({ ...base, whatsappConnected: true, leadCount: 1, qualificationComplete: true }),
      100
    );
    assert.equal(onboardingProgress(base), 0);
  });

  test('onboarding page: one path, optional sections collapsed', () => {
    const page = read('src/app/(saas)/onboarding/page.tsx');
    assert.ok(page.includes('<details'), 'optional sections are collapsed by default');
    assert.ok(page.includes('Optional: tell us about your business'));
    assert.ok(page.includes('Help, checklist and guides'));
    assert.ok(page.indexOf('ActivationFirstSteps') < page.indexOf('<details'), 'guided steps come first');
  });

  test('activation panel: three numbered steps, Meta optional, one dominant action', () => {
    const panel = read('src/components/onboarding/ActivationFirstSteps.tsx');
    assert.ok(panel.includes('Connect your WhatsApp number'));
    assert.ok(panel.includes('See your first enquiry'));
    assert.ok(panel.includes('Reply, qualify, book'));
    assert.ok(panel.includes('Optional, later'));
    assert.ok(panel.includes('You are here'));
    assert.ok(panel.includes('<NextActionCard'));
  });

  test('dashboard checklist mirrors the same three steps', () => {
    const card = read('src/components/dashboard/OnboardingChecklistCard.tsx');
    assert.ok(card.includes('Step 1 — Connect WhatsApp'));
    assert.ok(card.includes('Step 3 — Reply, qualify, book'));
    assert.ok(card.includes('Optional — Connect Meta Lead Ads'));
    assert.ok(card.includes('requiredSteps'), 'optional step excluded from progress');
  });
});
