import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { requireSuperAdmin } from '@/lib/apiSecurity';
import {
  canApproveToBench,
  isProviderStatus,
  scorecardTotal,
} from '@/lib/providers/application';

export const dynamic = 'force-dynamic';

/** GET /api/admin/providers?status=&category= — SUPER_ADMIN review queue. */
export async function GET(req: NextRequest) {
  const session = await auth();
  const adminCheck = await requireSuperAdmin(session);
  if (!adminCheck.authorized) return adminCheck.response;

  const status = req.nextUrl.searchParams.get('status') || undefined;
  const category = req.nextUrl.searchParams.get('category') || undefined;
  try {
    const applications = await db.serviceProviderApplication.findMany({
      where: {
        ...(status && isProviderStatus(status) ? { status } : {}),
        ...(category ? { category } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return NextResponse.json({ applications });
  } catch {
    return NextResponse.json(
      { error: 'Provider applications table is not available yet. Run the 20261229 migration.', applications: [] },
      { status: 503 },
    );
  }
}

/**
 * PATCH /api/admin/providers — update status / scorecard / notes.
 * APPROVED_BENCH is gated: complete scorecard, >=32/40, no zero.
 */
export async function PATCH(req: NextRequest) {
  const session = await auth();
  const adminCheck = await requireSuperAdmin(session);
  if (!adminCheck.authorized) return adminCheck.response;

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }
  const { id, status, scorecard, adminNotes } = body as Record<string, unknown>;
  if (typeof id !== 'string' || !id) {
    return NextResponse.json({ error: 'Application id is required.' }, { status: 400 });
  }
  if (status !== undefined && !isProviderStatus(status)) {
    return NextResponse.json({ error: 'Invalid status.' }, { status: 400 });
  }

  const existing = await db.serviceProviderApplication.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: 'Application not found.' }, { status: 404 });

  const nextScorecard = scorecard !== undefined ? scorecard : existing.scorecard;
  if (scorecard !== undefined && scorecard !== null && scorecardTotal(scorecard) === null) {
    return NextResponse.json(
      { error: 'Scorecard needs all 8 dimensions, each 0–5.' },
      { status: 400 },
    );
  }
  if (status === 'APPROVED_BENCH' && !canApproveToBench(nextScorecard)) {
    return NextResponse.json(
      { error: 'Bench approval needs a complete scorecard totalling at least 32/40 with no zero dimension.' },
      { status: 400 },
    );
  }

  const updated = await db.serviceProviderApplication.update({
    where: { id },
    data: {
      ...(status !== undefined ? { status: status as string } : {}),
      ...(scorecard !== undefined
        ? { scorecard: scorecard as never, scoreTotal: scorecardTotal(scorecard) }
        : {}),
      ...(adminNotes !== undefined
        ? { adminNotes: typeof adminNotes === 'string' ? adminNotes.slice(0, 4000) : null }
        : {}),
      reviewedById: session?.user?.id ?? null,
      reviewedAt: new Date(),
    },
  });
  return NextResponse.json({ application: updated });
}
