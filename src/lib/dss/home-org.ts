/**
 * DSS home-organisation resolution (Student-Only Account build, Dec 2026).
 *
 * DSS learning content (the Sprint course, its modules and cohorts) is
 * owned by ONE organisation — the operator organisation that published
 * the Sprint course. Students reach that content in two ways:
 *
 * - Dual-hat users (e.g. the operator, who is also a student) carry their
 *   own organisation in the session. Their resolution is unchanged: the
 *   session organisation wins, exactly as before this build.
 * - Student-only accounts (created by DSS registration since this build)
 *   have NO organisation membership, so the session carries no org id.
 *   Their learning home is the organisation that owns the published
 *   Sprint course — found deterministically through the course's
 *   globally-unique slug, never through an arbitrary "first organisation
 *   in the table" guess.
 *
 * The final fallback (first organisation) only preserves the pre-existing
 * behaviour for environments where the Sprint course has not been
 * published yet; it is unreachable for a student once the course exists.
 *
 * The database client is injected so the resolver can be unit tested
 * with an in-memory fake, matching the other DSS services.
 */

import { SPRINT_COURSE_SLUG } from './sprint-content';

/** Minimal structural type for the Prisma surface the resolver uses. */
export type DssHomeOrgDb = {
  course: {
    findUnique: (args: any) => Promise<any>;
  };
  organization: {
    findFirst: (args: any) => Promise<any>;
  };
};

export async function resolveDssOrganizationId(
  db: DssHomeOrgDb,
  sessionOrganizationId?: string | null,
): Promise<string | null> {
  if (sessionOrganizationId) return sessionOrganizationId;

  const course = await db.course.findUnique({
    where: { slug: SPRINT_COURSE_SLUG },
    select: { organizationId: true },
  });
  if (course?.organizationId) return course.organizationId;

  const firstOrg = await db.organization.findFirst({ select: { id: true } });
  return firstOrg?.id ?? null;
}
