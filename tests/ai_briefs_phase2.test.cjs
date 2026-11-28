// Phase AI-2 (AI throughout the system, step 2): on-demand lead briefs
// in the Inbox Lead Intel panel. Pins: structured-output service with
// an honest deterministic fallback, a session/org-scoped read-only
// route, and the panel card with its provenance line.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

const service = read('src/lib/ai/leadBrief.ts');
const route = read('src/app/api/ai/lead-brief/route.ts');
const inbox = read('src/app/(saas)/inbox/InboxClient.tsx');

test('brief service uses structured output with an honest fallback', () => {
  assert.ok(service.includes('generateObject'), 'structured outputs, per the repo AI rules');
  assert.ok(service.includes("openai(AI_MODELS.fast)"));
  assert.ok(service.includes('OPENAI_API_KEY'), 'key-gated like the other AI services');
  assert.ok(service.includes('deterministicBrief'));
  assert.ok(service.includes("source: 'FALLBACK'"), 'fallback briefs are labelled, never passed off as AI');
  assert.ok(service.includes('never invent prices, commitments, facts or history'));
});

test('brief shape covers the four questions a rep asks', () => {
  for (const field of ['summary', 'leadWants', 'blockers', 'nextStep']) {
    assert.ok(service.includes(`${field}:`), `brief includes ${field}`);
  }
});

test('lead-brief route is session-scoped, org-verified and read-only', () => {
  assert.ok(route.includes('await auth()'));
  assert.ok(route.includes('session.organizationId'), 'org comes from the session');
  assert.ok(route.includes('where: { id: leadId, organizationId }'), 'the lead must belong to the session org');
  assert.ok(route.includes("error: 'Lead not found'"), 'cross-tenant lead ids 404');
  assert.ok(!route.includes('db.lead.update'), 'the route never writes to the lead');
  assert.ok(!route.includes('sendWhatsAppMessage'), 'the route never sends anything');
});

test('inbox Lead Intel panel gains the Conversation Brief card', () => {
  assert.ok(inbox.includes("'/api/ai/lead-brief'"));
  assert.ok(inbox.includes('Conversation Brief'));
  assert.ok(inbox.includes('Brief me'));
  assert.ok(inbox.includes('What they want'));
  assert.ok(inbox.includes('Suggested next step'));
  assert.ok(inbox.includes('AI brief — generated from this conversation. Check it before you act on it.'));
  assert.ok(inbox.includes('Brief assembled from the lead record (AI unavailable right now).'), 'fallback briefs are labelled honestly in the UI');
  assert.ok(inbox.includes('setLeadBrief(null)'), 'the brief clears when the selected lead changes');
});
