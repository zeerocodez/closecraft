import { NextResponse } from 'next/server';
import { safePublicError, logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import { requireDssAdmin, hasSession } from '@/lib/dss/admin-guard';
import {
  getBuilderCourseDetail,
  updateBuilderCourse,
  setBuilderCourseStatus,
  mutateBuilderContent,
  CourseBuilderError,
} from '@/lib/dss/course-builder';

/**
 * One builder course — admin only.
 * GET   → course + catalogue + modules/lessons for the editor.
 * PATCH → { kind: 'course' | 'status' | 'content', … } mutations.
 * Loader-managed courses (Sprint/Flagship) refuse every edit here.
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
    const status = error.code === 'NOT_FOUND' ? 404 : 400;
    return NextResponse.json({ error: safePublicError(error, 'Something went wrong. Please try again.', status), code: error.code }, { status });
  }
  logApiError('DSS course builder failed:', error);
  return NextResponse.json(
    { error: 'The course builder could not finish that. Please try again.' },
    { status: 500 },
  );
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { admin, error } = await guard();
  if (error) return error;
  try {
    const { id } = await params;
    const detail = await getBuilderCourseDetail(db as any, admin!.organizationId, id);
    return NextResponse.json({ success: true, ...detail });
  } catch (err) {
    return failure(err);
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { admin, error } = await guard();
  if (error) return error;
  try {
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const base = {
      organizationId: admin!.organizationId,
      actorUserId: admin!.userId,
      courseId: id,
    };
    let detail;
    if (body.kind === 'status') {
      detail = await setBuilderCourseStatus(db as any, {
        ...base,
        status: body.status === 'PUBLISHED' ? 'PUBLISHED' : 'DRAFT',
      });
    } else if (body.kind === 'content') {
      detail = await mutateBuilderContent(db as any, {
        ...base,
        action: body.action,
        moduleId: body.moduleId,
        lessonId: body.lessonId,
        title: body.title,
        description: body.description,
        body: body.body,
        direction: body.direction === 'up' ? 'up' : 'down',
      });
    } else {
      detail = await updateBuilderCourse(db as any, {
        ...base,
        title: body.title,
        description: body.description,
        tagline: body.tagline,
        outcome: body.outcome,
        durationWeeks: body.durationWeeks,
        level: body.level,
        priceNGN: body.priceNGN,
        instalmentOptions: body.instalmentOptions,
      });
    }
    return NextResponse.json({ success: true, ...detail });
  } catch (err) {
    return failure(err);
  }
}
