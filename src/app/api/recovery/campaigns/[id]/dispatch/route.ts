import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { dispatchReactivationCampaign } from '@/lib/recovery/campaignService';
import { requireWorkspaceMember } from '@/lib/apiGuard';
import { rateLimit } from '@/lib/rateLimit';

/**
 * Dispatch a reactivation campaign to customers (security review,
 * 31 Dec 2026). Customer sends stay approval-gated inside the
 * service (customer approval + opt-out checks); this route now also
 * re-reads membership, restricts dispatch to Owner/Admin/Manager,
 * and rate limits it — previously any signed-in member with a live
 * JWT org claim could trigger a bulk customer send repeatedly.
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    const guard = await requireWorkspaceMember(db, session, ['OWNER', 'ADMIN', 'MANAGER']);
    if (!guard.ok) {
      return NextResponse.json({ error: guard.error }, { status: guard.status });
    }
    const { organizationId, userId } = guard.caller;

    const limiter = await rateLimit(`recovery-dispatch:${userId}`, 5, 60 * 1000);
    if (!limiter.allowed) {
      return NextResponse.json({ error: 'Too many dispatch attempts. Wait a minute and retry.' }, { status: 429 });
    }

    const { id: campaignId } = await params;
    if (!campaignId) {
      return NextResponse.json({ error: 'Missing campaignId' }, { status: 400 });
    }

    const result = await dispatchReactivationCampaign(campaignId, organizationId, userId);
    return NextResponse.json(result);
  } catch (err: any) {
    console.error('[API /recovery/campaigns/dispatch Error]:', err);
    // Service messages here are deliberate operator guidance
    // (approval/opt-out gates); anything else stays generic.
    const safe = typeof err?.message === 'string' && /approval|opted out|not found/i.test(err.message)
      ? err.message
      : 'Failed to dispatch campaign';
    return NextResponse.json({ error: safe }, { status: 500 });
  }
}
