/**
 * DSS admin authorisation — pure resolver (Platform Upgrade Phase 1).
 *
 * Kept free of session/db imports so the guard logic can be unit tested
 * with an injected fake client. admin-guard.ts wires this to the real
 * NextAuth session and Prisma client for route handlers.
 *
 * Rules (Plan §5 + repo AGENTS.md API rules):
 * - Both a user id and an organisation id are required. The organisation
 *   comes from the SESSION (set from the user's org memberships at
 *   sign-in) — never from the request body, and never from an unscoped
 *   "first organisation in the database" fallback. The existing DSS
 *   admin pages use such a fallback for display; write paths must not.
 * - The caller must be an OWNER or ADMIN member of that organisation, or
 *   a platform SUPER_ADMIN.
 */

export type DssAdminContext = {
  userId: string;
  organizationId: string;
  /** The role that authorised the call: OWNER, ADMIN or SUPER_ADMIN. */
  role: string;
};

export type DssAdminDb = {
  user: { findUnique: (args: any) => Promise<any> };
  organizationMember: { findUnique: (args: any) => Promise<any> };
};

export const DSS_ADMIN_MEMBER_ROLES = ['OWNER', 'ADMIN'] as const;

export async function resolveDssAdmin(
  dbClient: DssAdminDb,
  input: { userId?: string | null; organizationId?: string | null },
): Promise<DssAdminContext | null> {
  const userId = input.userId || null;
  const organizationId = input.organizationId || null;
  if (!userId || !organizationId) return null;

  const user = await dbClient.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true },
  });
  if (!user) return null;
  if (user.role === 'SUPER_ADMIN') {
    return { userId, organizationId, role: 'SUPER_ADMIN' };
  }

  const membership = await dbClient.organizationMember.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
    select: { role: true },
  });
  if (!membership || !DSS_ADMIN_MEMBER_ROLES.includes(membership.role as any)) {
    return null;
  }
  return { userId, organizationId, role: membership.role };
}
