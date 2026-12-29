import { db } from '@/lib/db';
import { WorkspaceRole } from '@/lib/permissions/matrix';
import {
  normalizeTenantRole,
  roleRank,
  tenantRoleHasPermission,
  canAssignRole,
} from '@/lib/tenancy/roles';
import {
  generateInviteToken,
  hashInviteToken,
  inviteEmailMatches,
  inviteState,
  inviteTokenLookupCandidates,
  validateInviteInput,
} from '@/lib/tenancy/invites';
import {
  assertSeatAvailable,
  requireMembership,
  TenancyDbClient,
  writeTenantAudit,
} from '@/lib/tenancy/membershipService';

/**
 * Grants time-bounded, audited emergency operator support access to a client workspace.
 * Requires an explicit stated reason and duration.
 */
export async function grantEmergencySupportAccess(params: {
  organizationId: string;
  operatorUserId: string;
  reason: string;
  durationHours?: number;
}) {
  if (!params.reason || params.reason.trim().length < 10) {
    throw new Error('An explicit, detailed reason (min 10 characters) is required for emergency support access.');
  }

  // Operator verification
  const operator = await db.user.findUnique({
    where: { id: params.operatorUserId },
    select: { id: true, role: true, email: true }
  });

  const isOperator = operator?.role === 'OPERATOR' || operator?.role === 'SUPER_ADMIN' || operator?.role === 'PLATFORM_ADMIN';
  if (!isOperator) {
    throw new Error('Access Denied: Only platform operators or administrators can request emergency support access.');
  }

  const duration = Math.min(24, Math.max(1, params.durationHours || 2)); // 1 to 24 hours max
  const expiresAt = new Date(Date.now() + duration * 3600000);

  const emergency = await db.emergencySupportAccess.create({
    data: {
      organizationId: params.organizationId,
      operatorUserId: params.operatorUserId,
      reason: params.reason.trim(),
      expiresAt,
      active: true,
    }
  });

  // Audit log entry
  await db.auditLog.create({
    data: {
      organizationId: params.organizationId,
      actorId: params.operatorUserId,
      actorType: 'USER',
      actorRole: operator.role,
      action: 'EMERGENCY_ACCESS_GRANTED',
      resourceType: 'ORGANIZATION',
      resourceId: params.organizationId,
      reason: params.reason.trim(),
      metadata: JSON.stringify({ emergencyAccessId: emergency.id, expiresAt }),
    }
  });

  return emergency;
}

/**
 * Immediately revokes an emergency support session.
 */
export async function revokeEmergencySupportAccess(accessId: string, revokedByUserId: string) {
  const session = await db.emergencySupportAccess.findUnique({
    where: { id: accessId }
  });

  if (!session) throw new Error('Emergency support session not found');

  const updated = await db.emergencySupportAccess.update({
    where: { id: accessId },
    data: {
      active: false,
      revokedAt: new Date(),
    }
  });

  await db.auditLog.create({
    data: {
      organizationId: session.organizationId,
      actorId: revokedByUserId,
      actorType: 'USER',
      action: 'EMERGENCY_ACCESS_REVOKED',
      resourceType: 'EMERGENCY_ACCESS',
      resourceId: accessId,
      reason: 'Revoked by operator/administrator',
    }
  });

  return updated;
}

/**
 * Issues an expiring workspace invite.
 *
 * Hardening (Slice G):
 *  - actor membership + team:invite re-read from the database
 *  - role ceiling: only OWNER grants OWNER/ADMIN (see tenancy/roles.ts)
 *  - email validated, expiry clamped to 1-14 days
 *  - only the SHA-256 hash of the token is stored; the raw token is
 *    returned once for the invite link
 *  - issuing a new invite supersedes any pending invite for the same
 *    email in this workspace, so old links die immediately
 */
export async function createWorkspaceInvite(
  params: {
    organizationId: string;
    invitedByUserId: string;
    email: string;
    role: WorkspaceRole;
    expiresInDays?: number;
  },
  client: TenancyDbClient = db
) {
  const actor = await requireMembership(params.organizationId, params.invitedByUserId, client);
  if (!tenantRoleHasPermission(actor.role, 'team:invite')) {
    throw new Error('Access Denied: your role cannot invite team members.');
  }

  const validated = validateInviteInput({
    actorRole: actor.role,
    email: params.email,
    role: params.role,
    expiresInDays: params.expiresInDays,
  });

  // Supersede pending invites for the same person in this workspace.
  await client.workspaceInvite.updateMany({
    where: {
      organizationId: params.organizationId,
      email: validated.email,
      acceptedAt: null,
      expiresAt: { gt: new Date() },
    },
    data: { expiresAt: new Date() },
  });

  const rawToken = generateInviteToken();
  const invite = await client.workspaceInvite.create({
    data: {
      organizationId: params.organizationId,
      email: validated.email,
      role: validated.role,
      token: hashInviteToken(rawToken),
      invitedByUserId: params.invitedByUserId,
      expiresAt: validated.expiresAt,
    },
  });

  await writeTenantAudit(client, {
    organizationId: params.organizationId,
    actorId: params.invitedByUserId,
    actorRole: actor.role,
    action: 'WORKSPACE_INVITE_SENT',
    resourceType: 'INVITE',
    resourceId: invite.id,
    metadata: { email: validated.email, role: validated.role, expiresAt: validated.expiresAt },
  });

  return { invite, inviteToken: rawToken, invitePath: `/invite/${rawToken}` };
}

/**
 * Revokes a pending invite immediately (expires it now + audit row).
 * Org-scoped: an invite id from another tenant is "not found".
 */
export async function revokeWorkspaceInvite(
  params: { organizationId: string; actorUserId: string; inviteId: string },
  client: TenancyDbClient = db
) {
  const actor = await requireMembership(params.organizationId, params.actorUserId, client);
  if (!tenantRoleHasPermission(actor.role, 'team:invite')) {
    throw new Error('Access Denied: your role cannot manage invites.');
  }

  const invite = await client.workspaceInvite.findFirst({
    where: { id: params.inviteId, organizationId: params.organizationId },
  });
  if (!invite) throw new Error('Invite not found in this workspace.');
  if (!canAssignRole(actor.role, invite.role) && normalizeTenantRole(actor.role) !== 'OWNER') {
    throw new Error('Your role cannot revoke an invite for that role.');
  }
  if (invite.acceptedAt) throw new Error('This invitation has already been accepted.');

  const state = inviteState(invite);
  if (state === 'PENDING') {
    await client.workspaceInvite.update({
      where: { id: invite.id },
      data: { expiresAt: new Date() },
    });
    await writeTenantAudit(client, {
      organizationId: params.organizationId,
      actorId: params.actorUserId,
      actorRole: actor.role,
      action: 'WORKSPACE_INVITE_REVOKED',
      resourceType: 'INVITE',
      resourceId: invite.id,
      metadata: { email: invite.email, role: invite.role },
    });
  }

  return { inviteId: invite.id, revoked: state === 'PENDING', state };
}

/** Finds an invite by presented token (hashed lookup, legacy fallback). */
export async function findInviteByPresentedToken(
  presentedToken: string,
  client: TenancyDbClient = db
) {
  for (const candidate of inviteTokenLookupCandidates(presentedToken)) {
    const invite = await client.workspaceInvite.findUnique({
      where: { token: candidate },
      include: { organization: true },
    });
    if (invite) return invite;
  }
  return null;
}

/**
 * Accepts an expiring workspace invitation.
 *
 * Hardening (Slice G):
 *  - the accepting account's email must match the invited email
 *  - suspended workspaces cannot be joined
 *  - the invite is claimed with a conditional update inside a
 *    transaction, so two concurrent accepts cannot both enrol
 *  - an existing member is never downgraded by an invite (an invite
 *    issued to the owner cannot strip ownership); a genuine upgrade
 *    is applied and audited with old/new roles
 *  - seat limit enforced for new seat-consuming members when the
 *    caller supplies the plan's maxInternalSeats
 */
export async function acceptWorkspaceInvite(
  token: string,
  userId: string,
  accountEmail?: string | null,
  client: TenancyDbClient = db,
  options: { maxInternalSeats?: number | null } = {}
) {
  const invite = await findInviteByPresentedToken(token, client);
  if (!invite) throw new Error('Invalid invitation link');
  if (invite.acceptedAt) throw new Error('Invitation has already been accepted');
  if (inviteState(invite) === 'EXPIRED') throw new Error('Invitation link has expired or been revoked');
  if (invite.organization?.status === 'SUSPENDED') {
    throw new Error('This workspace is suspended and cannot accept new members.');
  }

  let email = accountEmail ?? null;
  if (!email) {
    const user = await client.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });
    email = user?.email ?? null;
  }
  if (!inviteEmailMatches(invite.email, email)) {
    throw new Error('This invitation was issued to a different email address.');
  }

  const inviteRole = normalizeTenantRole(invite.role);
  if (!inviteRole) throw new Error('Invitation carries an unknown role.');

  const existing = await client.organizationMember.findUnique({
    where: {
      userId_organizationId: { userId, organizationId: invite.organizationId },
    },
  });

  if (!existing) {
    await assertSeatAvailable({
      organizationId: invite.organizationId,
      role: inviteRole,
      maxInternalSeats: options.maxInternalSeats,
      client,
    });
  }

  const member = await client.$transaction(async (tx) => {
    // Conditional claim: exactly one concurrent accept wins.
    const claimed = await tx.workspaceInvite.updateMany({
      where: { id: invite.id, acceptedAt: null, expiresAt: { gt: new Date() } },
      data: { acceptedAt: new Date() },
    });
    if (claimed.count !== 1) {
      throw new Error('Invitation has already been accepted or revoked');
    }

    if (existing) {
      const existingRole = normalizeTenantRole(existing.role);
      const isUpgrade =
        existingRole !== null && roleRank(inviteRole) > roleRank(existingRole);
      if (!isUpgrade) return existing; // never downgrade via invite
      return tx.organizationMember.update({
        where: { id: existing.id },
        data: { role: inviteRole, isAvailable: true },
      });
    }

    return tx.organizationMember.create({
      data: {
        userId,
        organizationId: invite.organizationId,
        role: inviteRole,
        isAvailable: true,
      },
    });
  });

  await writeTenantAudit(client, {
    organizationId: invite.organizationId,
    actorId: userId,
    actorRole: member.role,
    action: 'WORKSPACE_INVITE_ACCEPTED',
    resourceType: 'ORGANIZATION_MEMBER',
    resourceId: member.id,
    metadata: {
      inviteId: invite.id,
      invitedRole: inviteRole,
      previousRole: existing?.role ?? null,
      resultingRole: member.role,
    },
  });

  return { member, organization: invite.organization };
}

/**
 * User Session Management & Revocation
 */
export async function registerUserSession(userId: string, sessionToken: string, ip?: string, userAgent?: string) {
  const expiresAt = new Date(Date.now() + 30 * 86400000); // 30 days
  return await db.userSession.upsert({
    where: { sessionToken },
    update: {
      ipAddress: ip,
      userAgent,
      revoked: false,
      expiresAt,
    },
    create: {
      userId,
      sessionToken,
      ipAddress: ip,
      userAgent,
      expiresAt,
    }
  });
}

export async function revokeUserSession(sessionToken: string) {
  return await db.userSession.update({
    where: { sessionToken },
    data: {
      revoked: true,
      revokedAt: new Date(),
    }
  });
}

export async function isSessionValid(sessionToken: string): Promise<boolean> {
  const session = await db.userSession.findUnique({
    where: { sessionToken }
  });
  if (!session) return true; // If not using session table tracking, allow NextAuth JWT
  return !session.revoked && session.expiresAt > new Date();
}
