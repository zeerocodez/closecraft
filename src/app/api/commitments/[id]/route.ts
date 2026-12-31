import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { completeCommitment } from '@/lib/commitments/commitmentService';
import { requireWorkspaceMember, validateCommitmentUpdate, boundedString, MUTATING_MEMBER_ROLES, logApiError } from '@/lib/apiGuard';
import { rateLimit } from '@/lib/rateLimit';

/**
 * PATCH /api/commitments/[id] (security review, 31 Dec 2026).
 * Previously the general-update branch updated by id alone — any
 * signed-in user who knew/guessed another workspace's commitment id
 * could rewrite it (cross-tenant IDOR), with unvalidated
 * status/priority/assignee and raw error messages returned. Now:
 * membership re-read from the DB, commitment loaded org-scoped
 * (cross-tenant id = 404, nothing written), body validated through
 * the shared guard (unknown fields dropped), assignee must belong
 * to this workspace, rate limited, generic 500s.
 */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    const guard = await requireWorkspaceMember(db, session, MUTATING_MEMBER_ROLES);
    if (!guard.ok) {
      return NextResponse.json({ error: guard.error }, { status: guard.status });
    }
    const { organizationId, userId } = guard.caller;

    const limiter = await rateLimit(`commitment-update:${userId}`, 60, 60 * 1000);
    if (!limiter.allowed) {
      return NextResponse.json({ error: 'Too many updates. Wait a minute and retry.' }, { status: 429 });
    }

    const { id: commitmentId } = await params;
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }

    if ((body as any).action === 'COMPLETE') {
      const evidence = boundedString(
        (body as any).completionEvidence ?? 'Confirmed delivered by assigned sales rep.',
        'completionEvidence',
        2000,
        1
      );
      if (!evidence.ok) {
        return NextResponse.json({ error: evidence.error }, { status: 400 });
      }
      try {
        const updated = await completeCommitment({
          commitmentId,
          organizationId,
          completionEvidence: evidence.value,
          userId,
        });
        return NextResponse.json({ success: true, commitment: updated });
      } catch {
        return NextResponse.json({ error: 'Commitment not found in this workspace.' }, { status: 404 });
      }
    }

    const validated = validateCommitmentUpdate(body);
    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }
    const data = validated.value;

    // Tenant boundary: the commitment must belong to the caller's
    // workspace. A cross-tenant id is indistinguishable from missing.
    const existing = await db.customerCommitment.findFirst({
      where: { id: commitmentId, organizationId },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Commitment not found in this workspace.' }, { status: 404 });
    }

    // Assignee must be a member of this workspace — never an
    // arbitrary user id from another tenant.
    if (data.assignedUserId) {
      const assignee = await db.organizationMember.findFirst({
        where: { userId: data.assignedUserId, organizationId },
        select: { id: true },
      });
      if (!assignee) {
        return NextResponse.json(
          { error: 'Assigned person is not a member of this workspace.' },
          { status: 400 }
        );
      }
    }

    const updated = await db.customerCommitment.update({
      where: { id: existing.id },
      data,
    });

    return NextResponse.json({ success: true, commitment: updated });
  } catch (err) {
    logApiError('[API /commitments/[id] PATCH Error]:', err);
    return NextResponse.json({ error: 'Failed to update commitment' }, { status: 500 });
  }
}
