import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { safePublicError, requireWorkspaceMember } from '@/lib/apiGuard';
import { auth } from '@/lib/auth';
import { getOrganizationSegmentSummaries } from '@/lib/recovery/segmentationService';

export async function GET(req: Request) {
  try {
    const session = await auth();
    const organizationId = (session as any)?.organizationId;
    if (!session?.user?.id || !organizationId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    // Membership re-read (security phase 2): the JWT organisation claim
    // alone must not authorise access — a removed/demoted member loses
    // access immediately, not at token expiry.
    const guard = await requireWorkspaceMember(db, session);
    if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });

    const segments = await getOrganizationSegmentSummaries(organizationId);
    return NextResponse.json({ success: true, segments });
  } catch (err: any) {
    return NextResponse.json({ error: safePublicError(err, 'Failed to fetch segments', 500) }, { status: 500 });
  }
}
