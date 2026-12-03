/**
 * DSS admin guard for route handlers (Platform Upgrade Phase 1).
 *
 * Wires resolveDssAdmin (admin-access.ts) to the real NextAuth session
 * and Prisma client. The organisation always comes from the session —
 * never from the request, never from a database fallback.
 */

import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { resolveDssAdmin, type DssAdminContext, type DssAdminDb } from './admin-access';

export { resolveDssAdmin, DSS_ADMIN_MEMBER_ROLES } from './admin-access';
export type { DssAdminContext, DssAdminDb } from './admin-access';

/**
 * Returns the admin context for the current session, or null when the
 * caller is not an OWNER/ADMIN of their session organisation (or a
 * platform SUPER_ADMIN). Pair with hasSession() to distinguish 401 (no
 * session) from 403 (signed in but not an admin).
 */
export async function requireDssAdmin(): Promise<DssAdminContext | null> {
  const session = await auth();
  const userId = (session as any)?.user?.id as string | undefined;
  const organizationId = (session as any)?.organizationId as string | undefined;
  if (!userId) return null;
  return resolveDssAdmin(db as unknown as DssAdminDb, { userId, organizationId });
}

export async function hasSession(): Promise<boolean> {
  const session = await auth();
  return Boolean((session as any)?.user?.id);
}
