import { NextResponse } from 'next/server';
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
    const overview = await getCloseRetainOverview(organizationId);
    return NextResponse.json({
      success: true,
      ...overview,
      whoCloses: closerOwnerLabel(overview.staffing),
      dssStaffingNote: DSS_STAFFING_NOTE,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load close & retain overview';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
