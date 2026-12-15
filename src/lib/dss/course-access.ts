/**
 * DSS course access scoping (15 Dec 2026, Starter enrolment fix).
 *
 * Audit finding: trainee surfaces fell back to "all courses in the
 * organisation" when a student had no enrolment, and module/course
 * pages checked nothing at all — so an unenrolled account (or a
 * Starter-only student) could read Sprint/Flagship lessons.
 *
 * The rule now, everywhere: access follows ACTIVE enrolments only.
 * - Paid, comp (₦0 admin grant) and student-zero access all arrive as
 *   real Enrollment rows, so scoping to enrolments preserves them.
 * - DSS admins (OWNER/ADMIN of the course's organisation, or platform
 *   SUPER_ADMIN — admin-access.ts) keep legitimate oversight access.
 * - No enrolment = honest empty state, never another course's content.
 *
 * Scenario scoping mirrors it: Starter beginner drills require a
 * Starter enrolment; Sprint workshop drills (incl. interview prep and
 * the capstone) require a Sprint or Flagship enrolment.
 */

import { resolveDssAdmin } from './admin-access';
import { SPRINT_COURSE_SLUG } from './sprint-content';
import { FLAGSHIP_COURSE_SLUG } from './flagship-content';
import { STARTER_COURSE_SLUG } from './starter-content';
import { isStarterScenarioSlug } from '../practice/starter-scenarios';

export { STARTER_COURSE_SLUG };

/** Course ids the user is actively enrolled in (empty = no access). */
export async function enrolledCourseIdsForUser(
  db: any,
  userId: string,
): Promise<string[]> {
  if (!userId || !db?.studentProfile?.findFirst) return [];
  const profile = await db.studentProfile
    .findFirst({ where: { userId }, include: { enrollments: true } })
    .catch(() => null);
  if (!profile || !Array.isArray(profile.enrollments)) return [];
  return Array.from(
    new Set(
      profile.enrollments
        .filter((e: any) => e.status === 'ACTIVE' && e.courseId)
        .map((e: any) => e.courseId as string),
    ),
  );
}

/** Course slugs the user is actively enrolled in. */
export async function enrolledCourseSlugsForUser(
  db: any,
  userId: string,
): Promise<string[]> {
  const courseIds = await enrolledCourseIdsForUser(db, userId);
  if (courseIds.length === 0 || !db?.course?.findMany) return [];
  const courses = await db.course
    .findMany({ where: { id: { in: courseIds } }, select: { slug: true } })
    .catch(() => []);
  return courses.map((c: any) => c.slug as string).filter(Boolean);
}

/**
 * True when the user may open this course: actively enrolled in it,
 * or a DSS admin of the course's organisation. Never falls back to
 * "some course exists in the org".
 */
export async function canAccessCourse(
  db: any,
  input: { userId: string; courseId: string; organizationId?: string | null },
): Promise<boolean> {
  if (!input.userId || !input.courseId) return false;
  const enrolledIds = await enrolledCourseIdsForUser(db, input.userId);
  if (enrolledIds.includes(input.courseId)) return true;
  if (input.organizationId) {
    const admin = await resolveDssAdmin(db, {
      userId: input.userId,
      organizationId: input.organizationId,
    }).catch(() => null);
    if (admin) return true;
  }
  return false;
}

/** True when the user is a DSS admin of the given organisation. */
export async function isDssAdminForOrg(
  db: any,
  userId: string,
  organizationId?: string | null,
): Promise<boolean> {
  if (!userId || !organizationId) return false;
  const admin = await resolveDssAdmin(db, { userId, organizationId }).catch(() => null);
  return Boolean(admin);
}

export type ScenarioAccess = {
  allowed: boolean;
  /** Which enrolment the scenario belongs to. */
  scope: 'starter' | 'workshop' | 'admin';
  reason: string;
};

/**
 * Pure scenario scoping from enrolled course slugs.
 * - Starter drills: Starter enrolment required.
 * - Workshop drills (workshopNumber set): Sprint or Flagship enrolment.
 * - Anything else (no workshop, not a Starter drill): workshop scope,
 *   so unknown scenarios never leak to unenrolled accounts.
 */
export function scenarioAccessForSlugs(
  enrolledSlugs: string[],
  scenario: { slug?: string | null; workshopNumber?: number | null },
  options?: { isAdmin?: boolean },
): ScenarioAccess {
  if (options?.isAdmin) return { allowed: true, scope: 'admin', reason: '' };
  if (isStarterScenarioSlug(scenario.slug)) {
    const allowed = enrolledSlugs.includes(STARTER_COURSE_SLUG);
    return {
      allowed,
      scope: 'starter',
      reason: allowed
        ? ''
        : 'These beginner practice chats belong to DSS Starter. Enrol in Starter to open them.',
    };
  }
  const allowed =
    enrolledSlugs.includes(SPRINT_COURSE_SLUG) ||
    enrolledSlugs.includes(FLAGSHIP_COURSE_SLUG);
  return {
    allowed,
    scope: 'workshop',
    reason: allowed
      ? ''
      : 'These practice chats belong to the Career Sprint and Flagship. They open with enrolment in one of those programmes.',
  };
}

/** Filter a scenario list to what the enrolled slugs may see. */
export function filterScenariosForSlugs<T extends { slug?: string | null; workshopNumber?: number | null }>(
  scenarios: T[],
  enrolledSlugs: string[],
  options?: { isAdmin?: boolean },
): T[] {
  return scenarios.filter((s) => scenarioAccessForSlugs(enrolledSlugs, s, options).allowed);
}
