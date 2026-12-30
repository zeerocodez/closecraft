/**
 * Multi-team-member access to a tenant's WhatsApp engine (v1).
 *
 * One tenant, one own WABA/number — many named humans work the same
 * inbox safely:
 *  - roles: OWNER / ADMIN manage everything incl. billing, settings,
 *    tokens and team; MANAGER assigns/takes over; SETTER/CLOSER/MEMBER
 *    reply to conversations assigned to them (or claim unassigned);
 *    VIEWER (READ_ONLY_REVIEWER) is read-only.
 *  - collision prevention: a conversation's lead assignment is the
 *    lock, and the assigned person is the ONE responder. Sending to a
 *    lead assigned to someone else is refused for everyone — including
 *    owner/admin/manager — until they take over (audited), so two team
 *    members can never reply over each other and contradict themselves
 *    (Emmanuel, 30 Dec 2026). Claiming is an atomic conditional update
 *    so two setters cannot both win.
 *  - every claim/assign/release/takeover/send/note is audit-logged
 *    with actor + role (AuditLog), tenant-scoped.
 * No shared gateway: dispatch still uses the tenant's own connected
 * WhatsApp credentials (src/lib/whatsapp.ts), STOP/opt-out unchanged,
 * AI drafts, a named human sends.
 */

export type TeamRole =
  | 'OWNER' | 'ADMIN' | 'MANAGER' | 'SETTER' | 'CLOSER' | 'MEMBER' | 'VIEWER';

export function normalizeTeamRole(role: string | null | undefined): TeamRole | null {
  switch (String(role || '').toUpperCase()) {
    case 'OWNER': return 'OWNER';
    case 'ADMIN': return 'ADMIN';
    case 'MANAGER':
    case 'SALES_MANAGER': return 'MANAGER';
    case 'SETTER': return 'SETTER';
    case 'CLOSER': return 'CLOSER';
    case 'MEMBER':
    case 'INTERNAL_MEMBER':
    case 'EXTERNAL_PROFESSIONAL': return 'MEMBER';
    case 'VIEWER':
    case 'READ_ONLY_REVIEWER': return 'VIEWER';
    default: return null;
  }
}

export interface TeamPermissions {
  viewInbox: boolean;
  sendMessage: boolean;
  internalNote: boolean;
  claim: boolean;
  assignOthers: boolean;
  takeover: boolean;
  manageTeam: boolean;
  manageBillingSettingsTokens: boolean;
}

export function teamPermissions(role: string | null | undefined): TeamPermissions {
  const r = normalizeTeamRole(role);
  const none: TeamPermissions = {
    viewInbox: false, sendMessage: false, internalNote: false, claim: false,
    assignOthers: false, takeover: false, manageTeam: false,
    manageBillingSettingsTokens: false,
  };
  if (!r) return none;
  if (r === 'VIEWER') return { ...none, viewInbox: true };
  const base: TeamPermissions = {
    ...none, viewInbox: true, sendMessage: true, internalNote: true, claim: true,
  };
  if (r === 'MANAGER') return { ...base, assignOthers: true, takeover: true };
  if (r === 'OWNER' || r === 'ADMIN') {
    return {
      ...base, assignOthers: true, takeover: true, manageTeam: true,
      manageBillingSettingsTokens: true,
    };
  }
  return base; // SETTER / CLOSER / MEMBER
}

/** May this member send a customer message on this lead right now? */
export function canSendToLead(params: {
  role: string | null | undefined;
  userId: string;
  assignedUserId: string | null | undefined;
}): { allowed: boolean; reason?: string; autoClaim?: boolean } {
  const perms = teamPermissions(params.role);
  if (!perms.viewInbox) return { allowed: false, reason: 'Not a member of this workspace.' };
  if (!perms.sendMessage) return { allowed: false, reason: 'Viewers are read-only and cannot send messages.' };
  if (!params.assignedUserId) return { allowed: true, autoClaim: true };
  if (params.assignedUserId === params.userId) return { allowed: true };
  return {
    allowed: false,
    reason: perms.takeover
      ? 'Another team member is the responder on this conversation. Take over first — then you are the only person who can send, so replies never contradict each other.'
      : 'Another team member is the responder on this conversation, so only they can send. Ask them to release it, or an owner/admin/manager to reassign it to you.',
  };
}

type Db = any;

async function audit(db: Db, params: {
  organizationId: string; actorId: string; actorRole: string;
  action: string; leadId?: string; metadata?: Record<string, unknown>;
}) {
  await db.auditLog.create({
    data: {
      organizationId: params.organizationId,
      actorId: params.actorId,
      actorType: 'USER',
      actorRole: params.actorRole,
      action: params.action,
      resourceType: 'LEAD',
      resourceId: params.leadId || params.organizationId,
      leadId: params.leadId || null,
      metadata: params.metadata ? JSON.stringify(params.metadata) : null,
    },
  });
}

/**
 * Atomically claim an unassigned (or already-mine) lead. Two setters
 * racing: the conditional updateMany lets exactly one win.
 */
export async function claimLeadForTeam(db: Db, params: {
  organizationId: string; leadId: string; userId: string; role: string;
}): Promise<{ ok: boolean; error?: string; status?: number }> {
  const perms = teamPermissions(params.role);
  if (!perms.claim) return { ok: false, status: 403, error: 'Your role cannot claim conversations.' };
  const lead = await db.lead.findFirst({
    where: { id: params.leadId, organizationId: params.organizationId },
    select: { id: true, assignedUserId: true },
  });
  if (!lead) return { ok: false, status: 404, error: 'Conversation not found in this workspace.' };
  if (lead.assignedUserId === params.userId) return { ok: true };
  const won = await db.lead.updateMany({
    where: {
      id: params.leadId,
      organizationId: params.organizationId,
      assignedUserId: null,
    },
    data: {
      assignedUserId: params.userId,
      assignedRole: normalizeTeamRole(params.role) || 'MEMBER',
      claimedAt: new Date(),
    },
  });
  if (!won || won.count !== 1) {
    return { ok: false, status: 409, error: 'Another team member just claimed this conversation.' };
  }
  await audit(db, {
    organizationId: params.organizationId, actorId: params.userId,
    actorRole: params.role, action: 'WHATSAPP_CONVERSATION_CLAIMED', leadId: params.leadId,
  });
  return { ok: true };
}

/** Assign / takeover / release. Managers+ assign others; anyone may release own. */
export async function assignLeadForTeam(db: Db, params: {
  organizationId: string; leadId: string; actorId: string; actorRole: string;
  targetUserId: string | null; // null = release to open pool
}): Promise<{ ok: boolean; error?: string; status?: number }> {
  const perms = teamPermissions(params.actorRole);
  const lead = await db.lead.findFirst({
    where: { id: params.leadId, organizationId: params.organizationId },
    select: { id: true, assignedUserId: true },
  });
  if (!lead) return { ok: false, status: 404, error: 'Conversation not found in this workspace.' };

  const isSelfClaim = params.targetUserId === params.actorId;
  const isOwnRelease = params.targetUserId === null && lead.assignedUserId === params.actorId;
  if (isSelfClaim && lead.assignedUserId && lead.assignedUserId !== params.actorId && !perms.takeover) {
    return { ok: false, status: 409, error: 'Assigned to another team member; ask an owner/admin/manager to reassign.' };
  }
  if (!isSelfClaim && !isOwnRelease && !perms.assignOthers) {
    return { ok: false, status: 403, error: 'Only owners, admins and managers can assign or release other members’ conversations.' };
  }
  if (!perms.viewInbox || normalizeTeamRole(params.actorRole) === 'VIEWER') {
    return { ok: false, status: 403, error: 'Viewers are read-only.' };
  }

  let targetRole: string | null = null;
  if (params.targetUserId) {
    const target = await db.organizationMember.findFirst({
      where: { userId: params.targetUserId, organizationId: params.organizationId },
      select: { role: true },
    });
    if (!target) return { ok: false, status: 400, error: 'Target user is not a member of this workspace.' };
    if (normalizeTeamRole(target.role) === 'VIEWER') {
      return { ok: false, status: 400, error: 'Viewers are read-only and cannot be assigned conversations.' };
    }
    targetRole = normalizeTeamRole(target.role);
  }

  const fromUserId = lead.assignedUserId;
  await db.lead.updateMany({
    where: { id: params.leadId, organizationId: params.organizationId },
    data: {
      assignedUserId: params.targetUserId,
      assignedRole: targetRole,
      claimedAt: params.targetUserId ? new Date() : null,
    },
  });
  await audit(db, {
    organizationId: params.organizationId, actorId: params.actorId,
    actorRole: params.actorRole,
    action: params.targetUserId === null
      ? 'WHATSAPP_CONVERSATION_RELEASED'
      : fromUserId && fromUserId !== params.targetUserId
        ? 'WHATSAPP_CONVERSATION_TAKEOVER'
        : 'WHATSAPP_CONVERSATION_ASSIGNED',
    leadId: params.leadId,
    metadata: { fromUserId, toUserId: params.targetUserId },
  });
  return { ok: true };
}

export async function auditTeamAction(db: Db, params: {
  organizationId: string; actorId: string; actorRole: string;
  action: string; leadId?: string; metadata?: Record<string, unknown>;
}) {
  return audit(db, params);
}
