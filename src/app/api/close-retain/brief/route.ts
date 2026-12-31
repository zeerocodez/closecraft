import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { safePublicError, requireWorkspaceMember } from '@/lib/apiGuard';
import { auth } from '@/lib/auth';
import { getLeadCallBrief } from '@/lib/close-retain/service';

export async function GET(req: Request) {
  try {
    const session = await auth();
    const organizationId = (session as { organizationId?: string } | null)?.organizationId;
    if (!session?.user?.id || !organizationId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    // Membership re-read (security phase 2): the JWT organisation claim
    // alone must not authorise access — a removed/demoted member loses
    // access immediately, not at token expiry.
    const guard = await requireWorkspaceMember(db, session);
    if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });
    const leadId = new URL(req.url).searchParams.get('leadId');
    if (!leadId) {
      return NextResponse.json({ error: 'leadId is required' }, { status: 400 });
    }
    // Tenant-scoped lookup: a lead from another workspace is a 404, not a leak.
    const result = await getLeadCallBrief(organizationId, leadId);
    if (!result) {
      return NextResponse.json({ error: 'Lead not found in this workspace' }, { status: 404 });
    }
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    const message = safePublicError(err, 'Failed to build call brief', 500);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
