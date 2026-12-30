/**
 * Multi-team WhatsApp access v1 — behavioural tests with in-memory db.
 * Roles, collision lock, atomic claim, tenant isolation, audit.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('tsx/cjs');
const team = require('../src/lib/whatsapp/teamAccess.ts');
const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

function makeDb() {
  const leads = [
    { id: 'lead1', organizationId: 'org1', assignedUserId: null, assignedRole: null, claimedAt: null },
    { id: 'lead2', organizationId: 'org1', assignedUserId: 'setterA', assignedRole: 'SETTER', claimedAt: new Date() },
    { id: 'leadX', organizationId: 'org2', assignedUserId: null, assignedRole: null, claimedAt: null },
  ];
  const members = [
    { userId: 'owner', organizationId: 'org1', role: 'OWNER' },
    { userId: 'setterA', organizationId: 'org1', role: 'SETTER' },
    { userId: 'setterB', organizationId: 'org1', role: 'SETTER' },
    { userId: 'viewer', organizationId: 'org1', role: 'VIEWER' },
    { userId: 'outsider', organizationId: 'org2', role: 'OWNER' },
  ];
  const audits = [];
  const match = (row, where) => Object.entries(where).every(([k, v]) => row[k] === v);
  return {
    leads, audits,
    lead: {
      findFirst: async ({ where }) => leads.find((l) => match(l, where)) || null,
      updateMany: async ({ where, data }) => {
        let count = 0;
        for (const l of leads) if (match(l, where)) { Object.assign(l, data); count++; }
        return { count };
      },
    },
    organizationMember: {
      findFirst: async ({ where }) => members.find((m) => match(m, where)) || null,
    },
    auditLog: { create: async ({ data }) => { audits.push(data); return data; } },
  };
}

test('roles: viewer read-only, setter no billing/settings/tokens, owner/admin full', () => {
  assert.equal(team.teamPermissions('VIEWER').sendMessage, false);
  assert.equal(team.teamPermissions('READ_ONLY_REVIEWER').viewInbox, true);
  assert.equal(team.teamPermissions('SETTER').sendMessage, true);
  assert.equal(team.teamPermissions('SETTER').manageBillingSettingsTokens, false);
  assert.equal(team.teamPermissions('SETTER').manageTeam, false);
  assert.equal(team.teamPermissions('ADMIN').manageBillingSettingsTokens, true);
  assert.equal(team.teamPermissions('OWNER').manageTeam, true);
  assert.equal(team.teamPermissions('MANAGER').assignOthers, true);
  assert.equal(team.teamPermissions('MANAGER').manageBillingSettingsTokens, false);
  assert.equal(team.teamPermissions('NOPE').viewInbox, false);
});

test('send gate: own/unassigned ok, anyone else blocked until takeover, viewer blocked', () => {
  assert.equal(team.canSendToLead({ role: 'SETTER', userId: 'a', assignedUserId: 'a' }).allowed, true);
  assert.equal(team.canSendToLead({ role: 'SETTER', userId: 'a', assignedUserId: null }).autoClaim, true);
  assert.equal(team.canSendToLead({ role: 'SETTER', userId: 'b', assignedUserId: 'a' }).allowed, false);
  assert.equal(team.canSendToLead({ role: 'MANAGER', userId: 'm', assignedUserId: 'a' }).allowed, false); // sole responder: take over first
  assert.equal(team.canSendToLead({ role: 'VIEWER', userId: 'v', assignedUserId: null }).allowed, false);
});

test('atomic claim: first setter wins, second gets 409, audit written', async () => {
  const db = makeDb();
  const first = await team.claimLeadForTeam(db, { organizationId: 'org1', leadId: 'lead1', userId: 'setterA', role: 'SETTER' });
  assert.equal(first.ok, true);
  const second = await team.claimLeadForTeam(db, { organizationId: 'org1', leadId: 'lead1', userId: 'setterB', role: 'SETTER' });
  assert.equal(second.ok, false);
  assert.equal(second.status, 409);
  assert.equal(db.leads[0].assignedUserId, 'setterA');
  assert.ok(db.audits.some((a) => a.action === 'WHATSAPP_CONVERSATION_CLAIMED' && a.actorId === 'setterA'));
});

test('tenant isolation: org1 member cannot claim org2 lead; viewer cannot claim', async () => {
  const db = makeDb();
  const cross = await team.claimLeadForTeam(db, { organizationId: 'org1', leadId: 'leadX', userId: 'setterA', role: 'SETTER' });
  assert.equal(cross.ok, false);
  assert.equal(cross.status, 404);
  const viewer = await team.claimLeadForTeam(db, { organizationId: 'org1', leadId: 'lead1', userId: 'viewer', role: 'VIEWER' });
  assert.equal(viewer.ok, false);
  assert.equal(viewer.status, 403);
});

test('assign: setter cannot steal/reassign, manager can, viewer target refused, release own ok', async () => {
  const db = makeDb();
  const steal = await team.assignLeadForTeam(db, { organizationId: 'org1', leadId: 'lead2', actorId: 'setterB', actorRole: 'SETTER', targetUserId: 'setterB' });
  assert.equal(steal.ok, false);
  const mgr = await team.assignLeadForTeam(db, { organizationId: 'org1', leadId: 'lead2', actorId: 'owner', actorRole: 'OWNER', targetUserId: 'setterB' });
  assert.equal(mgr.ok, true);
  assert.equal(db.leads[1].assignedUserId, 'setterB');
  const toViewer = await team.assignLeadForTeam(db, { organizationId: 'org1', leadId: 'lead2', actorId: 'owner', actorRole: 'OWNER', targetUserId: 'viewer' });
  assert.equal(toViewer.ok, false);
  const crossOrg = await team.assignLeadForTeam(db, { organizationId: 'org1', leadId: 'lead2', actorId: 'owner', actorRole: 'OWNER', targetUserId: 'outsider' });
  assert.equal(crossOrg.ok, false);
  const release = await team.assignLeadForTeam(db, { organizationId: 'org1', leadId: 'lead2', actorId: 'setterB', actorRole: 'SETTER', targetUserId: null });
  assert.equal(release.ok, true);
  assert.equal(db.leads[1].assignedUserId, null);
  assert.ok(db.audits.some((a) => a.action === 'WHATSAPP_CONVERSATION_TAKEOVER'));
  assert.ok(db.audits.some((a) => a.action === 'WHATSAPP_CONVERSATION_RELEASED'));
});

test('wiring: send route gates role/collision/note, claim route tenant-scoped, UI banner', () => {
  const messages = read('src/app/api/messages/route.ts');
  assert.ok(messages.includes('canSendToLead'));
  assert.ok(messages.includes('INTERNAL_NOTE'));
  assert.ok(messages.includes('WHATSAPP_MESSAGE_SENT'));
  assert.ok(messages.includes('organizationMember.findFirst'));
  const claim = read('src/app/api/inbox/claim/route.ts');
  assert.ok(claim.includes('session.organizationId'));
  const inbox = read('src/app/(saas)/inbox/InboxClient.tsx');
  assert.ok(read('src/lib/inbox/nextStep.ts').includes('Claim conversation'), 'claim CTA in guided logic');
  assert.ok(read('src/lib/inbox/nextStep.ts').includes('Viewer — read-only'), 'viewer state in guided logic');
  assert.ok(inbox.includes('Internal note — team only'));
  const teamActions = read('src/app/(saas)/actions/teamActions.ts');
  assert.ok(teamActions.includes('revokeMemberAccess'));
  assert.ok(teamActions.includes("'VIEWER'"));
});
