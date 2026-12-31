import { NextResponse } from 'next/server';
import { safePublicError, logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import { requireDssAdmin, hasSession } from '@/lib/dss/admin-guard';
import { loadFlagshipCourse, getFlagshipLoadStatus } from '@/lib/dss/flagship-loader';
import { DssContentError } from '@/lib/dss/sprint-loader';

/**
 * DSS Flagship content loader — admin-triggered (DSS LMS readiness
 * build, 11 Dec 2026). Twin of /api/dss/admin/load-sprint.
 *
 * GET  → read-only load status for the caller's organisation.
 * POST → publish/refresh the 8-week flagship curriculum (1 course /
 *        8 modules / 32 lessons + prerequisite chain) for the caller's
 *        organisation. Idempotent: safe to run repeatedly; never
 *        deletes content or touches student progress.
 *
 * Guard: session + OWNER/ADMIN membership of the session's own
 * organisation (or platform SUPER_ADMIN). The organisation is taken
 * from the session, never from the request.
 */

export async function GET() {
  const admin = await requireDssAdmin();
  if (!admin) {
    const signedIn = await hasSession();
    return NextResponse.json(
      { error: signedIn ? 'DSS admin access is required.' : 'Authentication required.' },
      { status: signedIn ? 403 : 401 },
    );
  }
  const status = await getFlagshipLoadStatus(db as any, admin.organizationId);
  return NextResponse.json({ success: true, status });
}

export async function POST() {
  const admin = await requireDssAdmin();
  if (!admin) {
    const signedIn = await hasSession();
    return NextResponse.json(
      { error: signedIn ? 'DSS admin access is required.' : 'Authentication required.' },
      { status: signedIn ? 403 : 401 },
    );
  }
  try {
    const summary = await loadFlagshipCourse(db as any, {
      organizationId: admin.organizationId,
      actorUserId: admin.userId,
    });
    return NextResponse.json({ success: true, summary });
  } catch (error) {
    if (error instanceof DssContentError) {
      const status = error.code === 'COURSE_SLUG_OTHER_ORG' ? 409 : 400;
      return NextResponse.json({ error: safePublicError(error, 'Something went wrong. Please try again.', status), code: error.code }, { status });
    }
    logApiError('Flagship content load failed:', error);
    return NextResponse.json({ error: 'Flagship content load failed.' }, { status: 500 });
  }
}
