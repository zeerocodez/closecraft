import { NextResponse } from 'next/server';
import { safePublicError, logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import { requireDssAdmin, hasSession } from '@/lib/dss/admin-guard';
import {
  listAdminCourses,
  createBuilderCourse,
  CourseBuilderError,
} from '@/lib/dss/course-builder';

/**
 * DSS course builder — admin only (Emmanuel, 11 Dec 2026).
 * GET  → every course in the admin's organisation (loader courses
 *        listed as locked, builder courses editable).
 * POST → create a new builder course (draft) from blank or the
 *        Sprint structure template.
 */

async function guard() {
  const admin = await requireDssAdmin();
  if (!admin) {
    const signedIn = await hasSession();
    return {
      error: NextResponse.json(
        { error: signedIn ? 'DSS admin access is required.' : 'Authentication required.' },
        { status: signedIn ? 403 : 401 },
      ),
    };
  }
  return { admin };
}

function failure(error: unknown) {
  if (error instanceof CourseBuilderError) {
    const status = error.code === 'NOT_FOUND' ? 404 : error.code === 'SLUG_TAKEN' ? 409 : 400;
    return NextResponse.json({ error: safePublicError(error, 'Something went wrong. Please try again.', status), code: error.code }, { status });
  }
  logApiError('DSS course builder failed:', error);
  return NextResponse.json(
    { error: 'The course builder could not finish that. If this is the first use, the database table may still need its one-time setup.' },
    { status: 500 },
  );
}

export async function GET() {
  const { admin, error } = await guard();
  if (error) return error;
  try {
    const result = await listAdminCourses(db as any, admin!.organizationId);
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    return failure(err);
  }
}

export async function POST(req: Request) {
  const { admin, error } = await guard();
  if (error) return error;
  try {
    const body = await req.json().catch(() => ({}));
    const created = await createBuilderCourse(db as any, {
      organizationId: admin!.organizationId,
      actorUserId: admin!.userId,
      title: body.title,
      slug: body.slug,
      description: body.description,
      tagline: body.tagline,
      outcome: body.outcome,
      durationWeeks: body.durationWeeks,
      level: body.level,
      priceNGN: body.priceNGN,
      instalmentOptions: body.instalmentOptions,
      template: body.template === 'sprint-structure' ? 'sprint-structure' : 'blank',
    });
    return NextResponse.json({ success: true, courseId: created.course.id, slug: created.course.slug });
  } catch (err) {
    return failure(err);
  }
}
