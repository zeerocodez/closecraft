/**
 * Client visibility digest service: org-scoped fetch + pure aggregation.
 * Membership is re-read from the database; digest:view is required
 * (OWNER/ADMIN/MANAGER/MEMBER/VIEWER). Setters and closers use their
 * queue instead of the client scoreboard.
 */
import { db } from '@/lib/db';
import { normalizeTenantRole, tenantRoleHasPermission } from './roles';
import { buildClientDigest } from './clientDigest';
import {
  requireMembership,
  TenancyDbClient,
  writeTenantAudit,
} from './membershipService';

export async function getClientDigest(
  params: { organizationId: string; userId: string; periodDays?: number },
  client: TenancyDbClient = db
) {
  const member = await requireMembership(params.organizationId, params.userId, client);
  if (!tenantRoleHasPermission(member.role, 'digest:view')) {
    throw new Error('Access Denied: your role cannot view the client digest.');
  }

  const [leads, deals, appointments, tasks] = await Promise.all([
    client.lead.findMany({
      where: { organizationId: params.organizationId, isArchived: false },
      select: {
        id: true,
        organizationId: true,
        name: true,
        status: true,
        source: true,
        assignedUserId: true,
        assignedRole: true,
        nextAction: true,
        nextActionDueAt: true,
        blockerStatus: true,
        isArchived: true,
        createdAt: true,
        updatedAt: true,
      },
      take: 2000,
    }),
    client.deal.findMany({
      where: { organizationId: params.organizationId },
      select: {
        id: true,
        organizationId: true,
        stage: true,
        amount: true,
        currency: true,
        closedAt: true,
        createdAt: true,
      },
      take: 2000,
    }),
    client.appointment.findMany({
      where: { organizationId: params.organizationId },
      select: {
        id: true,
        organizationId: true,
        status: true,
        scheduledAt: true,
        createdAt: true,
      },
      take: 2000,
    }),
    client.followUpTask.findMany({
      where: { organizationId: params.organizationId, status: 'PENDING' },
      select: {
        id: true,
        organizationId: true,
        leadId: true,
        actionType: true,
        scheduledFor: true,
        status: true,
      },
      take: 2000,
    }),
  ]);

  const digest = buildClientDigest({
    organizationId: params.organizationId,
    leads,
    deals,
    appointments,
    tasks,
    periodDays: params.periodDays,
  });

  // Viewer access is client-facing visibility; record it in the tenant
  // audit trail so the owner can see who viewed the scoreboard.
  if (normalizeTenantRole(member.role) === 'VIEWER') {
    await writeTenantAudit(client, {
      organizationId: params.organizationId,
      actorId: params.userId,
      actorRole: member.role,
      action: 'CLIENT_DIGEST_VIEWED',
      resourceType: 'ORGANIZATION',
      resourceId: params.organizationId,
      metadata: { periodDays: digest.periodDays },
    });
  }

  return digest;
}
