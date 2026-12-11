/**
 * DSS admin guard for route handlers (Platform Upgrade Phase 1).
 *
 * Wires resolveDssAdmin (admin-access.ts) to the real NextAuth session
 * and Prisma client. The organisation always comes from the session —
 * never from the request, never from a database fallback.
 */

import { redirect } from 'next/navigation';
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

/**
 * Layout-level guard for every /dss/admin server page (11 Dec 2026
 * end-to-end audit FAIL: pages checked sign-in only, so any signed-in
 * student could render applicant/student/email data; write APIs were
 * already guarded). Wired in src/app/dss/admin/layout.tsx, which wraps
 * every admin page including the client cohorts/courses pages, so
 * signed-out visitors redirect to /login and signed-in non-admins
 * redirect to their student dashboard before any page data renders.
 * Fails closed: a database error redirects to /login, never renders.
 */
export async function requireDssAdminPage(): Promise<DssAdminContext> {
  const session = await auth();
  const userId = (session as any)?.user?.id as string | undefined;
  if (!userId) redirect('/login');
  const organizationId = (session as any)?.organizationId as string | undefined;
  let context: DssAdminContext | null = null;
  try {
    context = await resolveDssAdmin(db as unknown as DssAdminDb, {
      userId,
      organizationId,
    });
    if (!context) {
      // Platform SUPER_ADMIN without a session organisation still
      // administers the school (resolveDssAdmin requires an org for
      // API scoping; page access does not).
      const user = await db.user.findUnique({
        where: { id: userId },
        select: { role: true },
      });
      if (user?.role === 'SUPER_ADMIN') {
        context = { userId, organizationId: organizationId || '', role: 'SUPER_ADMIN' };
      }
    }
  } catch (err) {
    console.error('[DSS admin guard] role check failed, failing closed:', err);
    redirect('/login');
  }
  if (!context) redirect('/dss/dashboard');
  return context;
}
