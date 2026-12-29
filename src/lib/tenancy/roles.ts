/**
 * Canonical tenant (workspace) role model — Slice G multi-tenancy hardening.
 *
 * Pure module: no database, no session, no I/O. Every server action / API
 * route that touches tenant data should resolve the caller's membership row
 * from the database (never trust the JWT organisation claim alone) and then
 * ask this module what that role may do.
 *
 * Historical role strings found in the database / invite rows are normalised
 * here so there is exactly one place that knows the aliases:
 *   SALES_MANAGER      -> MANAGER
 *   INTERNAL_MEMBER    -> MEMBER
 *   READ_ONLY_REVIEWER -> VIEWER
 *
 * Least-privilege rules baked in:
 *  - SETTER / CLOSER work assigned leads only. No billing, no integration
 *    tokens, no data export, no team invites, no view-all leads.
 *  - VIEWER is read-only: scoreboard/digest and view permissions only.
 *    No create/edit/delete anywhere, no export, no billing, no tokens.
 *  - Only OWNER may grant OWNER or ADMIN. ADMIN may grant up to MANAGER.
 *    MANAGER may grant front-line roles only (SETTER/CLOSER/MEMBER/VIEWER).
 *  - Nobody may manage (remove / re-role) a member of equal-or-higher rank,
 *    except OWNER managing ADMIN-and-below. The last OWNER can never be
 *    removed or demoted through these paths.
 */

export type TenantRole =
  | 'OWNER'
  | 'ADMIN'
  | 'MANAGER'
  | 'SETTER'
  | 'CLOSER'
  | 'MEMBER'
  | 'VIEWER'
  | 'EXTERNAL_PROFESSIONAL';

export const TENANT_ROLES: TenantRole[] = [
  'OWNER',
  'ADMIN',
  'MANAGER',
  'SETTER',
  'CLOSER',
  'MEMBER',
  'VIEWER',
  'EXTERNAL_PROFESSIONAL',
];

const ROLE_ALIASES: Record<string, TenantRole> = {
  OWNER: 'OWNER',
  ADMIN: 'ADMIN',
  MANAGER: 'MANAGER',
  SALES_MANAGER: 'MANAGER',
  SETTER: 'SETTER',
  CLOSER: 'CLOSER',
  MEMBER: 'MEMBER',
  INTERNAL_MEMBER: 'MEMBER',
  VIEWER: 'VIEWER',
  READ_ONLY_REVIEWER: 'VIEWER',
  READ_ONLY: 'VIEWER',
  EXTERNAL_PROFESSIONAL: 'EXTERNAL_PROFESSIONAL',
};

/** Returns the canonical role, or null for anything unrecognised (fail closed). */
export function normalizeTenantRole(role: string | null | undefined): TenantRole | null {
  if (!role) return null;
  return ROLE_ALIASES[role.trim().toUpperCase()] ?? null;
}

export function isTenantRole(role: string | null | undefined): role is TenantRole {
  return normalizeTenantRole(role) !== null;
}

const ROLE_RANK: Record<TenantRole, number> = {
  OWNER: 100,
  ADMIN: 80,
  MANAGER: 60,
  MEMBER: 40,
  CLOSER: 30,
  SETTER: 30,
  EXTERNAL_PROFESSIONAL: 20,
  VIEWER: 10,
};

export function roleRank(role: string | null | undefined): number {
  const normalized = normalizeTenantRole(role);
  return normalized ? ROLE_RANK[normalized] : -1;
}

export function isReadOnlyRole(role: string | null | undefined): boolean {
  return normalizeTenantRole(role) === 'VIEWER';
}

/** Front-line remote sales roles that work an assigned queue. */
export function isQueueWorkerRole(role: string | null | undefined): boolean {
  const normalized = normalizeTenantRole(role);
  return normalized === 'SETTER' || normalized === 'CLOSER';
}

/**
 * Roles that consume a paid internal seat. VIEWER (client visibility) and
 * EXTERNAL_PROFESSIONAL (placed professionals) do not consume setter seats.
 */
export function consumesInternalSeat(role: string | null | undefined): boolean {
  const normalized = normalizeTenantRole(role);
  if (!normalized) return true; // unknown roles fail closed on seat checks
  return normalized !== 'VIEWER' && normalized !== 'EXTERNAL_PROFESSIONAL';
}

/**
 * May `actorRole` grant `targetRole` (via invite, direct add, or re-role)?
 * This is the privilege-escalation ceiling: a manager can never mint an
 * admin, an admin can never mint an owner, a setter/viewer can grant nothing.
 */
export function canAssignRole(
  actorRole: string | null | undefined,
  targetRole: string | null | undefined
): boolean {
  const actor = normalizeTenantRole(actorRole);
  const target = normalizeTenantRole(targetRole);
  if (!actor || !target) return false;
  switch (actor) {
    case 'OWNER':
      return true;
    case 'ADMIN':
      return target !== 'OWNER' && target !== 'ADMIN';
    case 'MANAGER':
      return (
        target === 'SETTER' ||
        target === 'CLOSER' ||
        target === 'MEMBER' ||
        target === 'VIEWER'
      );
    default:
      return false;
  }
}

/**
 * May `actorRole` remove or re-role an existing member holding `targetRole`?
 * Equal-or-higher rank is protected (an admin cannot remove another admin or
 * the owner; a manager cannot touch admins/owners or other managers).
 * Self-management is handled by callers (self-removal is refused there so a
 * compromised session cannot quietly delete its own audit trail membership,
 * and the last-owner guard lives with the data).
 */
export function canManageMember(
  actorRole: string | null | undefined,
  targetRole: string | null | undefined
): boolean {
  const actor = normalizeTenantRole(actorRole);
  const target = normalizeTenantRole(targetRole);
  if (!actor || !target) return false;
  if (actor === 'OWNER') return target !== 'OWNER';
  if (actor === 'ADMIN') return ROLE_RANK[target] < ROLE_RANK.ADMIN;
  if (actor === 'MANAGER') return ROLE_RANK[target] < ROLE_RANK.MANAGER;
  return false;
}

/** Permissions understood by the tenancy layer (superset of matrix.ts). */
export type TenancyPermission =
  | 'leads:view_all'
  | 'leads:view_assigned'
  | 'leads:create'
  | 'leads:edit'
  | 'leads:delete'
  | 'leads:export'
  | 'leads:archive'
  | 'leads:merge'
  | 'deals:view_all'
  | 'deals:view_assigned'
  | 'deals:create'
  | 'deals:edit'
  | 'deals:delete'
  | 'proposals:view'
  | 'proposals:create'
  | 'proposals:approve'
  | 'proposals:accept'
  | 'billing:view'
  | 'billing:manage'
  | 'billing:refund'
  | 'integrations:manage_tokens'
  | 'data:export'
  | 'team:view'
  | 'team:invite'
  | 'team:manage_roles'
  | 'team:remove'
  | 'queue:work'
  | 'queue:manage'
  | 'digest:view'
  | 'engagements:view'
  | 'engagements:request'
  | 'engagements:accept_terms'
  | 'engagements:work'
  | 'engagements:review'
  | 'handover:create'
  | 'handover:acknowledge'
  | 'compensation:view_own'
  | 'compensation:view_all'
  | 'tasks:view_all'
  | 'tasks:view_assigned'
  | 'tasks:create'
  | 'tasks:assign'
  | 'tasks:update_status'
  | 'tasks:submit_deliverable'
  | 'tasks:review'
  | 'tasks:client_approve';

const VIEWER_PERMISSIONS: TenancyPermission[] = [
  'leads:view_all',
  'leads:view_assigned',
  'deals:view_all',
  'deals:view_assigned',
  'proposals:view',
  'team:view',
  'engagements:view',
  'digest:view',
];

export const TENANT_ROLE_PERMISSIONS: Record<TenantRole, TenancyPermission[]> = {
  OWNER: [
    'leads:view_all', 'leads:view_assigned', 'leads:create', 'leads:edit',
    'leads:delete', 'leads:export', 'leads:archive', 'leads:merge',
    'deals:view_all', 'deals:view_assigned', 'deals:create', 'deals:edit', 'deals:delete',
    'proposals:view', 'proposals:create', 'proposals:approve', 'proposals:accept',
    'billing:view', 'billing:manage', 'billing:refund',
    'integrations:manage_tokens', 'data:export',
    'team:view', 'team:invite', 'team:manage_roles', 'team:remove',
    'queue:work', 'queue:manage', 'digest:view',
    'engagements:view', 'engagements:request', 'engagements:accept_terms', 'engagements:review',
    'handover:create', 'handover:acknowledge',
    'compensation:view_all',
    'tasks:view_all', 'tasks:client_approve',
  ],
  ADMIN: [
    'leads:view_all', 'leads:view_assigned', 'leads:create', 'leads:edit',
    'leads:delete', 'leads:export', 'leads:archive', 'leads:merge',
    'deals:view_all', 'deals:view_assigned', 'deals:create', 'deals:edit', 'deals:delete',
    'proposals:view', 'proposals:create', 'proposals:approve',
    'billing:view', 'billing:manage',
    'integrations:manage_tokens', 'data:export',
    'team:view', 'team:invite', 'team:manage_roles', 'team:remove',
    'queue:work', 'queue:manage', 'digest:view',
    'engagements:view', 'engagements:request', 'engagements:review',
    'handover:create', 'handover:acknowledge',
    'tasks:view_all', 'tasks:client_approve',
  ],
  MANAGER: [
    'leads:view_all', 'leads:view_assigned', 'leads:create', 'leads:edit',
    'leads:archive', 'leads:merge',
    'deals:view_all', 'deals:view_assigned', 'deals:create', 'deals:edit',
    'proposals:view', 'proposals:create',
    'team:view', 'team:invite',
    'queue:work', 'queue:manage', 'digest:view',
    'engagements:view',
    'handover:create', 'handover:acknowledge',
    'tasks:view_all', 'tasks:assign',
  ],
  // Remote setter: assigned queue only. Deliberately NO leads:view_all,
  // NO billing:*, NO integrations:manage_tokens, NO data:export,
  // NO team:invite / team:remove, NO digest:view (client scoreboard).
  SETTER: [
    'leads:view_assigned', 'leads:create', 'leads:edit',
    'deals:view_assigned',
    'proposals:view',
    'team:view',
    'queue:work',
    'engagements:view',
    'handover:create', 'handover:acknowledge',
    'tasks:view_assigned', 'tasks:update_status',
  ],
  CLOSER: [
    'leads:view_assigned', 'leads:create', 'leads:edit',
    'deals:view_assigned', 'deals:create', 'deals:edit',
    'proposals:view',
    'team:view',
    'queue:work',
    'engagements:view',
    'handover:create', 'handover:acknowledge',
    'tasks:view_assigned', 'tasks:update_status',
  ],
  MEMBER: [
    'leads:view_all', 'leads:view_assigned', 'leads:create', 'leads:edit',
    'deals:view_assigned', 'deals:create', 'deals:edit',
    'proposals:view',
    'team:view',
    'queue:work',
    'digest:view',
    'engagements:view',
    'handover:create', 'handover:acknowledge',
    'tasks:view_assigned', 'tasks:update_status',
  ],
  // Client-side viewer: read-only scoreboard. No write permission of any
  // kind, no export, no billing, no tokens.
  VIEWER: VIEWER_PERMISSIONS,
  EXTERNAL_PROFESSIONAL: [
    'leads:view_assigned', 'leads:edit',
    'deals:view_assigned', 'deals:edit',
    'proposals:view',
    'queue:work',
    'engagements:work',
    'compensation:view_own',
    'handover:create', 'handover:acknowledge',
    'tasks:view_assigned', 'tasks:update_status',
  ],
};

export function tenantRoleHasPermission(
  role: string | null | undefined,
  permission: TenancyPermission
): boolean {
  const normalized = normalizeTenantRole(role);
  if (!normalized) return false;
  return TENANT_ROLE_PERMISSIONS[normalized].includes(permission);
}

/** Write-ish permissions a VIEWER must never hold (asserted in tests). */
export const WRITE_PERMISSIONS: TenancyPermission[] = [
  'leads:create', 'leads:edit', 'leads:delete', 'leads:export', 'leads:archive',
  'leads:merge', 'deals:create', 'deals:edit', 'deals:delete',
  'proposals:create', 'proposals:approve', 'proposals:accept',
  'billing:view', 'billing:manage', 'billing:refund',
  'integrations:manage_tokens', 'data:export',
  'team:invite', 'team:manage_roles', 'team:remove',
  'queue:work', 'queue:manage',
  'engagements:request', 'engagements:accept_terms', 'engagements:work',
  'engagements:review', 'handover:create', 'handover:acknowledge',
  'tasks:create', 'tasks:assign', 'tasks:update_status',
  'tasks:submit_deliverable', 'tasks:review', 'tasks:client_approve',
];
