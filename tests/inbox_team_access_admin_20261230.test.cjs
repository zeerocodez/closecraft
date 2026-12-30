/**
 * Tenant-admin inbox access (Emmanuel, 30 Dec 2026):
 * - access granted by tenant admin only (owner/admin), manager grants nobody
 * - one responder per conversation: assigned person only can send,
 *   owner/admin/manager must take over first (audited), never two senders
 * - presence/roles captured in inbox UI, plain novice copy
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('tsx/cjs');
const roles = require('../src/lib/tenancy/roles.ts');
const team = require('../src/lib/whatsapp/teamAccess.ts');
const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

test('only tenant owner/admin grant access; manager grants nobody', () => {
  assert.equal(roles.canAssignRole('OWNER', 'ADMIN'), true);
  assert.equal(roles.canAssignRole('ADMIN', 'SETTER'), true);
  assert.equal(roles.canAssignRole('ADMIN', 'ADMIN'), false);
  for (const r of ['SETTER', 'CLOSER', 'MEMBER', 'VIEWER', 'MANAGER']) {
    assert.equal(roles.canAssignRole('MANAGER', r), false, `manager must not grant ${r}`);
  }
  assert.equal(roles.canManageMember('MANAGER', 'SETTER'), false);
  assert.equal(roles.canManageMember('ADMIN', 'SETTER'), true);
  assert.equal(roles.tenantRoleHasPermission('MANAGER', 'team:invite'), false);
  assert.equal(roles.tenantRoleHasPermission('ADMIN', 'team:invite'), true);
});

test('sole responder: nobody else sends, even owner/admin/manager', () => {
  for (const role of ['OWNER', 'ADMIN', 'MANAGER', 'SETTER', 'CLOSER', 'MEMBER']) {
    const gate = team.canSendToLead({ role, userId: 'other', assignedUserId: 'responder' });
    assert.equal(gate.allowed, false, `${role} must take over before sending`);
    assert.match(gate.reason, /responder/);
  }
  assert.equal(team.canSendToLead({ role: 'SETTER', userId: 'responder', assignedUserId: 'responder' }).allowed, true);
  const open = team.canSendToLead({ role: 'SETTER', userId: 'a', assignedUserId: null });
  assert.equal(open.allowed, true);
  assert.equal(open.autoClaim, true);
  assert.equal(team.canSendToLead({ role: 'VIEWER', userId: 'v', assignedUserId: null }).allowed, false);
});

test('inbox captures who has access, presence, responder; team page admin-only', () => {
  const inbox = read('src/app/(saas)/inbox/InboxClient.tsx');
  assert.match(inbox, /Team in this inbox/);
  assert.match(inbox, /Grant access/);
  assert.match(inbox, /Responder:/);
  assert.match(inbox, /only they can send/);
  assert.match(inbox, /isAvailable/);
  assert.match(inbox, /inboxRoleLabel/);
  const page = read('src/app/(saas)/inbox/page.tsx');
  assert.match(page, /isAvailable: m\.isAvailable/);
  const teamPage = read('src/app/(saas)/team/TeamPageClient.tsx');
  assert.match(teamPage, /canManageTeam = \['OWNER', 'ADMIN', 'SUPER_ADMIN'\]/);
  assert.match(teamPage, /cannot grant access/);
});
