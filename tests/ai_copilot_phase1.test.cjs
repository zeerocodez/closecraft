// Phase AI-1 (AI throughout the system, step 1): Copilot drafting in
// the Inbox and Follow-ups. Pins: the drafting service follows the
// codebase AI conventions with an honest deterministic fallback, the
// route is session/org-scoped and draft-only, and both surfaces insert
// the draft for a human to edit — nothing is ever auto-sent.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

const service = read('src/lib/ai/draftReply.ts');
const route = read('src/app/api/ai/draft-reply/route.ts');
const inbox = read('src/app/(saas)/inbox/InboxClient.tsx');
const today = read('src/components/today/TodayViewClient.tsx');

test('drafting service uses the house AI stack with an honest fallback', () => {
  assert.ok(service.includes("from 'ai'"), 'uses the Vercel AI SDK');
  assert.ok(service.includes('generateText'));
  assert.ok(service.includes("openai(AI_MODELS.fast)"));
  assert.ok(service.includes('OPENAI_API_KEY'), 'key-gated like the extractor');
  assert.ok(service.includes('deterministicDraft'), 'has a deterministic fallback');
  assert.ok(service.includes("source: 'FALLBACK'"), 'fallback drafts are labelled, never passed off as AI');
  assert.ok(service.includes("source: 'AI'"));
});

test('the drafting prompt forbids inventing commercial commitments', () => {
  assert.ok(service.includes('Never invent prices, discounts, timelines or commitments'));
  assert.ok(service.includes('Never mention that you are an AI'));
});

test('draft-reply route is session-scoped, org-verified and draft-only', () => {
  assert.ok(route.includes('await auth()'));
  assert.ok(route.includes('session.organizationId'), 'org comes from the session');
  assert.ok(route.includes('where: { id: leadId, organizationId }'), 'the lead must belong to the session org');
  assert.ok(route.includes("error: 'Lead not found'"), 'cross-tenant lead ids 404');
  assert.ok(!route.includes('sendWhatsAppMessage'), 'the route never sends anything');
  assert.ok(!service.includes('sendWhatsAppMessage'), 'the service never sends anything');
});

test('inbox composer gains Draft with AI, inserted for human editing', () => {
  assert.ok(inbox.includes("'/api/ai/draft-reply'"));
  assert.ok(inbox.includes("purpose: 'REPLY'"));
  assert.ok(inbox.includes('setComposerText(data.draft)'), 'the draft lands in the composer, not in a send call');
  assert.ok(inbox.includes('Draft with AI'));
  assert.ok(inbox.includes('AI draft ready — edit it, then Log & Send'));
  assert.ok(inbox.includes('Template draft inserted (AI unavailable)'), 'fallback drafts are labelled honestly in the UI');
});

test('follow-ups quick-send gains Personalise with AI', () => {
  assert.ok(today.includes("purpose: 'FOLLOW_UP'"));
  assert.ok(today.includes('Personalise with AI'));
  assert.ok(today.includes('setQuickSendText(data.draft)'));
  assert.ok(today.includes('AI-personalised draft — edit freely before sending.'));
  // The instant standard draft remains the opener.
  assert.ok(today.includes('setQuickSendText(buildFollowUpDraft(lead.name))'));
});
