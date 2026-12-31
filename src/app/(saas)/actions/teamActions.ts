'use server'

import { db } from "@/lib/db";
import { auth } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import {
  canAssignRole,
  canManageMember,
  normalizeTenantRole,
  tenantRoleHasPermission,
} from "@/lib/tenancy/roles";
import { normalizeInviteEmail } from "@/lib/tenancy/invites";
import { secureTempPassword } from "@/lib/apiGuard";
import {
  assertSeatAvailable,
  changeMemberRole,
  requireMembership,
  revokeMemberAccess,
  setMemberAvailability,
  writeTenantAudit,
} from "@/lib/tenancy/membershipService";
import {
  createWorkspaceInvite,
  revokeWorkspaceInvite,
} from "@/lib/auth/accessService";

/**
 * Team administration (Slice G hardening).
 *
 * Every action re-reads the caller's membership from the database — the
 * JWT organisation claim alone never authorises anything, so a removed
 * member is denied on their very next call. Rank ceilings apply: only
 * the OWNER grants OWNER/ADMIN, managers grant front-line roles only,
 * setters/viewers administer nobody. Consequential changes are audited.
 */

async function requireSessionOrg() {
  const session = await auth();
  const organizationId = (session as any)?.organizationId;
  const userId = session?.user?.id;
  if (!organizationId || !userId) throw new Error("Unauthorized");
  return { session, organizationId: organizationId as string, userId: userId as string };
}

export async function setOrganizationStatus(targetOrgId: string, newStatus: 'APPROVED' | 'PENDING' | 'SUSPENDED') {
  const { organizationId, userId } = await requireSessionOrg();

  // Platform approval is an operator power held by the CloseCraft
  // workspace's own owner/admin — not by demo/sample workspaces.
  const callerOrg = await db.organization.findUnique({
    where: { id: organizationId },
    select: { slug: true }
  });
  const callerMember = await requireMembership(organizationId, userId);
  const callerRole = normalizeTenantRole(callerMember.role);

  if (
    callerOrg?.slug !== 'zeerocodes' ||
    (callerRole !== 'OWNER' && callerRole !== 'ADMIN')
  ) {
    throw new Error("Forbidden: platform operator privileges required to manage organization approval status.");
  }

  const updated = await db.organization.update({
    where: { id: targetOrgId },
    data: { status: newStatus }
  });

  await writeTenantAudit(db, {
    organizationId: targetOrgId,
    actorId: userId,
    actorRole: callerMember.role,
    action: 'ORGANIZATION_STATUS_CHANGED',
    resourceType: 'ORGANIZATION',
    resourceId: targetOrgId,
    metadata: { newStatus, viaOrganizationId: organizationId },
  });

  revalidatePath('/dashboard');
  revalidatePath('/settings');
  return { success: true, organization: updated };
}

export async function addTenantTeamMember(data: { name: string; email: string; role: 'SETTER' | 'CLOSER' | 'ADMIN' | 'MANAGER' | 'MEMBER' | 'VIEWER' }) {
  const { organizationId, userId } = await requireSessionOrg();
  const caller = await requireMembership(organizationId, userId);

  const role = normalizeTenantRole(data.role);
  if (!role || !tenantRoleHasPermission(caller.role, 'team:invite') || !canAssignRole(caller.role, role)) {
    throw new Error(
      `Your role cannot add a ${data.role}. Only the workspace owner can grant ADMIN, and setters/viewers cannot add members.`
    );
  }

  const cleanEmail = normalizeInviteEmail(data.email);
  if (!cleanEmail) throw new Error("A valid email address is required.");
  const cleanName = data.name.trim() || cleanEmail.split('@')[0];

  let user = await db.user.findUnique({
    where: { email: cleanEmail }
  });

  if (!user) {
    const bcrypt = await import('bcryptjs');
    const tempHash = await bcrypt.default.hash(secureTempPassword(), 10);
    user = await db.user.create({
      data: {
        email: cleanEmail,
        name: cleanName,
        passwordHash: tempHash,
      }
    });
  }

  const existingMembership = await db.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId: user.id,
        organizationId
      }
    }
  });

  if (existingMembership) {
    // Re-adding an existing member is a role change, with the same rank
    // guards — never a silent overwrite (e.g. manager promoting self).
    if (existingMembership.userId === userId) {
      throw new Error("You cannot change your own role.");
    }
    if (!canManageMember(caller.role, existingMembership.role)) {
      throw new Error("Your role cannot change this member's role.");
    }
    const { getOrCreateWorkspaceSubscription } = await import('@/lib/payments/subscription');
    const sub = await getOrCreateWorkspaceSubscription(organizationId);
    await changeMemberRole({
      organizationId,
      actorUserId: userId,
      memberId: existingMembership.id,
      newRole: role,
      maxInternalSeats: sub.maxInternalSeats,
    });
    await db.organizationMember.update({
      where: { id: existingMembership.id },
      data: { isAvailable: true }
    });
  } else {
    const { getOrCreateWorkspaceSubscription } = await import('@/lib/payments/subscription');
    const sub = await getOrCreateWorkspaceSubscription(organizationId);
    await assertSeatAvailable({
      organizationId,
      role,
      maxInternalSeats: sub.maxInternalSeats,
    });

    const member = await db.organizationMember.create({
      data: {
        userId: user.id,
        organizationId,
        role,
        isAvailable: true,
      }
    });

    await writeTenantAudit(db, {
      organizationId,
      actorId: userId,
      actorRole: caller.role,
      action: 'TEAM_MEMBER_ADDED',
      resourceType: 'ORGANIZATION_MEMBER',
      resourceId: member.id,
      metadata: { addedUserId: user.id, email: cleanEmail, role },
    });
  }

  await db.auditLog.create({
    data: {
      organizationId, actorId: userId, actorType: 'USER',
      actorRole: caller?.role, action: 'TEAM_MEMBER_ADDED_OR_ROLE_CHANGED',
      resourceType: 'ORGANIZATION_MEMBER', resourceId: user.id,
      metadata: JSON.stringify({ email: cleanEmail, role: data.role }),
    },
  }).catch(() => null);
  revalidatePath('/team');
  revalidatePath('/settings');
  revalidatePath('/leads');
  return { success: true };
}

/** Invite-by-link path (preferred over direct add): expiring, revocable. */
export async function inviteTenantTeamMember(data: { email: string; role: string; expiresInDays?: number }) {
  const { organizationId, userId } = await requireSessionOrg();
  const { invite, invitePath } = await createWorkspaceInvite({
    organizationId,
    invitedByUserId: userId,
    email: data.email,
    role: data.role as any,
    expiresInDays: data.expiresInDays,
  });
  revalidatePath('/team');
  revalidatePath('/settings');
  return {
    success: true,
    inviteId: invite.id,
    email: invite.email,
    role: invite.role,
    expiresAt: invite.expiresAt,
    invitePath,
  };
}

export async function revokeTenantTeamInvite(inviteId: string) {
  const { organizationId, userId } = await requireSessionOrg();
  const result = await revokeWorkspaceInvite({
    organizationId,
    actorUserId: userId,
    inviteId,
  });
  revalidatePath('/team');
  revalidatePath('/settings');
  return { success: true, ...result };
}

export async function changeTenantMemberRole(memberId: string, newRole: string) {
  const { organizationId, userId } = await requireSessionOrg();
  const { getOrCreateWorkspaceSubscription } = await import('@/lib/payments/subscription');
  const sub = await getOrCreateWorkspaceSubscription(organizationId);
  const result = await changeMemberRole({
    organizationId,
    actorUserId: userId,
    memberId,
    newRole,
    maxInternalSeats: sub.maxInternalSeats,
  });
  revalidatePath('/team');
  revalidatePath('/settings');
  return { success: true, ...result };
}

export async function removeTenantTeamMember(memberId: string) {
  const { organizationId, userId } = await requireSessionOrg();
  const result = await revokeMemberAccess({
    organizationId,
    actorUserId: userId,
    memberId,
  });

  revalidatePath('/team');
  revalidatePath('/settings');
  revalidatePath('/leads');
  return { success: true, ...result };
}

export async function toggleMemberAvailability(memberId: string, isAvailable: boolean) {
  const { organizationId, userId } = await requireSessionOrg();
  const result = await setMemberAvailability({
    organizationId,
    actorUserId: userId,
    memberId,
    isAvailable,
  });

  revalidatePath('/team');
  revalidatePath('/leads');
  return { success: true, ...result };
}

export async function updateTenantRoutingMode(mode: 'OPEN_POOL' | 'ROUND_ROBIN' | 'OWNER_MANUAL') {
  const { organizationId, userId } = await requireSessionOrg();
  const caller = await requireMembership(organizationId, userId);
  if (!tenantRoleHasPermission(caller.role, 'queue:manage')) {
    throw new Error("Only organization owners, admins and managers can update lead distribution");
  }

  await db.organization.update({
    where: { id: organizationId },
    data: { leadRoutingMode: mode }
  });

  await writeTenantAudit(db, {
    organizationId,
    actorId: userId,
    actorRole: caller.role,
    action: 'LEAD_ROUTING_MODE_CHANGED',
    resourceType: 'ORGANIZATION',
    resourceId: organizationId,
    metadata: { mode },
  });

  revalidatePath('/team');
  revalidatePath('/settings');
  revalidatePath('/leads');
  return { success: true };
}

export async function updateOrganizationIdentity(name: string, whatsappNumber: string) {
  const { organizationId, userId } = await requireSessionOrg();

  const member = await requireMembership(organizationId, userId);
  const role = normalizeTenantRole(member.role);
  if (role !== 'OWNER' && role !== 'ADMIN') {
    throw new Error("Only workspace owners and administrators can update workspace identity.");
  }

  const cleanName = name.trim();
  if (!cleanName) throw new Error("Organization name cannot be empty.");

  const { normalizeWhatsAppNumber } = await import('@/lib/whatsapp');
  const cleanWhatsApp = normalizeWhatsAppNumber(whatsappNumber);
  if (whatsappNumber.trim() && !cleanWhatsApp) {
    throw new Error("Invalid WhatsApp phone number format.");
  }

  const updatedOrg = await db.organization.update({
    where: { id: organizationId },
    data: {
      name: cleanName,
      whatsappNumber: cleanWhatsApp,
    }
  });

  await writeTenantAudit(db, {
    organizationId,
    actorId: userId,
    actorRole: member.role,
    action: 'ORGANIZATION_IDENTITY_CHANGED',
    resourceType: 'ORGANIZATION',
    resourceId: organizationId,
    metadata: { name: cleanName },
  });

  revalidatePath('/settings');
  revalidatePath('/today');
  revalidatePath('/leads');
  revalidatePath('/dashboard');

  return { success: true, organization: updatedOrg };
}
