/**
 * Paid DSS enrolment activation (DSS LMS readiness build, 11 Dec 2026).
 *
 * The audit found the paid path broken at its final step: checkout took
 * payment via Paystack and the webhook confirmed the discount and sent
 * receipt/enrolment emails — but nothing ever created an Enrollment
 * row, so a paying student got no course access from the payment.
 *
 * This service is the missing step. The Paystack webhook (the billing
 * source of truth, signature-verified) calls it on charge.success for
 * DSS programme payments. It:
 * - maps the purchased product to its LMS course (all current flagship
 *   products — Setters Route, Closers Route, Internship Track, Both
 *   Routes bundle — deliver through the 8-week flagship course);
 * - verifies the charged amount against the checkout metadata (full
 *   payable, or instalment 1 when splitting) and refuses to enrol on a
 *   mismatch, leaving it for manual review;
 * - ensures the course content is published (idempotent flagship
 *   loader) so a paid enrolment never lands in an empty school;
 * - find-or-creates the StudentProfile under the course-owning
 *   organisation and an ACTIVE Enrollment with source 'PAID';
 * - is idempotent: a webhook retry, or instalment 2 landing later,
 *   returns the existing enrolment instead of duplicating it;
 * - writes an AuditLog row (DSS_PAID_ENROLMENT_ACTIVATED) carrying the
 *   payment reference.
 *
 * Self-serve checkout (11 Dec 2026): if no account exists for the
 * paying email, one is created for that email with no usable
 * password, enrolment activates immediately, and a one-time claim
 * token is returned so the caller can email the set-password link
 * (Pay → check your email → set password → start Lesson 1). An
 * existing account with the same email is enrolled into — never a
 * duplicate. Amounts are never recorded as paid here beyond the
 * audit metadata; Paystack remains the record.
 */

import { FLAGSHIP_COURSE_SLUG } from './flagship-content';
import { loadFlagshipCourse } from './flagship-loader';
import { SPRINT_COURSE_SLUG } from './sprint-content';
import { loadSprintCourse } from './sprint-loader';
import { STARTER_COURSE_SLUG } from './starter-content';
import { loadStarterCourse } from './starter-loader';
import { resolveDssOrganizationId } from './home-org';
import { dssTrackForProductSlug } from './student-account';
import { placeEnrollment, recordFunnelEvent } from './cohort-service';
import { createClaimToken } from './account-claim';
import crypto from 'crypto';

/** DSS checkout product → LMS course that delivers it. */
export const DSS_PRODUCT_COURSE_SLUGS: Record<string, string> = {
  'dss-starter': STARTER_COURSE_SLUG,
  'dss-career-sprint': SPRINT_COURSE_SLUG,
  'dss-setters-route': FLAGSHIP_COURSE_SLUG,
  'dss-closers-route': FLAGSHIP_COURSE_SLUG,
  'dss-live-roleplay-internship': FLAGSHIP_COURSE_SLUG,
  'dss-both-routes': FLAGSHIP_COURSE_SLUG,
};

export const PAID_FLAGSHIP_COHORT_NAME =
  'Digital Sales School — 8-Week Flagship — Open Cohort';
export const PAID_SPRINT_COHORT_NAME =
  'Digital Sales School — 4-Week Career Sprint — Open Cohort';
export const PAID_STARTER_COHORT_NAME =
  'Digital Sales School — DSS Starter — Open Cohort';

export type PaidEnrolmentDb = {
  course: {
    findUnique: (args: any) => Promise<any>;
    create: (args: any) => Promise<any>;
    update: (args: any) => Promise<any>;
  };
  module: {
    findFirst: (args: any) => Promise<any>;
    findMany: (args: any) => Promise<any[]>;
    create: (args: any) => Promise<any>;
    update: (args: any) => Promise<any>;
    count: (args: any) => Promise<number>;
  };
  lesson: {
    findFirst: (args: any) => Promise<any>;
    create: (args: any) => Promise<any>;
    update: (args: any) => Promise<any>;
    count: (args: any) => Promise<number>;
  };
  modulePrerequisite: {
    findUnique: (args: any) => Promise<any>;
    create: (args: any) => Promise<any>;
  };
  organization: { findFirst: (args: any) => Promise<any> };
  user: { findUnique: (args: any) => Promise<any>; create?: (args: any) => Promise<any> };
  dssClaimToken?: { create: (args: any) => Promise<any> };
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
  dssCourseCatalogue?: { findUnique: (args: any) => Promise<any> };
};

export type PaidActivationResult =
  | {
      activated: true;
      created: boolean;
      enrollmentId: string;
      courseId: string;
      studentProfileId: string;
      /** True when checkout created the account (claim email needed). */
      accountCreated?: boolean;
      /** One-time set-password token, only when accountCreated. */
      claimToken?: string | null;
      placement?: { placed: boolean; status: string; cohortId?: string; podId?: string; message: string } | null;
    }
  | {
      activated: false;
      reason: 'UNKNOWN_PRODUCT' | 'AMOUNT_MISMATCH' | 'USER_NOT_FOUND' | 'NO_ORGANISATION';
    };

export async function activatePaidEnrolment(
  db: PaidEnrolmentDb,
  input: {
    email: string;
    productSlug?: string | null;
    reference: string;
    /** Charged amount in integer kobo, as reported by Paystack. */
    amountKobo: number;
    metadata?: Record<string, any> | null;
    /** Audit label for admin-verified external sales (Nestuge/Selar). */
    paymentProviderLabel?: string;
  },
): Promise<PaidActivationResult> {
  const email = (input.email || '').trim().toLowerCase();
  const productSlug = input.productSlug || input.metadata?.productSlug || '';
  // Builder courses (11 Dec 2026): a published course created in the
  // admin course builder sells under its own slug and enrols into
  // itself — no code change per course. Draft/unpublished builder
  // courses never activate.
  let courseSlug = DSS_PRODUCT_COURSE_SLUGS[productSlug];
  let builderCourse: any = null;
  if (!courseSlug && productSlug && db.dssCourseCatalogue) {
    try {
      const course = await db.course.findUnique({ where: { slug: productSlug } });
      if (course) {
        const catalogue = await db.dssCourseCatalogue.findUnique({
          where: { courseId: course.id },
        });
        if (catalogue?.status === 'PUBLISHED') {
          builderCourse = course;
          courseSlug = course.slug;
        }
      }
    } catch {
      // Catalogue table not migrated yet — builder products stay unknown.
    }
  }
  if (!courseSlug) {
    return { activated: false, reason: 'UNKNOWN_PRODUCT' };
  }

  // Amount verification against checkout metadata. Instalment checkouts
  // charge instalment 1 now; full checkouts charge the payable total.
  // When metadata carries neither figure (legacy/manual charges), the
  // signed webhook amount is accepted as the billing record.
  const meta = input.metadata || {};
  const expectedKobo =
    typeof meta.instalmentAmountKobo === 'number'
      ? meta.instalmentAmountKobo
      : typeof meta.payableNGN === 'number'
        ? Math.round(meta.payableNGN * 100)
        : null;
  if (expectedKobo !== null && input.amountKobo !== expectedKobo) {
    return { activated: false, reason: 'AMOUNT_MISMATCH' };
  }

  let user = email ? await db.user.findUnique({ where: { email } }) : null;
  let accountCreated = false;
  if (!user) {
    if (!email || !db.user.create) {
      return { activated: false, reason: 'USER_NOT_FOUND' };
    }
    // Self-serve: create the account for the paying email. Random
    // unusable password hash — access comes from the claim link,
    // which also verifies the inbox. Typo guard: the claim email is
    // the only key, and it goes to the address that paid.
    const learnerName = typeof meta.learnerName === 'string' && meta.learnerName.trim()
      ? meta.learnerName.trim()
      : email.split('@')[0];
    user = await db.user.create({
      data: {
        email,
        name: learnerName,
        passwordHash: `claim-pending:${crypto.randomBytes(24).toString('hex')}`,
        emailVerified: null,
      },
    });
    accountCreated = true;
  }
  const claimToken = accountCreated ? await createClaimToken(db as any, user.id) : null;

  // Organisation: the course owner when published; otherwise the DSS
  // home organisation resolution used by the trainee area.
  const existingCourse = await db.course.findUnique({ where: { slug: courseSlug } });
  const organizationId =
    existingCourse?.organizationId ??
    (await resolveDssOrganizationId(db as any, null));
  if (!organizationId) {
    return { activated: false, reason: 'NO_ORGANISATION' };
  }

  // Ensure the school is loaded before enrolling anyone into it.
  // Builder courses already exist as authored — no loader runs.
  const { courseId } = builderCourse
    ? { courseId: builderCourse.id }
    : courseSlug === STARTER_COURSE_SLUG
      ? await loadStarterCourse(db as any, { organizationId, actorUserId: user.id })
      : courseSlug === SPRINT_COURSE_SLUG
        ? await loadSprintCourse(db as any, { organizationId, actorUserId: user.id })
        : await loadFlagshipCourse(db as any, { organizationId, actorUserId: user.id });

  let profile = await db.studentProfile.findUnique({ where: { userId: user.id } });
  if (!profile) {
    profile = await db.studentProfile.create({
      data: {
        userId: user.id,
        organizationId,
        track: dssTrackForProductSlug(productSlug),
      },
    });
  }

  // Idempotency: an ACTIVE enrolment for this student + course already
  // satisfies the payment (webhook retry, instalment 2, re-purchase).
  const existing = await db.enrollment.findFirst({
    where: { studentId: profile.id, courseId, status: 'ACTIVE' },
  });
  if (existing) {
    return {
      activated: true,
      created: false,
      enrollmentId: existing.id,
      courseId,
      studentProfileId: profile.id,
      accountCreated,
      claimToken,
    };
  }

  const cohortName = builderCourse
    ? `${builderCourse.title} — Open Cohort`
    : courseSlug === STARTER_COURSE_SLUG
      ? PAID_STARTER_COHORT_NAME
      : courseSlug === SPRINT_COURSE_SLUG
        ? PAID_SPRINT_COHORT_NAME
        : PAID_FLAGSHIP_COHORT_NAME;
  let cohort = await db.cohort.findFirst({
    where: { organizationId, name: cohortName },
  });
  if (!cohort) {
    cohort = await db.cohort.create({
      data: { name: cohortName, organizationId, startDate: new Date() },
    });
  }

  // Respect @@unique([studentId, cohortId]): a prior enrolment row in
  // this cohort (e.g. dropped) is returned rather than duplicated.
  const existingForCohort = await db.enrollment.findUnique({
    where: { studentId_cohortId: { studentId: profile.id, cohortId: cohort.id } },
  });
  if (existingForCohort) {
    return {
      activated: true,
      created: false,
      enrollmentId: existingForCohort.id,
      courseId,
      studentProfileId: profile.id,
    };
  }

  const enrollment = await db.enrollment.create({
    data: {
      studentId: profile.id,
      cohortId: cohort.id,
      courseId,
      status: 'ACTIVE',
      source: 'PAID',
    },
  });

  // Digital product: self-serve cohort/pod placement on payment
  // (cap/waitlist automatic). Failure never blocks access — it lands
  // in the admin exception queue instead.
  let placement: any = null;
  try {
    // Starter is self-paced with no mentor, pod or live clinic, so it
    // is never placed into a cohort/pod (placement would also move the
    // enrolment into the first open cohort, which may be Sprint's).
    if (courseSlug !== STARTER_COURSE_SLUG) {
      placement = await placeEnrollment(db as any, {
        enrollmentId: enrollment.id, organizationId,
        programme: builderCourse ? courseSlug : courseSlug === SPRINT_COURSE_SLUG ? 'SPRINT' : 'FLAGSHIP',
      });
    }
    await recordFunnelEvent(db as any, {
      organizationId, event: 'DSS_FUNNEL_PAY', resourceId: enrollment.id,
      metadata: { productSlug, amountKobo: input.amountKobo },
    });
  } catch (err) {
    console.warn('[DSS] cohort placement deferred to admin exceptions', err);
  }

  await db.auditLog.create({
    data: {
      organizationId,
      actorId: user.id,
      actorType: 'SYSTEM',
      action: 'DSS_PAID_ENROLMENT_ACTIVATED',
      resourceType: 'Enrollment',
      resourceId: enrollment.id,
      reason: `${input.paymentProviderLabel || 'Paystack'} charge ${input.reference} for ${productSlug}`,
      newState: 'ACTIVE',
      metadata: JSON.stringify({
        studentEmail: email,
        studentProfileId: profile.id,
        productSlug,
        courseSlug,
        cohortId: cohort.id,
        paymentReference: input.reference,
        amountKobo: input.amountKobo,
        source: 'PAID',
      }),
    },
  });

  return {
    activated: true,
    created: true,
    enrollmentId: enrollment.id,
    courseId,
    studentProfileId: profile.id,
    accountCreated,
    claimToken,
    placement,
  };
}
