import { NextResponse } from 'next/server';
import { safePublicError, logApiError } from '@/lib/apiGuard';
import { auth } from '@/lib/auth';
import { rateLimit } from '@/lib/rateLimit';
import { getClientDigest } from '@/lib/tenancy/digestService';

/**
 * Client visibility digest: scoreboard, next actions, blockers.
 * Membership + digest:view are re-checked in the service layer against
 * the database; the JWT organisation claim only selects the tenant.
 */
export async function GET(req: Request) {
  try {
    const session = await auth();
    const organizationId = (session as any)?.organizationId;
    if (!session?.user?.id || !organizationId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const limiter = await rateLimit(`workspace-digest:${session.user.id}`, 60, 10 * 60 * 1000);
    if (!limiter.allowed) {
      return NextResponse.json({ error: 'Too many requests. Please try again shortly.' }, { status: 429 });
    }

    const { searchParams } = new URL(req.url);
    const periodDaysParam = Number(searchParams.get('periodDays') ?? '7');
    const periodDays = Number.isFinite(periodDaysParam) ? periodDaysParam : 7;

    const digest = await getClientDigest({
      organizationId,
      userId: session.user.id,
      periodDays,
    });
    return NextResponse.json({ success: true, digest });
  } catch (err: any) {
    const rawMessage = typeof err?.message === 'string' ? err.message : '';
    const status = /not a member|Access Denied/i.test(rawMessage) ? 403 : 500;
    if (status === 500) logApiError('[Workspace Digest Error]:', err);
    return NextResponse.json({ error: safePublicError(err, 'Digest failed', status) }, { status });
  }
}
