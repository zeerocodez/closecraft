/**
 * Student-only DSS accounts (Student-Only Account build, Dec 2026).
 *
 * Emmanuel's decision (4 Dec 2026): a person who registers through the
 * Digital Sales School gets a STUDENT account — never a personal
 * CloseCraft workspace. Workspace creation stays the default for the
 * SaaS signup only. This module holds the small, testable pieces of
 * that behaviour; the registration endpoint itself lives in
 * src/app/api/auth/register/route.ts and branches on the explicit
 * `accountType: 'DSS_STUDENT'` context the DSS register form sends.
 *
 * A student-only account is a plain User row: no Organization, no
 * OrganizationMember, no WorkspaceSubscription. Its StudentProfile is
 * anchored to the DSS home organisation (see home-org.ts) so the
 * trainee area, cohorts and enrolments resolve exactly as they do for
 * dual-hat students.
 */

/** Registration context value the DSS register flow sends. */
export const DSS_STUDENT_ACCOUNT_TYPE = 'DSS_STUDENT';

/**
 * Map the DSS product a student registered for to the StudentProfile
 * track. The setter route is SETTER; everything else (closer route,
 * both routes, internship) defaults to CLOSER — the same default the
 * trainee dashboard's profile auto-provision has always used.
 */
export function dssTrackForProductSlug(productSlug?: string | null): string {
  return productSlug === 'dss-setters-route' ? 'SETTER' : 'CLOSER';
}

/** Minimal structural type for the Prisma surface used here. */
export type StudentAccountDb = {
  studentProfile: {
    findUnique: (args: any) => Promise<any>;
    create: (args: any) => Promise<any>;
  };
};

/**
 * Find-or-create the StudentProfile for a student-only account under
 * the DSS home organisation. Idempotent: an existing profile is
 * returned untouched (in particular, a profile anchored to a different
 * organisation — e.g. a dual-hat student's — is never re-anchored).
 */
export async function provisionStudentProfile(
  db: StudentAccountDb,
  input: { userId: string; organizationId: string; track?: string | null },
) {
  const existing = await db.studentProfile.findUnique({
    where: { userId: input.userId },
  });
  if (existing) return existing;

  return db.studentProfile.create({
    data: {
      userId: input.userId,
      organizationId: input.organizationId,
      track: input.track || 'CLOSER',
    },
  });
}
