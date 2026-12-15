/**
 * Admin comp (₦0) enrolment for DSS (Platform Upgrade Phase 1).
 *
 * Lets an organisation admin enrol an EXISTING user (found by email)
 * into a published LMS course at ₦0 as a demo/comp enrolment. The
 * enrolment is audit-marked three ways:
 * - Enrollment.source = 'COMP' (billing-path rows are 'PAID'),
 * - Enrollment.grantedById / grantedAt / grantReason record who, when
 *   and why,
 * - an AuditLog row (action DSS_COMP_ENROLMENT_GRANTED) is written.
 *
 * This writes ALONGSIDE the billing path, never through it: no Payment
 * record is created, no amount is recorded as paid, and nothing here
 * touches the Paystack webhook or the Inngest billing function — those
 * remain the only writers of PAID enrolments.
 *
 * Guards (enforced here, not just in the route):
 * - the student user must already exist (register/sign-in creates the
 *   account first — comp enrolment never invents an account);
 * - the student's profile, when one exists, must belong to the admin's
 *   organisation; a profile is created in the admin's org when absent
 *   (same shape the trainee dashboard auto-creates);
 * - the course must exist and belong to the admin's organisation;
 * - a reason is required (audit quality, same standard as the repo's
 *   emergency-access flow);
 * - granting twice is a no-op that returns the existing enrolment.
 *
 * Enrolment.cohortId is required by the schema, so the grant uses the
 * org's open Sprint cohort, created on first use.
 */

import { DSS_SPRINT_FACTS } from './sprint-curriculum';
import { SPRINT_COURSE_SLUG } from './sprint-content';
import { FLAGSHIP_COURSE_SLUG } from './flagship-content';
import { PAID_FLAGSHIP_COHORT_NAME, PAID_STARTER_COHORT_NAME } from './paid-enrolment';
import { STARTER_COURSE_SLUG } from './starter-content';

export class CompEnrolmentError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'CompEnrolmentError';
    this.code = code;
  }
}

export const COMP_COHORT_NAME = `${DSS_SPRINT_FACTS.programmeName} — Open Cohort`;

/**
 * Open cohort per course. Enrollment is unique per (student, cohort),
 * so Sprint and Flagship comp grants must land in different cohorts
 * for one student to hold both (the bundle-level demo access).
 */
export const COMP_COHORT_NAMES: Record<string, string> = {
  [STARTER_COURSE_SLUG]: PAID_STARTER_COHORT_NAME,
  [SPRINT_COURSE_SLUG]: COMP_COHORT_NAME,
  [FLAGSHIP_COURSE_SLUG]: PAID_FLAGSHIP_COHORT_NAME,
};

export type CompEnrolmentDb = {
  course: { findUnique: (args: any) => Promise<any> };
  user: { findUnique: (args: any) => Promise<any> };
  studentProfile: {
    findUnique: (args: any) => Promise<any>;
    create: (args: any) => Promise<any>;
  };
  cohort: {
    findFirst: (args: any) => Promise<any>;
    create: (args: any) => Promise<any>;
  };
  enrollment: {
    findFirst: (args: any) => Promise<any>;
    findUnique: (args: any) => Promise<any>;
    create: (args: any) => Promise<any>;
  };
  auditLog: { create: (args: any) => Promise<any> };
};

export type CompGrantResult = {
  enrollment: any;
  created: boolean;
  studentProfileId: string;
  cohortId: string;
  courseId: string;
};

export async function grantCompEnrolment(
  db: CompEnrolmentDb,
  input: {
    organizationId: string;
    actorUserId: string;
    actorRole: string;
    studentEmail: string;
    reason: string;
    courseSlug?: string;
  },
): Promise<CompGrantResult> {
  const organizationId = input.organizationId;
  const email = (input.studentEmail || '').trim().toLowerCase();
  const reason = (input.reason || '').trim();
  const courseSlug = input.courseSlug || SPRINT_COURSE_SLUG;

  if (!organizationId || !input.actorUserId) {
    throw new CompEnrolmentError('ADMIN_CONTEXT_REQUIRED', 'An admin context is required to grant a comp enrolment.');
  }
  if (!email || !email.includes('@')) {
    throw new CompEnrolmentError('VALIDATION', 'A valid student email is required.');
  }
  if (reason.length < 3) {
    throw new CompEnrolmentError('VALIDATION', 'A reason is required for the audit record (who is this comp for, and why).');
  }

  // Course: must exist (run the Sprint loader first) and belong to the org.
  const course = await db.course.findUnique({ where: { slug: courseSlug } });
  if (!course) {
    throw new CompEnrolmentError(
      'COURSE_NOT_FOUND',
      `Course "${courseSlug}" has not been published yet. Run its content loader in DSS Admin first.`,
    );
  }
  if (course.organizationId !== organizationId) {
    throw new CompEnrolmentError('COURSE_OTHER_ORG', 'That course belongs to a different organisation.');
  }

  // Student: the account must already exist.
  const user = await db.user.findUnique({ where: { email } });
  if (!user) {
    throw new CompEnrolmentError(
      'STUDENT_NOT_FOUND',
      `No account exists for ${email}. The student must register or sign in first; comp enrolment does not create accounts.`,
    );
  }

  let profile = await db.studentProfile.findUnique({ where: { userId: user.id } });
  if (profile && profile.organizationId !== organizationId) {
    throw new CompEnrolmentError(
      'STUDENT_OTHER_ORG',
      'That student belongs to a different organisation. Refusing a cross-organisation enrolment.',
    );
  }
  if (!profile) {
    profile = await db.studentProfile.create({
      data: { userId: user.id, organizationId, track: 'CLOSER' },
    });
  }

  // Cohort: find-or-create the org's open cohort for this course.
  const cohortName = COMP_COHORT_NAMES[courseSlug] || COMP_COHORT_NAME;
  let cohort = await db.cohort.findFirst({
    where: { organizationId, name: cohortName },
  });
  if (!cohort) {
    cohort = await db.cohort.create({
      data: { name: cohortName, organizationId, startDate: new Date() },
    });
  }

  // Idempotency: an ACTIVE enrolment for this student + course already
  // satisfies the grant; also respect @@unique([studentId, cohortId]).
  const existingForCourse = await db.enrollment.findFirst({
    where: { studentId: profile.id, courseId: course.id, status: 'ACTIVE' },
  });
  if (existingForCourse) {
    return { enrollment: existingForCourse, created: false, studentProfileId: profile.id, cohortId: cohort.id, courseId: course.id };
  }
  const existingForCohort = await db.enrollment.findUnique({
    where: { studentId_cohortId: { studentId: profile.id, cohortId: cohort.id } },
  });
  if (existingForCohort) {
    return { enrollment: existingForCohort, created: false, studentProfileId: profile.id, cohortId: cohort.id, courseId: course.id };
  }

  const grantedAt = new Date();
  const enrollment = await db.enrollment.create({
    data: {
      studentId: profile.id,
      cohortId: cohort.id,
      courseId: course.id,
      status: 'ACTIVE',
      source: 'COMP',
      grantedById: input.actorUserId,
      grantedAt,
      grantReason: reason,
    },
  });

  await db.auditLog.create({
    data: {
      organizationId,
      actorId: input.actorUserId,
      actorType: 'USER',
      actorRole: input.actorRole,
      action: 'DSS_COMP_ENROLMENT_GRANTED',
      resourceType: 'Enrollment',
      resourceId: enrollment.id,
      reason,
      newState: 'ACTIVE',
      metadata: JSON.stringify({
        studentEmail: email,
        studentProfileId: profile.id,
        courseSlug,
        cohortId: cohort.id,
        source: 'COMP',
        amountNGN: 0,
      }),
    },
  });

  return { enrollment, created: true, studentProfileId: profile.id, cohortId: cohort.id, courseId: course.id };
}
