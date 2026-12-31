import { NextResponse } from 'next/server';
import { safePublicError, logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import { requireDssAdmin, hasSession } from '@/lib/dss/admin-guard';
import { grantCompEnrolment, CompEnrolmentError } from '@/lib/dss/comp-enrolment';
import { SPRINT_COURSE_SLUG } from '@/lib/dss/sprint-content';
import { FLAGSHIP_COURSE_SLUG } from '@/lib/dss/flagship-content';

/**
 * DSS admin comp (₦0) enrolment (Platform Upgrade Phase 1).
 *
 * POST { email, reason, courseSlug? } → enrols an EXISTING user into a
 * published course as a COMP enrolment: Enrollment.source = 'COMP' with
 * grantedBy/grantedAt/grantReason set, plus an AuditLog row. No payment
 * record is created and the billing path is never touched.
 *
 * Guard: session + OWNER/ADMIN membership of the session's own
 * organisation (or platform SUPER_ADMIN). Organisation comes from the
 * session, never from the request body.
 */

const STATUS_BY_CODE: Record<string, number> = {
  VALIDATION: 400,
  ADMIN_CONTEXT_REQUIRED: 403,
  COURSE_OTHER_ORG: 403,
  STUDENT_OTHER_ORG: 403,
  COURSE_NOT_FOUND: 404,
  STUDENT_NOT_FOUND: 404,
};

export async function POST(req: Request) {
  const admin = await requireDssAdmin();
  if (!admin) {
    const signedIn = await hasSession();
    return NextResponse.json(
      { error: signedIn ? 'DSS admin access is required.' : 'Authentication required.' },
      { status: signedIn ? 403 : 401 },
    );
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  try {
    // 'both' grants bundle-level demo access: Sprint + Flagship.
    const slugs =
      body?.courseSlug === 'both'
        ? [SPRINT_COURSE_SLUG, FLAGSHIP_COURSE_SLUG]
        : [body?.courseSlug || undefined];
    const results = [];
    for (const courseSlug of slugs) {
      results.push(
        await grantCompEnrolment(db as any, {
          organizationId: admin.organizationId,
          actorUserId: admin.userId,
          actorRole: admin.role,
          studentEmail: body?.email,
          reason: body?.reason,
          courseSlug,
        }),
      );
    }
    const [first] = results;
    return NextResponse.json({
      success: true,
      created: results.some((r) => r.created),
      enrollmentId: first.enrollment.id,
      enrollmentIds: results.map((r) => r.enrollment.id),
      studentProfileId: first.studentProfileId,
      cohortId: first.cohortId,
      courseId: first.courseId,
      source: 'COMP',
    });
  } catch (error) {
    if (error instanceof CompEnrolmentError) {
      return NextResponse.json(
        { error: safePublicError(error, 'Something went wrong. Please try again.', STATUS_BY_CODE[error.code] ?? 400), code: error.code },
        { status: STATUS_BY_CODE[error.code] ?? 400 },
      );
    }
    logApiError('Comp enrolment failed:', error);
    return NextResponse.json({ error: 'Comp enrolment failed.' }, { status: 500 });
  }
}
