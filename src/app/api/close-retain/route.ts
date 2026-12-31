import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { safePublicError, requireWorkspaceMember } from '@/lib/apiGuard';
import { auth } from '@/lib/auth';
import { getCloseRetainOverview } from '@/lib/close-retain/service';
import { closerOwnerLabel, DSS_STAFFING_NOTE } from '@/lib/close-retain/staffing';

export async function GET() {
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
    const overview = await getCloseRetainOverview(organizationId);
    return NextResponse.json({
      success: true,
      ...overview,
      whoCloses: closerOwnerLabel(overview.staffing),
      dssStaffingNote: DSS_STAFFING_NOTE,
    });
  } catch (err) {
    const message = safePublicError(err, 'Failed to load close & retain overview', 500);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
