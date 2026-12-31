import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { safePublicError, requireWorkspaceMember, logApiError } from '@/lib/apiGuard';
import { auth } from '@/lib/auth';
import { reviewMilestoneDeliverable } from '@/lib/growth/milestones';

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const userOrgId = (session as any).organizationId;

    if (!userOrgId) {
      return NextResponse.json(
        { error: 'Forbidden: You must belong to an organization to review deliverables.' },
        { status: 403 }
      );
    }

    // Membership re-read (security phase 2): JWT claim alone is not
    // enough — a removed member cannot review/approve deliverables.
    const guard = await requireWorkspaceMember(db, session);
    if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });

    const body = await req.json().catch(() => ({}));
    const { action, feedback, rating, reviewComment } = body;

    if (!action || !['APPROVE', 'REQUEST_REVISION'].includes(action)) {
      return NextResponse.json(
        { error: "Invalid action. Must be 'APPROVE' or 'REQUEST_REVISION'." },
        { status: 400 }
      );
    }

    const result = await reviewMilestoneDeliverable({
      milestoneId: id,
      reviewerUserId: session.user.id,
      organizationId: userOrgId,
      action,
      feedback,
      rating,
      reviewComment,
    });

    return NextResponse.json(result);
  } catch (err: any) {
    logApiError('[Growth Milestone Review Error]', err);
    return NextResponse.json(
      { error: safePublicError(err, 'Failed to review milestone deliverable.', 500) },
      { status: 500 }
    );
  }
}

