import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { safePublicError, requireWorkspaceMember, MUTATING_MEMBER_ROLES, logApiError } from '@/lib/apiGuard';
import { auth } from '@/lib/auth';
import { processInboundRecoveryResponse } from '@/lib/recovery/campaignService';

export async function POST(req: Request) {
  try {
    const session = await auth();
    const organizationId = (session as any)?.organizationId;
    if (!session?.user?.id || !organizationId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    // Membership re-read (security phase 2): the JWT organisation claim
    // alone must not authorise access — a removed/demoted member loses
    // access immediately, not at token expiry.
    const guard = await requireWorkspaceMember(db, session, MUTATING_MEMBER_ROLES);
    if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });

    const body = await req.json().catch(() => null);
    if (!body || !body.leadId || !body.messageText) {
      return NextResponse.json({ error: 'leadId and messageText are required' }, { status: 400 });
    }

    const result = await processInboundRecoveryResponse({
      organizationId,
      leadId: body.leadId,
      messageText: body.messageText
    });

    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    logApiError('[API /recovery/response Error]:', err);
    return NextResponse.json({ error: safePublicError(err, 'Failed to process recovery response', 500) }, { status: 500 });
  }
}
