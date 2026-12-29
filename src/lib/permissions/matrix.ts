import { db } from '@/lib/db';
import {
  normalizeTenantRole,
  TENANT_ROLE_PERMISSIONS,
  TenantRole,
} from '@/lib/tenancy/roles';

/**
 * Canonical tenant roles live in src/lib/tenancy/roles.ts. Legacy strings
 * (SALES_MANAGER, INTERNAL_MEMBER, READ_ONLY_REVIEWER) remain accepted here
 * because existing membership/invite rows may still carry them; they are
 * normalised before any permission decision.
 */
export type WorkspaceRole =
  | TenantRole
  | 'SALES_MANAGER'
  | 'INTERNAL_MEMBER'
  | 'READ_ONLY_REVIEWER';

export type PlatformRole =
  | 'USER'
  | 'OPERATOR'
  | 'FINANCE_OPERATOR'
  | 'PLATFORM_ADMIN'
  | 'SUPER_ADMIN';

export type Permission =
  // Leads & Opportunities
  | 'leads:view_all'
  | 'leads:view_assigned'
  | 'leads:create'
  | 'leads:edit'
  | 'leads:delete'
  | 'leads:export'
  | 'leads:archive'
  | 'leads:merge'
  // Deals & Pipeline
  | 'deals:view_all'
  | 'deals:view_assigned'
  | 'deals:create'
  | 'deals:edit'
  | 'deals:delete'
  // Proposals & Contracts
  | 'proposals:view'
  | 'proposals:create'
  | 'proposals:approve'
  | 'proposals:accept'
  // Billing & Subscriptions
  | 'billing:view'
  | 'billing:manage'
  | 'billing:refund'
  // Team & Workspace Admin
  | 'team:view'
  | 'team:invite'
  | 'team:manage_roles'
  | 'team:remove'
  // Integrations, export, remote queue & client digest (Slice G)
  | 'integrations:manage_tokens'
  | 'data:export'
  | 'queue:work'
  | 'queue:manage'
  | 'digest:view'
  // Pilot & Managed Services
  | 'engagements:view'
  | 'engagements:request'
  | 'engagements:accept_terms'
  | 'engagements:work'
  | 'engagements:review'
  // Handover & Continuity
  | 'handover:create'
  | 'handover:acknowledge'
  // Professional Compensation
  | 'compensation:view_own'
  | 'compensation:view_all'
  | 'compensation:propose_payable'
  | 'compensation:approve_payout'
  // Platform Operator
  | 'operator:assess'
  | 'operator:propose'
  | 'operator:emergency_access'
  // Service Delivery Tasks & Allocation
  | 'tasks:view_all'
  | 'tasks:view_assigned'
  | 'tasks:create'
  | 'tasks:assign'
  | 'tasks:update_status'
  | 'tasks:submit_deliverable'
  | 'tasks:review'
  | 'tasks:client_approve'
  // Remote Workforce Management
  | 'workforce:view_roster'
  | 'workforce:manage_staff'
  | 'workforce:view_metrics'
  | 'clients:assign_team';

/**
 * Workspace permission sets are defined once in src/lib/tenancy/roles.ts
 * (least-privilege: SETTER/CLOSER assigned-only with no billing/token/export,
 * VIEWER read-only). Legacy role strings map onto the canonical sets.
 */
const WORKSPACE_PERMISSIONS: Record<WorkspaceRole, Permission[]> = {
  OWNER: TENANT_ROLE_PERMISSIONS.OWNER,
  ADMIN: TENANT_ROLE_PERMISSIONS.ADMIN,
  MANAGER: TENANT_ROLE_PERMISSIONS.MANAGER,
  SALES_MANAGER: TENANT_ROLE_PERMISSIONS.MANAGER,
  SETTER: TENANT_ROLE_PERMISSIONS.SETTER,
  CLOSER: TENANT_ROLE_PERMISSIONS.CLOSER,
  MEMBER: TENANT_ROLE_PERMISSIONS.MEMBER,
  INTERNAL_MEMBER: TENANT_ROLE_PERMISSIONS.MEMBER,
  VIEWER: TENANT_ROLE_PERMISSIONS.VIEWER,
  READ_ONLY_REVIEWER: TENANT_ROLE_PERMISSIONS.VIEWER,
  EXTERNAL_PROFESSIONAL: TENANT_ROLE_PERMISSIONS.EXTERNAL_PROFESSIONAL,
};

const PLATFORM_PERMISSIONS: Record<PlatformRole, Permission[]> = {
  SUPER_ADMIN: [
    'operator:assess', 'operator:propose', 'operator:emergency_access',
    'compensation:view_all', 'compensation:propose_payable', 'compensation:approve_payout',
    'billing:view', 'billing:manage', 'billing:refund',
    'leads:view_all', 'deals:view_all', 'engagements:view', 'engagements:review',
    'tasks:view_all', 'tasks:view_assigned', 'tasks:create', 'tasks:assign', 'tasks:update_status', 'tasks:submit_deliverable', 'tasks:review',
    'workforce:view_roster', 'workforce:manage_staff', 'workforce:view_metrics', 'clients:assign_team',
  ],
  PLATFORM_ADMIN: [
    'operator:assess', 'operator:propose', 'operator:emergency_access',
    'compensation:view_all', 'compensation:propose_payable', 'compensation:approve_payout',
    'billing:view', 'billing:manage',
    'leads:view_all', 'deals:view_all', 'engagements:view', 'engagements:review',
    'tasks:view_all', 'tasks:view_assigned', 'tasks:create', 'tasks:assign', 'tasks:update_status', 'tasks:submit_deliverable', 'tasks:review',
    'workforce:view_roster', 'workforce:manage_staff', 'workforce:view_metrics', 'clients:assign_team',
  ],
  FINANCE_OPERATOR: [
    'billing:view', 'billing:manage', 'billing:refund',
    'compensation:view_all', 'compensation:approve_payout',
    'workforce:view_metrics',
  ],
  OPERATOR: [
    'operator:assess', 'operator:propose', 'operator:emergency_access',
    'compensation:propose_payable',
    'engagements:view', 'engagements:review',
    'tasks:view_all', 'tasks:view_assigned', 'tasks:create', 'tasks:assign', 'tasks:update_status', 'tasks:submit_deliverable', 'tasks:review',
    'workforce:view_roster', 'workforce:manage_staff', 'workforce:view_metrics', 'clients:assign_team',
  ],
  USER: [],
};

export type StaffRole =
  | 'SUPER_ADMIN'
  | 'OPERATOR'
  | 'OPERATIONS_MANAGER'
  | 'ACCOUNT_MANAGER'
  | 'MARKETING_SPECIALIST'
  | 'ADS_SPECIALIST'
  | 'LEAD_MANAGER'
  | 'SETTER'
  | 'CLOSER'
  | 'SALES_TRAINER'
  | 'SUPPORT_REP';

export const STAFF_PERMISSIONS: Record<StaffRole, Permission[]> = {
  SUPER_ADMIN: [
    'tasks:view_all', 'tasks:view_assigned', 'tasks:create', 'tasks:assign', 'tasks:update_status', 'tasks:submit_deliverable', 'tasks:review',
    'workforce:view_roster', 'workforce:manage_staff', 'workforce:view_metrics', 'clients:assign_team',
    'leads:view_all', 'deals:view_all', 'engagements:view', 'engagements:review', 'billing:view', 'billing:manage',
  ],
  OPERATOR: [
    'tasks:view_all', 'tasks:view_assigned', 'tasks:create', 'tasks:assign', 'tasks:update_status', 'tasks:submit_deliverable', 'tasks:review',
    'workforce:view_roster', 'workforce:manage_staff', 'workforce:view_metrics', 'clients:assign_team',
    'leads:view_all', 'deals:view_all', 'engagements:view', 'engagements:review',
  ],
  OPERATIONS_MANAGER: [
    'tasks:view_all', 'tasks:view_assigned', 'tasks:create', 'tasks:assign', 'tasks:update_status', 'tasks:submit_deliverable', 'tasks:review',
    'workforce:view_roster', 'workforce:manage_staff', 'workforce:view_metrics', 'clients:assign_team',
    'engagements:view', 'engagements:review',
  ],
  ACCOUNT_MANAGER: [
    'tasks:view_all', 'tasks:view_assigned', 'tasks:create', 'tasks:assign', 'tasks:update_status', 'tasks:submit_deliverable', 'tasks:review',
    'workforce:view_roster', 'workforce:view_metrics', 'clients:assign_team',
    'leads:view_assigned', 'engagements:view',
  ],
  MARKETING_SPECIALIST: [
    'tasks:view_assigned', 'tasks:update_status', 'tasks:submit_deliverable',
    'workforce:view_metrics',
  ],
  ADS_SPECIALIST: [
    'tasks:view_assigned', 'tasks:update_status', 'tasks:submit_deliverable',
    'workforce:view_metrics',
  ],
  LEAD_MANAGER: [
    'tasks:view_assigned', 'tasks:update_status', 'tasks:submit_deliverable',
    'leads:view_all', 'leads:edit', 'workforce:view_metrics',
  ],
  SETTER: [
    'tasks:view_assigned', 'tasks:update_status', 'tasks:submit_deliverable',
    'leads:view_assigned', 'leads:edit', 'workforce:view_metrics',
  ],
  CLOSER: [
    'tasks:view_assigned', 'tasks:update_status', 'tasks:submit_deliverable',
    'deals:view_assigned', 'deals:edit', 'workforce:view_metrics',
  ],
  SALES_TRAINER: [
    'tasks:view_assigned', 'tasks:update_status', 'tasks:submit_deliverable',
    'workforce:view_metrics',
  ],
  SUPPORT_REP: [
    'tasks:view_assigned', 'tasks:update_status', 'tasks:submit_deliverable',
    'workforce:view_metrics',
  ],
};

export function hasStaffPermission(role: string, permission: Permission): boolean {
  const perms = STAFF_PERMISSIONS[role as StaffRole];
  if (!perms) return false;
  return perms.includes(permission);
}

export function isStaffRole(role: string): boolean {
  return role in STAFF_PERMISSIONS;
}

export function getStaffRoleLabel(role: string): string {
  switch (role) {
    case 'SUPER_ADMIN': return 'Super Administrator';
    case 'OPERATOR': return 'Platform Operator';
    case 'OPERATIONS_MANAGER': return 'Operations Manager';
    case 'ACCOUNT_MANAGER': return 'Account Manager';
    case 'MARKETING_SPECIALIST': return 'Marketing Specialist';
    case 'ADS_SPECIALIST': return 'Paid Ads Specialist';
    case 'LEAD_MANAGER': return 'Lead Manager';
    case 'SETTER': return 'Appointment Setter';
    case 'CLOSER': return 'Sales Closer';
    case 'SALES_TRAINER': return 'Sales Enablement Trainer';
    case 'SUPPORT_REP': return 'Support Representative';
    default: return role;
  }
}

export function hasWorkspacePermission(role: string, permission: Permission): boolean {
  // Canonical normalisation (SALES_MANAGER -> MANAGER, INTERNAL_MEMBER ->
  // MEMBER, READ_ONLY_REVIEWER -> VIEWER). SETTER and CLOSER keep their own
  // least-privilege sets; they no longer inherit MEMBER's view-all leads.
  // Unknown roles fail closed.
  const normalizedRole = normalizeTenantRole(role);
  if (!normalizedRole) return false;
  return WORKSPACE_PERMISSIONS[normalizedRole].includes(permission);
}

/**
 * Permissions a platform role (CloseCraft staff) may exercise inside a
 * tenant workspace WITHOUT membership. Deliberately narrow: operator
 * review of engagements/compensation only. Tenant data and money
 * permissions (leads:*, deals:*, billing:*, team:*, data:export,
 * integrations:manage_tokens) are never granted cross-tenant by platform
 * role — staff use time-bounded, audited emergency support access instead.
 */
export const PLATFORM_CROSS_TENANT_PERMISSIONS: Permission[] = [
  'operator:assess',
  'operator:propose',
  'operator:emergency_access',
  'engagements:view',
  'engagements:review',
  'compensation:view_all',
  'compensation:propose_payable',
  'compensation:approve_payout',
];

export function hasPlatformPermission(role: string, permission: Permission): boolean {
  const perms = PLATFORM_PERMISSIONS[role as PlatformRole];
  if (!perms) return false;
  return perms.includes(permission);
}

/**
 * Resolves permissions within the requested workspace on every operation.
 * Checks workspace membership and verifies active emergency support sessions.
 */
export async function assertWorkspacePermission(
  organizationId: string,
  userId: string,
  permission: Permission
): Promise<{ granted: boolean; role: string; isEmergencyAccess: boolean }> {
  // 1. Check workspace membership
  const member = await db.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId,
        organizationId,
      }
    }
  });

  if (member && hasWorkspacePermission(member.role, permission)) {
    return { granted: true, role: member.role, isEmergencyAccess: false };
  }

  // 2. Platform staff may exercise only the narrow operator-review
  // permissions cross-tenant, and every such grant is audit-logged in the
  // tenant's own audit trail. Everything else requires membership (above)
  // or time-bounded emergency support access (below).
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { role: true, email: true }
  });

  if (
    user &&
    PLATFORM_CROSS_TENANT_PERMISSIONS.includes(permission) &&
    hasPlatformPermission(user.role, permission)
  ) {
    try {
      await db.auditLog.create({
        data: {
          organizationId,
          actorId: userId,
          actorType: 'USER',
          actorRole: user.role,
          action: 'PLATFORM_OPERATOR_OPERATION',
          resourceType: 'PERMISSION',
          resourceId: permission,
          metadata: JSON.stringify({ permission, platformRole: user.role }),
        }
      });
    } catch {
      // Fail closed: unaudited cross-tenant operator access is not granted.
      throw new Error(`Access Denied: Missing required permission '${permission}' in this workspace.`);
    }
    return { granted: true, role: user.role, isEmergencyAccess: false };
  }

  // 3. Check active emergency support access
  const now = new Date();
  const emergencyAccess = await db.emergencySupportAccess.findFirst({
    where: {
      organizationId,
      operatorUserId: userId,
      active: true,
      expiresAt: { gt: now },
      revokedAt: null,
    }
  });

  if (emergencyAccess) {
    // Audit log emergency access usage
    await db.auditLog.create({
      data: {
        organizationId,
        actorId: userId,
        actorType: 'USER',
        actorRole: 'EMERGENCY_OPERATOR',
        action: 'EMERGENCY_SUPPORT_OPERATION',
        resourceType: 'PERMISSION',
        resourceId: permission,
        reason: emergencyAccess.reason,
        metadata: JSON.stringify({ emergencyAccessId: emergencyAccess.id, permission }),
      }
    });

    return { granted: true, role: 'EMERGENCY_OPERATOR', isEmergencyAccess: true };
  }

  throw new Error(`Access Denied: Missing required permission '${permission}' in this workspace.`);
}

/**
 * Asserts that the caller has staff privileges and required permissions for remote operations.
 */
export async function assertStaffPermission(
  userId: string,
  permission: Permission
): Promise<{ granted: boolean; staffProfile?: any; user: any }> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, role: true, staffProfile: true }
  });

  if (!user) {
    throw new Error('Unauthorized: User record not found.');
  }

  // Super admins and operators always have platform permission
  if (hasPlatformPermission(user.role, permission)) {
    return { granted: true, staffProfile: user.staffProfile, user };
  }

  // Check staff profile role
  if (user.staffProfile && hasStaffPermission(user.staffProfile.role, permission)) {
    return { granted: true, staffProfile: user.staffProfile, user };
  }

  throw new Error(`Access Denied: Missing required staff permission '${permission}'.`);
}

