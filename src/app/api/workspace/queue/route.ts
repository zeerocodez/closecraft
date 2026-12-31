import { NextResponse } from 'next/server';
import { safePublicError, logApiError } from '@/lib/apiGuard';
import { auth } from '@/lib/auth';
import { rateLimit } from '@/lib/rateLimit';
import {
  acknowledgeHandover,
  endShiftWithHandover,
  getSetterQueue,
  startShift,
} from '@/lib/tenancy/setterService';

/**
 * Remote setter queue + shift/handover endpoint.
 * GET  -> own queue (assigned + open pool), shift state, pending handover
 * POST -> { action: 'start-shift' | 'end-shift' | 'ack-handover',
 *           handoverNote?, toUserId? }
 * Membership + queue:work are re-checked in the service layer; viewers
 * and non-members are denied, setters never see another setter's queue.
 */
async function requireSession() {
  const session = await auth();
  const organizationId = (session as any)?.organizationId;
  if (!session?.user?.id || !organizationId) return null;
  return { organizationId: organizationId as string, userId: session.user.id as string };
}

function errorResponse(err: any) {
  const rawMessage = typeof err?.message === 'string' ? err.message : '';
  const status = /not a member|Access Denied/i.test(rawMessage)
    ? 403
    : /handover note|too long/i.test(rawMessage)
      ? 400
      : 500;
  if (status === 500) logApiError('[Workspace Queue Error]:', err);
  return NextResponse.json(
    { error: safePublicError(err, 'Queue request failed', status) },
    { status }
  );
}

export async function GET() {
  try {
    const ctx = await requireSession();
    if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const limiter = await rateLimit(`workspace-queue:${ctx.userId}`, 120, 10 * 60 * 1000);
    if (!limiter.allowed) {
      return NextResponse.json({ error: 'Too many requests. Please try again shortly.' }, { status: 429 });
    }
    const result = await getSetterQueue(ctx);
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireSession();
    if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const limiter = await rateLimit(`workspace-queue-write:${ctx.userId}`, 60, 10 * 60 * 1000);
    if (!limiter.allowed) {
      return NextResponse.json({ error: 'Too many requests. Please try again shortly.' }, { status: 429 });
    }

    const body = await req.json().catch(() => ({}));
    const action = body?.action;

    if (action === 'start-shift') {
      const result = await startShift(ctx);
      return NextResponse.json({ success: true, ...result });
    }
    if (action === 'end-shift') {
      const result = await endShiftWithHandover({
        ...ctx,
        handoverNote: typeof body?.handoverNote === 'string' ? body.handoverNote : null,
        toUserId: typeof body?.toUserId === 'string' ? body.toUserId : null,
      });
      return NextResponse.json({ success: true, ...result });
    }
    if (action === 'ack-handover') {
      const result = await acknowledgeHandover(ctx);
      return NextResponse.json({ success: true, ...result });
    }
    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (err) {
    return errorResponse(err);
  }
}
