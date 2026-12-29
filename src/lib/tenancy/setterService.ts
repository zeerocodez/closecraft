/**
 * Remote setter operations: queue, shifts, handover.
 *
 * Uses existing models only (Lead, FollowUpTask, AuditLog,
 * OrganizationMember.isAvailable). See queue.ts for the model and the
 * schema needs for the durable version.
 *
 * Every function re-reads membership, checks queue permissions, and
 * scopes every query by organizationId. VIEWERs cannot work a queue;
 * setters only ever see their own assigned leads plus the open pool.
 */
import { db } from '@/lib/db';
import { tenantRoleHasPermission } from './roles';
import {
  buildSetterQueue,
  deriveShiftState,
  SHIFT_ACTIONS,
  validateShiftEnd,
} from './queue';
import {
  requireMembership,
  TenancyDbClient,
  writeTenantAudit,
} from './membershipService';

async function requireQueueWorker(
  organizationId: string,
  userId: string,
  client: TenancyDbClient
) {
  const member = await requireMembership(organizationId, userId, client);
  if (!tenantRoleHasPermission(member.role, 'queue:work')) {
    throw new Error('Access Denied: your role cannot work the setter queue.');
  }
  return member;
}

export async function getSetterQueue(
  params: { organizationId: string; userId: string; poolLimit?: number },
  client: TenancyDbClient = db
) {
  const member = await requireQueueWorker(params.organizationId, params.userId, client);

  const [leads, tasks, shiftEvents] = await Promise.all([
    client.lead.findMany({
      where: {
        organizationId: params.organizationId,
        isArchived: false,
        status: { notIn: ['WON', 'LOST'] },
        OR: [{ assignedUserId: params.userId }, { assignedUserId: null }],
      },
      select: {
        id: true,
        organizationId: true,
        name: true,
        status: true,
        assignedUserId: true,
        assignedRole: true,
        nextAction: true,
        nextActionDueAt: true,
        buyingIntent: true,
        blockerStatus: true,
        isArchived: true,
        createdAt: true,
      },
      take: 500,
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
        reason: true,
      },
      take: 1000,
    }),
    client.auditLog.findMany({
      where: {
        organizationId: params.organizationId,
        action: {
          in: [
            SHIFT_ACTIONS.STARTED,
            SHIFT_ACTIONS.ENDED,
            SHIFT_ACTIONS.HANDOVER_CREATED,
            SHIFT_ACTIONS.HANDOVER_ACKNOWLEDGED,
          ],
        },
      },
      select: {
        action: true,
        actorId: true,
        organizationId: true,
        createdAt: true,
        metadata: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    }),
  ]);

  const queue = buildSetterQueue({
    organizationId: params.organizationId,
    setterUserId: params.userId,
    leads,
    tasks,
    poolLimit: params.poolLimit,
  });
  const shift = deriveShiftState({
    organizationId: params.organizationId,
    userId: params.userId,
    events: shiftEvents,
  });

  return { queue, shift, isAvailable: member.isAvailable, role: member.role };
}

export async function startShift(
  params: { organizationId: string; userId: string },
  client: TenancyDbClient = db
) {
  const member = await requireQueueWorker(params.organizationId, params.userId, client);
  await client.organizationMember.update({
    where: { id: member.id },
    data: { isAvailable: true },
  });
  await writeTenantAudit(client, {
    organizationId: params.organizationId,
    actorId: params.userId,
    actorRole: member.role,
    action: SHIFT_ACTIONS.STARTED,
    resourceType: 'ORGANIZATION_MEMBER',
    resourceId: member.id,
  });
  return { onShift: true, startedAt: new Date().toISOString() };
}

/**
 * Ends a shift. Open due work requires a handover note; the note becomes
 * a HANDOVER_CREATED audit event plus one HANDOVER FollowUpTask per open
 * due lead, so the next setter finds the work inside their queue.
 * Leads stay assigned to the outgoing setter until a manager or the
 * incoming setter reassigns them — handover is visibility, not a silent
 * reassignment.
 */
export async function endShiftWithHandover(
  params: {
    organizationId: string;
    userId: string;
    handoverNote?: string | null;
    toUserId?: string | null;
  },
  client: TenancyDbClient = db
) {
  const member = await requireQueueWorker(params.organizationId, params.userId, client);

  if (params.toUserId) {
    // The named recipient must belong to this tenant.
    await requireMembership(params.organizationId, params.toUserId, client);
  }

  const { queue } = await getSetterQueue(
    { organizationId: params.organizationId, userId: params.userId },
    client
  );
  const openDue = queue.mine.filter(
    (item) => item.urgency === 'OVERDUE' || item.urgency === 'DUE_NOW' || item.urgency === 'DUE_TODAY'
  );

  const validation = validateShiftEnd({
    openDueCount: openDue.length,
    handoverNote: params.handoverNote,
  });
  if (!validation.ok) throw new Error(validation.error);

  let handoverTaskCount = 0;
  if (validation.note && openDue.length > 0) {
    for (const item of openDue) {
      const existing = await client.followUpTask.findFirst({
        where: {
          organizationId: params.organizationId,
          leadId: item.leadId,
          actionType: 'HANDOVER',
          status: 'PENDING',
        },
        select: { id: true },
      });
      if (!existing) {
        await client.followUpTask.create({
          data: {
            organizationId: params.organizationId,
            leadId: item.leadId,
            actionType: 'HANDOVER',
            scheduledFor: new Date(),
            status: 'PENDING',
            reason: validation.note,
          },
        });
        handoverTaskCount += 1;
      }
    }
    await writeTenantAudit(client, {
      organizationId: params.organizationId,
      actorId: params.userId,
      actorRole: member.role,
      action: SHIFT_ACTIONS.HANDOVER_CREATED,
      resourceType: 'ORGANIZATION_MEMBER',
      resourceId: member.id,
      metadata: {
        note: validation.note,
        toUserId: params.toUserId ?? null,
        openLeadIds: openDue.map((i) => i.leadId),
        handoverTaskCount,
      },
    });
  }

  await client.organizationMember.update({
    where: { id: member.id },
    data: { isAvailable: false },
  });
  await writeTenantAudit(client, {
    organizationId: params.organizationId,
    actorId: params.userId,
    actorRole: member.role,
    action: SHIFT_ACTIONS.ENDED,
    resourceType: 'ORGANIZATION_MEMBER',
    resourceId: member.id,
    metadata: { openDueCount: openDue.length, handoverTaskCount },
  });

  return { onShift: false, openDueCount: openDue.length, handoverTaskCount };
}

/**
 * Incoming setter acknowledges the pending handover: audit event plus
 * cancelling HANDOVER tasks on leads now assigned to them (or unassigned).
 * Tasks on another setter's leads are left untouched.
 */
export async function acknowledgeHandover(
  params: { organizationId: string; userId: string },
  client: TenancyDbClient = db
) {
  const member = await requireQueueWorker(params.organizationId, params.userId, client);

  const handoverTasks = await client.followUpTask.findMany({
    where: {
      organizationId: params.organizationId,
      actionType: 'HANDOVER',
      status: 'PENDING',
    },
    select: { id: true, leadId: true },
    take: 500,
  });

  let acknowledgedTaskCount = 0;
  if (handoverTasks.length > 0) {
    const leads = await client.lead.findMany({
      where: {
        organizationId: params.organizationId,
        id: { in: handoverTasks.map((t) => t.leadId) },
        OR: [{ assignedUserId: params.userId }, { assignedUserId: null }],
      },
      select: { id: true },
    });
    const ownLeadIds = new Set(leads.map((l) => l.id));
    const taskIds = handoverTasks.filter((t) => ownLeadIds.has(t.leadId)).map((t) => t.id);
    if (taskIds.length > 0) {
      const cancelled = await client.followUpTask.updateMany({
        where: {
          id: { in: taskIds },
          organizationId: params.organizationId,
          status: 'PENDING',
        },
        data: { status: 'CANCELLED' },
      });
      acknowledgedTaskCount = cancelled.count;
    }
  }

  await writeTenantAudit(client, {
    organizationId: params.organizationId,
    actorId: params.userId,
    actorRole: member.role,
    action: SHIFT_ACTIONS.HANDOVER_ACKNOWLEDGED,
    resourceType: 'ORGANIZATION_MEMBER',
    resourceId: member.id,
    metadata: { acknowledgedTaskCount },
  });

  return { acknowledgedTaskCount };
}
