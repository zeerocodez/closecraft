/**
 * Slice G — multi-tenancy / remote-team isolation suite (29 Dec 2026).
 *
 * Drives the real tenancy services against an in-memory two-tenant fake
 * database (no live DB needed) and asserts:
 *  - least privilege: SETTER has no billing/token/export/invite/view-all;
 *    VIEWER is read-only; role ceilings block privilege escalation
 *  - invite lifecycle: hashed tokens, expiry clamp, supersede, revoke,
 *    email binding, no-downgrade on accept, seat limits
 *  - revoke is immediate and org-scoped; cross-tenant ids leak nothing
 *  - setter queue/shift/handover never crosses tenants or setters
 *  - client digest is outcome-level (no setter names) and tenant-filtered
 *  - notifications digest role-filtering (no billing/token to setters)
 *  - ownership export strips credentials and other tenants' rows
 *  - platform roles cannot reach tenant billing/leads/team/export
 */
require('tsx/cjs');
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const roles = require('../src/lib/tenancy/roles.ts');
const invites = require('../src/lib/tenancy/invites.ts');
const queueLib = require('../src/lib/tenancy/queue.ts');
const { buildClientDigest } = require('../src/lib/tenancy/clientDigest.ts');
const notif = require('../src/lib/tenancy/notificationsDigest.ts');
const { buildOwnershipExport, stripSecrets } = require('../src/lib/tenancy/exportData.ts');
const membership = require('../src/lib/tenancy/membershipService.ts');
const access = require('../src/lib/auth/accessService.ts');
const setterSvc = require('../src/lib/tenancy/setterService.ts');
const digestSvc = require('../src/lib/tenancy/digestService.ts');
const matrix = require('../src/lib/permissions/matrix.ts');

// ---------------------------------------------------------------------------
// In-memory fake DB (two tenants)
// ---------------------------------------------------------------------------
let seq = 0;
function matches(row, where) {
  if (!where) return true;
  for (const [key, cond] of Object.entries(where)) {
    if (key === 'OR') {
      if (!cond.some((sub) => matches(row, sub))) return false;
      continue;
    }
    if (key === 'userId_organizationId') {
      if (row.userId !== cond.userId || row.organizationId !== cond.organizationId) return false;
      continue;
    }
    const value = row[key] === undefined ? null : row[key];
    if (cond && typeof cond === 'object' && !(cond instanceof Date)) {
      if ('in' in cond && !cond.in.includes(value)) return false;
      if ('notIn' in cond && cond.notIn.includes(value)) return false;
      if ('gt' in cond && !(new Date(value) > new Date(cond.gt))) return false;
      if ('not' in cond && value === cond.not) return false;
    } else if (value !== cond) {
      return false;
    }
  }
  return true;
}

function makeTable(rows, fake) {
  return {
    rows,
    async findFirst(args = {}) {
      const row = rows.find((r) => matches(r, args.where));
      return row ? fake.decorate(row, args) : null;
    },
    async findUnique(args = {}) {
      const row = rows.find((r) => matches(r, args.where));
      return row ? fake.decorate(row, args) : null;
    },
    async findMany(args = {}) {
      let out = rows.filter((r) => matches(r, args.where));
      if (args.take) out = out.slice(0, args.take);
      return out.map((r) => fake.decorate(r, args));
    },
    async count(args = {}) {
      return rows.filter((r) => matches(r, args.where)).length;
    },
    async create(args) {
      const row = { id: `row-${++seq}`, createdAt: new Date(), ...args.data };
      rows.push(row);
      return fake.decorate(row, args);
    },
    async update(args) {
      const row = rows.find((r) => matches(r, args.where));
      if (!row) throw new Error('Record not found');
      Object.assign(row, args.data);
      return row;
    },
    async updateMany(args) {
      const hit = rows.filter((r) => matches(r, args.where));
      hit.forEach((r) => Object.assign(r, args.data));
      return { count: hit.length };
    },
    async delete(args) {
      const idx = rows.findIndex((r) => matches(r, args.where));
      if (idx < 0) throw new Error('Record not found');
      return rows.splice(idx, 1)[0];
    },
  };
}

function makeFakeDb(seed) {
  const fake = {
    decorate(row, args = {}) {
      const out = { ...row };
      if (args.include?.user) {
        out.user = fake.users.rows.find((u) => u.id === row.userId) || null;
      }
      if (args.include?.organization) {
        out.organization =
          fake.organizations.rows.find((o) => o.id === row.organizationId) || null;
      }
      return out;
    },
    async $transaction(fn) {
      return fn(fake);
    },
  };
  fake.organizations = makeTable(seed.organizations || [], fake);
  fake.users = makeTable(seed.users || [], fake);
  fake.organizationMember = makeTable(seed.members || [], fake);
  fake.workspaceInvite = makeTable(seed.invites || [], fake);
  fake.lead = makeTable(seed.leads || [], fake);
  fake.deal = makeTable(seed.deals || [], fake);
  fake.appointment = makeTable(seed.appointments || [], fake);
  fake.followUpTask = makeTable(seed.tasks || [], fake);
  fake.auditLog = makeTable(seed.auditLogs || [], fake);
  return fake;
}

const NOW = new Date('2026-12-29T10:00:00Z');
const HOUR = 3600_000;

function seedTwoTenants() {
  return makeFakeDb({
    organizations: [
      { id: 'orgA', name: 'Alpha Clinic', slug: 'alpha', status: 'APPROVED', plan: 'GROWTH' },
      { id: 'orgB', name: 'Beta Realty', slug: 'beta', status: 'APPROVED', plan: 'STARTER' },
    ],
    users: [
      { id: 'ownerA', email: 'owner@alpha.test', name: 'Owner A', role: 'USER' },
      { id: 'adminA', email: 'admin@alpha.test', name: 'Admin A', role: 'USER' },
      { id: 'managerA', email: 'manager@alpha.test', name: 'Manager A', role: 'USER' },
      { id: 'setterA', email: 'setter@alpha.test', name: 'Setter A', role: 'USER' },
      { id: 'setterA2', email: 'setter2@alpha.test', name: 'Setter A2', role: 'USER' },
      { id: 'viewerA', email: 'viewer@alpha.test', name: 'Viewer A', role: 'USER' },
      { id: 'ownerB', email: 'owner@beta.test', name: 'Owner B', role: 'USER' },
      { id: 'setterB', email: 'setter@beta.test', name: 'Setter B', role: 'USER' },
      { id: 'newHire', email: 'hire@alpha.test', name: 'New Hire', role: 'USER' },
    ],
    members: [
      { id: 'm-ownerA', userId: 'ownerA', organizationId: 'orgA', role: 'OWNER', isAvailable: true },
      { id: 'm-adminA', userId: 'adminA', organizationId: 'orgA', role: 'ADMIN', isAvailable: true },
      { id: 'm-managerA', userId: 'managerA', organizationId: 'orgA', role: 'MANAGER', isAvailable: true },
      { id: 'm-setterA', userId: 'setterA', organizationId: 'orgA', role: 'SETTER', isAvailable: true },
      { id: 'm-setterA2', userId: 'setterA2', organizationId: 'orgA', role: 'SETTER', isAvailable: true },
      { id: 'm-viewerA', userId: 'viewerA', organizationId: 'orgA', role: 'VIEWER', isAvailable: true },
      { id: 'm-ownerB', userId: 'ownerB', organizationId: 'orgB', role: 'OWNER', isAvailable: true },
      { id: 'm-setterB', userId: 'setterB', organizationId: 'orgB', role: 'SETTER', isAvailable: true },
    ],
    leads: [
      { id: 'leadA1', organizationId: 'orgA', name: 'Adaeze', status: 'CONTACTED', assignedUserId: 'setterA', assignedRole: 'SETTER', nextAction: 'Call back', nextActionDueAt: new Date(NOW - HOUR), buyingIntent: 80, blockerStatus: 'NONE', isArchived: false, createdAt: new Date(NOW - 2 * 24 * HOUR), updatedAt: NOW },
      { id: 'leadA2', organizationId: 'orgA', name: 'Bola', status: 'NEW', assignedUserId: null, assignedRole: null, nextAction: null, nextActionDueAt: null, buyingIntent: 50, blockerStatus: 'NONE', isArchived: false, createdAt: NOW, updatedAt: NOW },
      { id: 'leadA3', organizationId: 'orgA', name: 'Chidi', status: 'QUALIFIED', assignedUserId: 'setterA2', assignedRole: 'SETTER', nextAction: 'Send price', nextActionDueAt: new Date(NOW.getTime() + HOUR), buyingIntent: 90, blockerStatus: 'WAITING_ON_CLIENT', isArchived: false, createdAt: NOW, updatedAt: NOW },
      { id: 'leadB1', organizationId: 'orgB', name: 'Beta Lead', status: 'NEW', assignedUserId: 'setterB', assignedRole: 'SETTER', nextAction: 'Call', nextActionDueAt: new Date(NOW - HOUR), buyingIntent: 99, blockerStatus: 'NONE', isArchived: false, createdAt: NOW, updatedAt: NOW },
    ],
    deals: [
      { id: 'dealA1', organizationId: 'orgA', stage: 'WON', amount: 250000, currency: 'NGN', closedAt: NOW, createdAt: NOW },
      { id: 'dealB1', organizationId: 'orgB', stage: 'WON', amount: 999999, currency: 'NGN', closedAt: NOW, createdAt: NOW },
    ],
    appointments: [
      { id: 'apptA1', organizationId: 'orgA', status: 'SCHEDULED', scheduledAt: new Date(NOW.getTime() + 24 * HOUR), createdAt: NOW },
      { id: 'apptB1', organizationId: 'orgB', status: 'SCHEDULED', scheduledAt: new Date(NOW.getTime() + 24 * HOUR), createdAt: NOW },
    ],
    tasks: [
      { id: 'taskA1', organizationId: 'orgA', leadId: 'leadA1', actionType: 'SEND_WHATSAPP', scheduledFor: new Date(NOW - HOUR), status: 'PENDING', reason: null },
      { id: 'taskB1', organizationId: 'orgB', leadId: 'leadB1', actionType: 'SEND_WHATSAPP', scheduledFor: new Date(NOW - HOUR), status: 'PENDING', reason: null },
    ],
    invites: [],
    auditLogs: [],
  });
}

// ---------------------------------------------------------------------------
describe('Slice G role model — least privilege', () => {
  it('SETTER: assigned-only, no billing/token/export/invite/view-all/digest', () => {
    for (const perm of ['billing:view', 'billing:manage', 'billing:refund',
      'integrations:manage_tokens', 'data:export', 'team:invite', 'team:remove',
      'team:manage_roles', 'leads:view_all', 'leads:delete', 'leads:export', 'digest:view']) {
      assert.equal(roles.tenantRoleHasPermission('SETTER', perm), false, `SETTER must not have ${perm}`);
      assert.equal(matrix.hasWorkspacePermission('SETTER', perm), false, `matrix SETTER ${perm}`);
    }
    assert.equal(roles.tenantRoleHasPermission('SETTER', 'leads:view_assigned'), true);
    assert.equal(roles.tenantRoleHasPermission('SETTER', 'queue:work'), true);
  });

  it('VIEWER is read-only and legacy READ_ONLY_REVIEWER maps to it', () => {
    for (const perm of roles.WRITE_PERMISSIONS) {
      assert.equal(roles.tenantRoleHasPermission('VIEWER', perm), false, `VIEWER must not have ${perm}`);
    }
    assert.equal(roles.tenantRoleHasPermission('VIEWER', 'digest:view'), true);
    assert.equal(roles.normalizeTenantRole('READ_ONLY_REVIEWER'), 'VIEWER');
    assert.equal(matrix.hasWorkspacePermission('READ_ONLY_REVIEWER', 'leads:edit'), false);
  });

  it('role ceilings block privilege escalation', () => {
    assert.equal(roles.canAssignRole('MANAGER', 'ADMIN'), false);
    assert.equal(roles.canAssignRole('MANAGER', 'OWNER'), false);
    assert.equal(roles.canAssignRole('MANAGER', 'SETTER'), false); // tenant admin grants access only
    assert.equal(roles.canAssignRole('ADMIN', 'OWNER'), false);
    assert.equal(roles.canAssignRole('ADMIN', 'ADMIN'), false);
    assert.equal(roles.canAssignRole('ADMIN', 'MANAGER'), true);
    assert.equal(roles.canAssignRole('OWNER', 'ADMIN'), true);
    assert.equal(roles.canAssignRole('SETTER', 'VIEWER'), false);
    assert.equal(roles.canAssignRole('VIEWER', 'VIEWER'), false);
    assert.equal(roles.canAssignRole('SUPER_ADMIN', 'SETTER'), false, 'unknown tenant role fails closed');
  });

  it('nobody manages equal-or-higher rank; owner is protected', () => {
    assert.equal(roles.canManageMember('ADMIN', 'ADMIN'), false);
    assert.equal(roles.canManageMember('ADMIN', 'OWNER'), false);
    assert.equal(roles.canManageMember('MANAGER', 'MANAGER'), false);
    assert.equal(roles.canManageMember('MANAGER', 'SETTER'), false); // tenant admin only
    assert.equal(roles.canManageMember('OWNER', 'ADMIN'), true);
    assert.equal(roles.canManageMember('OWNER', 'OWNER'), false);
    assert.equal(roles.canManageMember('SETTER', 'VIEWER'), false);
  });

  it('platform roles cannot reach tenant billing/leads/team/export cross-tenant', () => {
    for (const perm of ['billing:manage', 'billing:view', 'leads:view_all',
      'deals:view_all', 'team:invite', 'data:export', 'integrations:manage_tokens']) {
      assert.equal(
        matrix.PLATFORM_CROSS_TENANT_PERMISSIONS.includes(perm), false,
        `${perm} must never be a cross-tenant platform permission`
      );
    }
    assert.ok(matrix.PLATFORM_CROSS_TENANT_PERMISSIONS.includes('engagements:review'));
  });
});

// ---------------------------------------------------------------------------
describe('Slice G invites', () => {
  it('validates email, clamps expiry, enforces ceiling', () => {
    assert.throws(() => invites.validateInviteInput({ actorRole: 'MANAGER', email: 'x@y.test', role: 'ADMIN' }), /cannot invite/);
    assert.throws(() => invites.validateInviteInput({ actorRole: 'OWNER', email: 'not-an-email', role: 'SETTER' }), /valid email/);
    const v = invites.validateInviteInput({ actorRole: 'OWNER', email: ' Hire@Alpha.test ', role: 'SETTER', expiresInDays: 365, now: NOW });
    assert.equal(v.email, 'hire@alpha.test');
    assert.equal(v.expiresInDays, 14);
  });

  it('create stores only the token hash; accept enrols once, email-bound', async () => {
    const fake = seedTwoTenants();
    const { invite, inviteToken } = await access.createWorkspaceInvite(
      { organizationId: 'orgA', invitedByUserId: 'adminA', email: 'hire@alpha.test', role: 'SETTER' },
      fake
    );
    assert.notEqual(invite.token, inviteToken, 'raw token must not be stored');
    assert.equal(invite.token, invites.hashInviteToken(inviteToken));

    await assert.rejects(
      access.acceptWorkspaceInvite(inviteToken, 'newHire', 'someone-else@alpha.test', fake),
      /different email/
    );

    const result = await access.acceptWorkspaceInvite(inviteToken, 'newHire', 'hire@alpha.test', fake, { maxInternalSeats: 10 });
    assert.equal(result.member.role, 'SETTER');
    assert.equal(result.member.organizationId, 'orgA');

    await assert.rejects(
      access.acceptWorkspaceInvite(inviteToken, 'newHire', 'hire@alpha.test', fake),
      /already been accepted/
    );
    assert.ok(fake.auditLog.rows.some((a) => a.action === 'WORKSPACE_INVITE_ACCEPTED' && a.organizationId === 'orgA'));
  });

  it('manager cannot invite anyone (tenant admin grants access); setter/viewer cannot invite at all', async () => {
    const fake = seedTwoTenants();
    await assert.rejects(
      access.createWorkspaceInvite({ organizationId: 'orgA', invitedByUserId: 'managerA', email: 'a@b.test', role: 'ADMIN' }, fake),
      /cannot invite/
    );
    await assert.rejects(
      access.createWorkspaceInvite({ organizationId: 'orgA', invitedByUserId: 'setterA', email: 'a@b.test', role: 'VIEWER' }, fake),
      /cannot invite/
    );
    await assert.rejects(
      access.createWorkspaceInvite({ organizationId: 'orgA', invitedByUserId: 'viewerA', email: 'a@b.test', role: 'VIEWER' }, fake),
      /cannot invite/
    );
    // Cross-tenant: owner of B has no standing in A.
    await assert.rejects(
      access.createWorkspaceInvite({ organizationId: 'orgA', invitedByUserId: 'ownerB', email: 'a@b.test', role: 'VIEWER' }, fake),
      /not a member/
    );
  });

  it('revoke kills a pending invite immediately; re-issue supersedes old link', async () => {
    const fake = seedTwoTenants();
    const first = await access.createWorkspaceInvite(
      { organizationId: 'orgA', invitedByUserId: 'ownerA', email: 'hire@alpha.test', role: 'SETTER' }, fake);
    const second = await access.createWorkspaceInvite(
      { organizationId: 'orgA', invitedByUserId: 'ownerA', email: 'hire@alpha.test', role: 'SETTER' }, fake);
    await assert.rejects(
      access.acceptWorkspaceInvite(first.inviteToken, 'newHire', 'hire@alpha.test', fake),
      /expired/
    );
    const revoked = await access.revokeWorkspaceInvite(
      { organizationId: 'orgA', actorUserId: 'adminA', inviteId: second.invite.id }, fake);
    assert.equal(revoked.revoked, true);
    await assert.rejects(
      access.acceptWorkspaceInvite(second.inviteToken, 'newHire', 'hire@alpha.test', fake),
      /expired/
    );
    // Cross-tenant revoke resolves to not-found.
    await assert.rejects(
      access.revokeWorkspaceInvite({ organizationId: 'orgB', actorUserId: 'ownerB', inviteId: second.invite.id }, fake),
      /not found/
    );
  });

  it('accept never downgrades an existing member (owner stays owner)', async () => {
    const fake = seedTwoTenants();
    const { inviteToken } = await access.createWorkspaceInvite(
      { organizationId: 'orgA', invitedByUserId: 'adminA', email: 'owner@alpha.test', role: 'VIEWER' }, fake);
    const result = await access.acceptWorkspaceInvite(inviteToken, 'ownerA', 'owner@alpha.test', fake);
    assert.equal(result.member.role, 'OWNER');
  });

  it('seat limit enforced for new seat-consuming members, viewer exempt', async () => {
    const fake = seedTwoTenants();
    // orgA seat-consuming members: owner, admin, manager, 2 setters = 5 (viewer exempt)
    const setterInvite = await access.createWorkspaceInvite(
      { organizationId: 'orgA', invitedByUserId: 'ownerA', email: 'hire@alpha.test', role: 'SETTER' }, fake);
    await assert.rejects(
      access.acceptWorkspaceInvite(setterInvite.inviteToken, 'newHire', 'hire@alpha.test', fake, { maxInternalSeats: 5 }),
      /seat limit/
    );
    const viewerInvite = await access.createWorkspaceInvite(
      { organizationId: 'orgA', invitedByUserId: 'ownerA', email: 'hire@alpha.test', role: 'VIEWER' }, fake);
    const result = await access.acceptWorkspaceInvite(
      viewerInvite.inviteToken, 'newHire', 'hire@alpha.test', fake, { maxInternalSeats: 5 });
    assert.equal(result.member.role, 'VIEWER');
  });
});

// ---------------------------------------------------------------------------
describe('Slice G membership revoke / re-role / availability', () => {
  it('setter/viewer cannot remove anyone; admin cannot remove owner/admin', async () => {
    const fake = seedTwoTenants();
    await assert.rejects(
      membership.revokeMemberAccess({ organizationId: 'orgA', actorUserId: 'setterA', memberId: 'm-setterA2' }, fake),
      /cannot remove/
    );
    await assert.rejects(
      membership.revokeMemberAccess({ organizationId: 'orgA', actorUserId: 'viewerA', memberId: 'm-setterA' }, fake),
      /cannot remove/
    );
    await assert.rejects(
      membership.revokeMemberAccess({ organizationId: 'orgA', actorUserId: 'adminA', memberId: 'm-ownerA' }, fake),
      /cannot remove/
    );
    await assert.rejects(
      membership.revokeMemberAccess({ organizationId: 'orgA', actorUserId: 'ownerA', memberId: 'm-ownerA' }, fake),
      /cannot remove yourself/
    );
  });

  it('cross-tenant memberId is not found and removes nothing', async () => {
    const fake = seedTwoTenants();
    await assert.rejects(
      membership.revokeMemberAccess({ organizationId: 'orgA', actorUserId: 'ownerA', memberId: 'm-setterB' }, fake),
      /not found/
    );
    assert.ok(fake.organizationMember.rows.some((m) => m.id === 'm-setterB'));
  });

  it('revoke is immediate: membership gone, leads back to pool, audit written', async () => {
    const fake = seedTwoTenants();
    const result = await membership.revokeMemberAccess(
      { organizationId: 'orgA', actorUserId: 'adminA', memberId: 'm-setterA' }, fake);
    assert.equal(result.unassignedLeadCount, 1);
    assert.equal(fake.lead.rows.find((l) => l.id === 'leadA1').assignedUserId, null);
    assert.equal(fake.lead.rows.find((l) => l.id === 'leadB1').assignedUserId, 'setterB', 'other tenant untouched');
    await assert.rejects(
      membership.requireMembership('orgA', 'setterA', fake), /not a member/);
    assert.ok(fake.auditLog.rows.some((a) => a.action === 'TEAM_MEMBER_REMOVED' && a.organizationId === 'orgA'));
  });

  it('re-role respects ceilings and self-protection', async () => {
    const fake = seedTwoTenants();
    await assert.rejects(
      membership.changeMemberRole({ organizationId: 'orgA', actorUserId: 'managerA', memberId: 'm-setterA', newRole: 'ADMIN' }, fake),
      /cannot change/
    );
    await assert.rejects(
      membership.changeMemberRole({ organizationId: 'orgA', actorUserId: 'adminA', memberId: 'm-adminA', newRole: 'SETTER' }, fake),
      /own role/
    );
    const ok = await membership.changeMemberRole(
      { organizationId: 'orgA', actorUserId: 'ownerA', memberId: 'm-setterA', newRole: 'CLOSER' }, fake);
    assert.equal(ok.newRole, 'CLOSER');
  });

  it('availability: self or manager-of-setter only', async () => {
    const fake = seedTwoTenants();
    await membership.setMemberAvailability(
      { organizationId: 'orgA', actorUserId: 'setterA', memberId: 'm-setterA', isAvailable: false }, fake);
    await assert.rejects(
      membership.setMemberAvailability(
        { organizationId: 'orgA', actorUserId: 'setterA', memberId: 'm-setterA2', isAvailable: false }, fake),
      /cannot change/
    );
    await membership.setMemberAvailability(
      { organizationId: 'orgA', actorUserId: 'managerA', memberId: 'm-setterA2', isAvailable: false }, fake);
  });
});

// ---------------------------------------------------------------------------
describe('Slice G setter queue / shift / handover', () => {
  it('queue contains own + pool only, never other setters or tenants', async () => {
    const fake = seedTwoTenants();
    const { queue } = await setterSvc.getSetterQueue({ organizationId: 'orgA', userId: 'setterA' }, fake);
    assert.deepEqual(queue.mine.map((i) => i.leadId), ['leadA1']);
    assert.deepEqual(queue.pool.map((i) => i.leadId), ['leadA2']);
    assert.equal(queue.counts.overdue, 1);
    assert.equal(queue.nextUp.leadId, 'leadA1');
  });

  it('pure builder drops cross-tenant rows even when passed in', () => {
    const fake = seedTwoTenants();
    const q = queueLib.buildSetterQueue({
      organizationId: 'orgA',
      setterUserId: 'setterA',
      leads: fake.lead.rows,
      tasks: fake.followUpTask.rows,
      now: NOW,
    });
    const allIds = [...q.mine, ...q.pool].map((i) => i.leadId);
    assert.ok(!allIds.includes('leadB1'));
    assert.ok(!allIds.includes('leadA3'), "another setter's lead excluded");
  });

  it('viewer cannot work the queue; non-member denied', async () => {
    const fake = seedTwoTenants();
    await assert.rejects(
      setterSvc.getSetterQueue({ organizationId: 'orgA', userId: 'viewerA' }, fake),
      /cannot work the setter queue/
    );
    await assert.rejects(
      setterSvc.getSetterQueue({ organizationId: 'orgA', userId: 'setterB' }, fake),
      /not a member/
    );
  });

  it('shift end with open due work requires a handover note, creates tasks', async () => {
    const fake = seedTwoTenants();
    await setterSvc.startShift({ organizationId: 'orgA', userId: 'setterA' }, fake);
    await assert.rejects(
      setterSvc.endShiftWithHandover({ organizationId: 'orgA', userId: 'setterA' }, fake),
      /handover note/
    );
    const ended = await setterSvc.endShiftWithHandover({
      organizationId: 'orgA',
      userId: 'setterA',
      handoverNote: 'Adaeze asked for a callback tomorrow morning, price already sent.',
      toUserId: 'setterA2',
    }, fake);
    assert.equal(ended.handoverTaskCount, 1);
    assert.ok(fake.followUpTask.rows.some(
      (t) => t.actionType === 'HANDOVER' && t.leadId === 'leadA1' && t.organizationId === 'orgA'));
    assert.equal(
      fake.organizationMember.rows.find((m) => m.id === 'm-setterA').isAvailable, false);

    // Named recipient sees the pending handover; acknowledgement clears it.
    const view = await setterSvc.getSetterQueue({ organizationId: 'orgA', userId: 'setterA2' }, fake);
    assert.ok(view.shift.pendingHandover);
    assert.match(view.shift.pendingHandover.note, /Adaeze/);
    await setterSvc.acknowledgeHandover({ organizationId: 'orgA', userId: 'setterA2' }, fake);
    const after = await setterSvc.getSetterQueue({ organizationId: 'orgA', userId: 'setterA2' }, fake);
    assert.equal(after.shift.pendingHandover, null);
  });

  it('handover to a non-member of the tenant is refused', async () => {
    const fake = seedTwoTenants();
    await assert.rejects(
      setterSvc.endShiftWithHandover({
        organizationId: 'orgA', userId: 'setterA',
        handoverNote: 'Handing over to the other tenant setter.',
        toUserId: 'setterB',
      }, fake),
      /not a member/
    );
  });
});

// ---------------------------------------------------------------------------
describe('Slice G client digest', () => {
  it('scoreboard is tenant-filtered and carries no setter names', () => {
    const fake = seedTwoTenants();
    const digest = buildClientDigest({
      organizationId: 'orgA',
      leads: fake.lead.rows,
      deals: fake.deal.rows,
      appointments: fake.appointment.rows,
      tasks: fake.followUpTask.rows,
      now: NOW,
      periodDays: 7,
    });
    assert.equal(digest.scoreboard.dealsWon, 1);
    assert.equal(digest.scoreboard.revenueWonByCurrency.NGN, 250000);
    assert.equal(digest.blockers.waitingOnClient, 1);
    assert.equal(digest.blockers.unassignedOpenLeads, 1);
    const serialized = JSON.stringify(digest);
    assert.ok(!serialized.includes('Setter A'), 'no individual setter names');
    assert.ok(!serialized.includes('Beta'), 'no other-tenant data');
    assert.ok(digest.nextActions.every((a) => a.ownerRole === 'SETTER' || a.ownerRole === 'UNASSIGNED'));
  });

  it('viewer may read the digest (audited); setter may not', async () => {
    const fake = seedTwoTenants();
    const digest = await digestSvc.getClientDigest({ organizationId: 'orgA', userId: 'viewerA' }, fake);
    assert.equal(digest.organizationId, 'orgA');
    assert.ok(fake.auditLog.rows.some((a) => a.action === 'CLIENT_DIGEST_VIEWED'));
    await assert.rejects(
      digestSvc.getClientDigest({ organizationId: 'orgA', userId: 'setterA' }, fake),
      /cannot view the client digest/
    );
    await assert.rejects(
      digestSvc.getClientDigest({ organizationId: 'orgA', userId: 'ownerB' }, fake),
      /not a member/
    );
  });
});

// ---------------------------------------------------------------------------
describe('Slice G notifications digest', () => {
  const events = [
    { kind: 'LEAD_OVERDUE', organizationId: 'orgA', subjectUserId: 'setterA', title: 'Adaeze overdue', at: NOW, dedupeKey: 'leadA1' },
    { kind: 'LEAD_OVERDUE', organizationId: 'orgA', subjectUserId: 'setterA2', title: 'Chidi overdue', at: NOW, dedupeKey: 'leadA3' },
    { kind: 'BILLING', organizationId: 'orgA', title: 'Payment failed', at: NOW },
    { kind: 'INTEGRATION_TOKEN', organizationId: 'orgA', title: 'WhatsApp token expiring', at: NOW },
    { kind: 'DATA_EXPORT', organizationId: 'orgA', title: 'Export downloaded', at: NOW },
    { kind: 'DEAL_WON', organizationId: 'orgA', title: 'Deal won', at: NOW },
    { kind: 'LEAD_OVERDUE', organizationId: 'orgB', subjectUserId: 'setterB', title: 'Beta overdue', at: NOW },
  ];

  it('setter digest: own queue only, never billing/token/export/other tenant', () => {
    const digest = notif.buildNotificationsDigest({
      organizationId: 'orgA', recipientRole: 'SETTER', recipientUserId: 'setterA', events, now: NOW,
    });
    const titles = Object.values(digest.buckets).flat().map((i) => i.title);
    assert.deepEqual(titles, ['Adaeze overdue']);
    assert.ok(digest.suppressedEvents >= 5);
  });

  it('viewer digest: outcomes only', () => {
    const digest = notif.buildNotificationsDigest({
      organizationId: 'orgA', recipientRole: 'VIEWER', recipientUserId: 'viewerA', events, now: NOW,
    });
    const titles = Object.values(digest.buckets).flat().map((i) => i.title);
    assert.deepEqual(titles, ['Deal won']);
  });

  it('owner digest includes billing/token/export; dedupe + quiet hours work', () => {
    const digest = notif.buildNotificationsDigest({
      organizationId: 'orgA', recipientRole: 'OWNER', recipientUserId: 'ownerA',
      events: [...events, events[5]], now: NOW,
    });
    const titles = Object.values(digest.buckets).flat().map((i) => i.title);
    assert.ok(titles.includes('Payment failed'));
    assert.ok(titles.includes('WhatsApp token expiring'));
    const text = notif.renderNotificationsDigestText(digest);
    assert.match(text, /Needs attention now|For your information/);
    assert.equal(notif.shouldSendDigestNow({ localHour: 23, hasUrgent: false }), false);
    assert.equal(notif.shouldSendDigestNow({ localHour: 23, hasUrgent: true, urgentBypassesQuietHours: true }), true);
    assert.equal(notif.shouldSendDigestNow({ localHour: 9, hasUrgent: false }), true);
  });
});

// ---------------------------------------------------------------------------
describe('Slice G ownership export builder', () => {
  it('strips credentials and other-tenant rows, states ownership', () => {
    const payload = buildOwnershipExport({
      organization: {
        id: 'orgA', name: 'Alpha Clinic', slug: 'alpha', status: 'APPROVED',
        plan: 'GROWTH', whatsappAccessToken: 'SECRET_WA', metaAccessToken: 'SECRET_META',
      },
      exportedBy: { userId: 'ownerA', role: 'OWNER' },
      members: [
        { id: 'm1', organizationId: 'orgA', userId: 'ownerA', role: 'OWNER', email: 'owner@alpha.test', passwordHash: 'HASH' },
        { id: 'm2', organizationId: 'orgB', userId: 'ownerB', role: 'OWNER', email: 'owner@beta.test' },
      ],
      leads: [
        { id: 'leadA1', organizationId: 'orgA', name: 'Adaeze' },
        { id: 'leadB1', organizationId: 'orgB', name: 'Beta Lead' },
      ],
      deals: [], appointments: [], followUpTasks: [], auditLogs: [],
      truncated: { leads: false },
      now: NOW,
    });
    const serialized = JSON.stringify(payload);
    assert.ok(!serialized.includes('SECRET_WA'));
    assert.ok(!serialized.includes('SECRET_META'));
    assert.ok(!serialized.includes('HASH'));
    assert.ok(!serialized.includes('Beta'));
    assert.equal(payload.counts.leads, 1);
    assert.equal(payload.ownership.owners.length, 1);
    assert.deepEqual(stripSecrets({ token: 'x', keep: 1 }), { keep: 1 });
  });
});

// ---------------------------------------------------------------------------
describe('Slice G static guards on wired surfaces', () => {
  const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

  it('teamActions re-reads membership and uses rank ceilings', () => {
    const content = read('src/app/(saas)/actions/teamActions.ts');
    assert.match(content, /requireMembership\(organizationId, userId\)/);
    assert.match(content, /canAssignRole/);
    assert.match(content, /revokeMemberAccess/);
    assert.ok(!content.includes("'acme-corp'"), 'demo workspace must not hold platform approval power');
  });

  it('export route is owner/admin (data:export), org-scoped, never selects tokens', () => {
    const content = read('src/app/api/privacy/export/route.ts');
    assert.match(content, /data:export/);
    assert.match(content, /where: \{ id: leadId, organizationId \}/);
    assert.ok(!/select: \{[^}]*whatsappAccessToken: true/.test(content));
    assert.ok(!content.includes('take: 200'), 'no silent 200-row truncation');
  });

  it('digest and queue routes exist and delegate to membership-checked services', () => {
    assert.match(read('src/app/api/workspace/digest/route.ts'), /getClientDigest/);
    const queueRoute = read('src/app/api/workspace/queue/route.ts');
    assert.match(queueRoute, /getSetterQueue/);
    assert.match(queueRoute, /endShiftWithHandover/);
  });
});
