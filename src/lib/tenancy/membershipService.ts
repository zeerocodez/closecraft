/**
 * Tenant membership administration — revoke, re-role, availability.
 *
 * Security contract for every function here:
 *  - The actor's membership is re-read from the database on every call.
 *    A JWT organisation claim is never sufficient: the moment a membership
 *    row is deleted, these paths (and every other membership-checking
 *    path) deny the removed user immediately.
 *  - Every query is scoped by organizationId. A memberId from another
 *    tenant resolves to "not found", leaking nothing.
 *  - Rank ceilings from roles.ts apply: nobody manages an equal-or-higher
 *    rank, nobody grants a role above their ceiling, the last OWNER
 *    cannot be removed or demoted here, and self-removal/self-re-role
 *    through the admin path is refused.
 *  - Every consequential change writes an AuditLog row in the tenant.
 *
 * The database client is injectable so tenant-isolation tests can drive
 * these functions against an in-memory fake with two tenants.
 */
import { db } from '@/lib/db';
import {
  canAssignRole,
  canManageMember,
  consumesInternalSeat,
  normalizeTenantRole,
  TenantRole,
} from './roles';

export type TenancyDbClient = typeof db;

export async function requireMembership(
  organizationId: string,
  userId: string,
  client: TenancyDbClient = db
) {
  const member = await client.organizationMember.findFirst({
    where: { organizationId, userId },
  });
  if (!member) {
    throw new Error('Access denied: you are not a member of this workspace.');
  }
  return member;
}

export async function writeTenantAudit(
  client: TenancyDbClient,
  params: {
    organizationId: string;
    actorId: string;
    actorRole?: string | null;
    action: string;
    resourceType: string;
    resourceId: string;
    reason?: string | null;
    metadata?: Record<string, unknown>;
    leadId?: string | null;
  }
) {
  return client.auditLog.create({
    data: {
      organizationId: params.organizationId,
      actorId: params.actorId,
      actorType: 'USER',
      actorRole: params.actorRole ?? null,
      action: params.action,
      resourceType: params.resourceType,
      resourceId: params.resourceId,
      reason: params.reason ?? null,
      metadata: params.metadata ? JSON.stringify(params.metadata) : null,
      leadId: params.leadId ?? null,
    },
  });
}

const SEAT_EXEMPT_ROLES = ['VIEWER', 'READ_ONLY_REVIEWER', 'EXTERNAL_PROFESSIONAL'];

export async function countSeatConsumingMembers(
  organizationId: string,
  client: TenancyDbClient = db
): Promise<number> {
  return client.organizationMember.count({
    where: {
      organizationId,
      role: { notIn: SEAT_EXEMPT_ROLES },
    },
  });
}

export async function assertSeatAvailable(params: {
  organizationId: string;
  role: string;
  maxInternalSeats?: number | null;
  client?: TenancyDbClient;
}) {
  if (!consumesInternalSeat(params.role)) return;
  if (params.maxInternalSeats === undefined || params.maxInternalSeats === null) return;
  const used = await countSeatConsumingMembers(
    params.organizationId,
    params.client ?? db
  );
  if (used >= params.maxInternalSeats) {
    throw new Error(
      `Workspace seat limit reached (${used}/${params.maxInternalSeats} internal seats in use). Upgrade the plan in Billing to add more team members.`
    );
  }
}

/**
 * Immediately revokes a member's access to this workspace: the membership
 * row is deleted (so the next membership check anywhere denies them) and
 * their assigned leads return to the open pool instead of dying with them.
 */
export async function revokeMemberAccess(
  params: { organizationId: string; actorUserId: string; memberId: string },
  client: TenancyDbClient = db
) {
  const actor = await requireMembership(params.organizationId, params.actorUserId, client);

  const target = await client.organizationMember.findFirst({
    where: { id: params.memberId, organizationId: params.organizationId },
    include: { user: { select: { id: true, email: true, name: true } } },
  });
  if (!target) throw new Error('Team member not found in this workspace.');

  if (target.userId === params.actorUserId) {
    throw new Error('You cannot remove yourself through team management.');
  }
  if (!canManageMember(actor.role, target.role)) {
    throw new Error(
      'Your role cannot remove this member. Only the owner can remove admins, and nobody can remove the owner here.'
    );
  }
  if (normalizeTenantRole(target.role) === 'OWNER') {
    const owners = await client.organizationMember.count({
      where: { organizationId: params.organizationId, role: 'OWNER' },
    });
    if (owners <= 1) throw new Error('The last workspace owner cannot be removed.');
  }

  await client.organizationMember.delete({ where: { id: target.id } });

  const unassigned = await client.lead.updateMany({
    where: {
      organizationId: params.organizationId,
      assignedUserId: target.userId,
    },
    data: { assignedUserId: null, assignedRole: null, claimedAt: null },
  });

  await writeTenantAudit(client, {
    organizationId: params.organizationId,
    actorId: params.actorUserId,
    actorRole: actor.role,
    action: 'TEAM_MEMBER_REMOVED',
    resourceType: 'ORGANIZATION_MEMBER',
    resourceId: target.id,
    metadata: {
      removedUserId: target.userId,
      removedEmail: target.user?.email ?? null,
      removedRole: target.role,
      unassignedLeadCount: unassigned.count,
    },
  });

  return {
    removedUserId: target.userId,
    removedRole: target.role,
    unassignedLeadCount: unassigned.count,
  };
}

export async function changeMemberRole(
  params: {
    organizationId: string;
    actorUserId: string;
    memberId: string;
    newRole: string;
    maxInternalSeats?: number | null;
  },
  client: TenancyDbClient = db
) {
  const actor = await requireMembership(params.organizationId, params.actorUserId, client);
  const newRole = normalizeTenantRole(params.newRole);
  if (!newRole) throw new Error('Unknown workspace role.');

  const target = await client.organizationMember.findFirst({
    where: { id: params.memberId, organizationId: params.organizationId },
  });
  if (!target) throw new Error('Team member not found in this workspace.');
  if (target.userId === params.actorUserId) {
    throw new Error('You cannot change your own role.');
  }
  if (!canManageMember(actor.role, target.role)) {
    throw new Error('Your role cannot change this member\u2019s role.');
  }
  if (!canAssignRole(actor.role, newRole)) {
    throw new Error(
      `Your role cannot grant ${newRole}. Only the workspace owner can grant OWNER or ADMIN.`
    );
  }
  if (normalizeTenantRole(target.role) === 'OWNER' && newRole !== 'OWNER') {
    const owners = await client.organizationMember.count({
      where: { organizationId: params.organizationId, role: 'OWNER' },
    });
    if (owners <= 1) throw new Error('The last workspace owner cannot be demoted.');
  }
  if (!consumesInternalSeat(target.role) && consumesInternalSeat(newRole)) {
    await assertSeatAvailable({
      organizationId: params.organizationId,
      role: newRole,
      maxInternalSeats: params.maxInternalSeats,
      client,
    });
  }

  const updated = await client.organizationMember.update({
    where: { id: target.id },
    data: { role: newRole },
  });

  await writeTenantAudit(client, {
    organizationId: params.organizationId,
    actorId: params.actorUserId,
    actorRole: actor.role,
    action: 'TEAM_MEMBER_ROLE_CHANGED',
    resourceType: 'ORGANIZATION_MEMBER',
    resourceId: target.id,
    metadata: { targetUserId: target.userId, oldRole: target.role, newRole },
  });

  return { memberId: updated.id, oldRole: target.role, newRole: newRole as TenantRole };
}

/**
 * Availability is a shift signal. A member may toggle themselves; a
 * manager/admin/owner may toggle members below their rank. Nobody else.
 */
export async function setMemberAvailability(
  params: {
    organizationId: string;
    actorUserId: string;
    memberId: string;
    isAvailable: boolean;
  },
  client: TenancyDbClient = db
) {
  const actor = await requireMembership(params.organizationId, params.actorUserId, client);
  const target = await client.organizationMember.findFirst({
    where: { id: params.memberId, organizationId: params.organizationId },
  });
  if (!target) throw new Error('Team member not found in this workspace.');

  const isSelf = target.userId === params.actorUserId;
  // Availability is shift operations, not access: a manager may mark
  // front-line members away. Granting/revoking access stays admin-only.
  const managerShiftOps =
    normalizeTenantRole(actor.role) === 'MANAGER' &&
    ['SETTER', 'CLOSER', 'MEMBER'].includes(normalizeTenantRole(target.role) || '');
  if (!isSelf && !managerShiftOps && !canManageMember(actor.role, target.role)) {
    throw new Error('Your role cannot change this member\u2019s availability.');
  }

  await client.organizationMember.update({
    where: { id: target.id },
    data: { isAvailable: params.isAvailable },
  });

  if (!isSelf) {
    await writeTenantAudit(client, {
      organizationId: params.organizationId,
      actorId: params.actorUserId,
      actorRole: actor.role,
      action: 'TEAM_MEMBER_AVAILABILITY_CHANGED',
      resourceType: 'ORGANIZATION_MEMBER',
      resourceId: target.id,
      metadata: { targetUserId: target.userId, isAvailable: params.isAvailable },
    });
  }

  return { memberId: target.id, isAvailable: params.isAvailable };
}
