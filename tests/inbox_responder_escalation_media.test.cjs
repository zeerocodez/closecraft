/**
 * Responder notifications, active SLA escalation, inbound media,
 * unified assignment, dead-code/onboarding cleanup (30 Dec 2026).
 * Patterns are generic shared-inbox practice (Chatwoot MIT core:
 * assignee notified, availability assignment, attachments in thread);
 * no code copied — Chatwoot enterprise/ is proprietary, Zammad and
 * FreeScout are AGPL.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('tsx/cjs');
const responder = require('../src/lib/notifications/responder.ts');
const escalation = require('../src/lib/inbox/escalation.ts');
const inboundMedia = require('../src/lib/whatsapp/inboundMedia.ts');
const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

const team = [
  { userId: 'owner', role: 'OWNER', isAvailable: true, email: 'owner@clinic.ng', name: 'Owner' },
  { userId: 'setter', role: 'SETTER', isAvailable: true, email: 'setter@clinic.ng', name: 'Setter' },
  { userId: 'away', role: 'SETTER', isAvailable: false, email: 'away@clinic.ng', name: 'Away' },
  { userId: 'viewer', role: 'VIEWER', isAvailable: true, email: 'viewer@clinic.ng', name: 'Viewer' },
  { userId: 'noemail', role: 'CLOSER', isAvailable: true, email: null, name: 'No Email' },
];

test('inbound alerts the assigned responder only, not the operator', () => {
  const picked = responder.resolveResponderRecipients(team, 'setter', 'inbound');
  assert.deepEqual(picked.map((m) => m.userId), ['setter']);
});

test('unassigned inbound goes to available responders, never viewer/away/no-email', () => {
  const picked = responder.resolveResponderRecipients(team, null, 'inbound');
  assert.deepEqual(picked.map((m) => m.userId).sort(), ['owner', 'setter']);
});

test('backup tier excludes the assignee; manager tier is owner/admin/manager', () => {
  assert.deepEqual(
    responder.resolveResponderRecipients(team, 'setter', 'backup').map((m) => m.userId),
    ['owner']
  );
  assert.deepEqual(
    responder.resolveResponderRecipients(team, 'setter', 'manager').map((m) => m.userId),
    ['owner']
  );
});

test('notifyTenantInbox emails tenant responder; operator fallback only when nobody reachable', async () => {
  const sent = [];
  const db = {
    lead: { findUnique: async () => ({ assignedUserId: 'setter', organizationId: 'org1' }) },
    organizationMember: {
      findMany: async () => team.map((m) => ({
        userId: m.userId, role: m.role, isAvailable: m.isAvailable,
        user: { name: m.name, email: m.email },
      })),
    },
  };
  const result = await responder.notifyTenantInbox(db, {
    organizationId: 'org1', leadId: 'lead1', kind: 'inbound',
    subject: 's', text: 't', html: '<p>t</p>',
    send: async (msg) => { sent.push(msg.to); return true; },
  });
  assert.deepEqual(sent, ['setter@clinic.ng']);
  assert.equal(result.fallbackOperator, false);
});

const waitingLead = (minutesAgo, overrides = {}) => ({
  id: 'lead1', organizationId: 'org1', name: 'Clinic', status: 'NEW',
  assignedUserId: 'setter', optedOutOfMarketing: false,
  organization: { name: 'Clinic Org' },
  conversations: [{ messages: [{ senderType: 'PROSPECT', createdAt: new Date(Date.now() - minutesAgo * 60000) }] }],
  ...overrides,
});

test('escalation tiers: unassigned 2m manager, 10m backup, 15m manager, deduped per episode', () => {
  const now = new Date();
  assert.equal(escalation.planEscalations([waitingLead(2, { assignedUserId: null })], new Set(), now)[0].tier, 'unassigned');
  assert.equal(escalation.planEscalations([waitingLead(11)], new Set(), now)[0].tier, 'backup');
  assert.equal(escalation.planEscalations([waitingLead(20)], new Set(), now)[0].tier, 'manager');
  assert.equal(escalation.planEscalations([waitingLead(2)], new Set(), now).length, 0, 'assigned responder already alerted on arrival');
  const lead6 = waitingLead(11);
  const first = escalation.planEscalations([lead6], new Set(), now);
  const second = escalation.planEscalations([lead6], new Set([first[0].key]), now);
  assert.equal(second.length, 0, 'same tier+episode never re-notifies');
});

test('replied or opted-out conversations never escalate', () => {
  const now = new Date();
  const replied = waitingLead(30, {
    conversations: [{ messages: [
      { senderType: 'PROSPECT', createdAt: new Date(Date.now() - 30 * 60000) },
      { senderType: 'HUMAN', createdAt: new Date(Date.now() - 29 * 60000) },
    ] }],
  });
  assert.equal(escalation.planEscalations([replied], new Set(), now).length, 0);
  assert.equal(escalation.planEscalations([waitingLead(30, { optedOutOfMarketing: true })], new Set(), now).length, 0);
});

test('inbound media extraction: image/video/voice/document with caption', () => {
  assert.deepEqual(
    inboundMedia.extractInboundMedia({ type: 'image', image: { id: 'm1', mime_type: 'image/jpeg', caption: 'Our clinic' } }),
    { kind: 'image', metaMediaId: 'm1', mimeType: 'image/jpeg', fileName: null, caption: 'Our clinic' }
  );
  assert.equal(inboundMedia.extractInboundMedia({ type: 'audio', audio: { id: 'm2', mime_type: 'audio/ogg', voice: true } }).kind, 'audio');
  assert.equal(inboundMedia.extractInboundMedia({ type: 'document', document: { id: 'm3', filename: 'price-list.pdf' } }).fileName, 'price-list.pdf');
  assert.equal(inboundMedia.extractInboundMedia({ type: 'text', text: { body: 'hi' } }), null);
  assert.equal(inboundMedia.isMediaPlaceholder('[Image attachment received]'), true);
  assert.equal(inboundMedia.isMediaPlaceholder('Our clinic'), false);
});

test('wiring: webhook notifies responder + stores media; engine uses one planner; sweep registered', () => {
  const webhook = read('src/app/api/webhooks/whatsapp/route.ts');
  assert.match(webhook, /notifyTenantInbox/);
  assert.doesNotMatch(webhook, /dispatchNotificationAlert\(\{\s*category: 'SALES'/);
  assert.match(webhook, /extractInboundMedia/);
  assert.match(webhook, /messageMedia\.create/);

  const engine = read('src/lib/revenue-engine/engine.ts');
  assert.match(engine, /planBulkAssignment/);
  assert.match(engine, /assignedUserId: null/, 'atomic assignment, never overwrite a claim');
  assert.doesNotMatch(engine, /waited the longest since last lead/);

  const inngestRoute = read('src/app/api/inngest/route.ts');
  assert.match(inngestRoute, /inboxSlaEscalationSweep/);
  assert.match(read('src/lib/inngest/inbox.ts'), /cron: '\* \* \* \* \*'/);

  const proxy = read('src/app/api/inbox/media/[messageId]/route.ts');
  assert.match(proxy, /organizationId: session\.organizationId/, 'tenant-scoped media proxy');
  assert.match(proxy, /graph\.facebook\.com\/v21\.0/);

  const client = read('src/app/(saas)/inbox/InboxClient.tsx');
  assert.match(client, /msg\.media\.kind === 'video'/);
  assert.match(client, /msg\.media\.kind === 'audio'/);
});

test('cleanup: dead qualification adapter gone, today does not trap owners in wizard', () => {
  assert.equal(fs.existsSync(path.join(__dirname, '..', 'src/lib/ai/qualificationEngine.ts')), false);
  const today = read('src/app/(saas)/today/page.tsx');
  assert.doesNotMatch(today, /redirect\('\/onboarding'\)/);
  assert.match(today, /One onboarding path/);
});
