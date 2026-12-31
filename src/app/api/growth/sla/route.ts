import { NextRequest, NextResponse } from 'next/server';
import { safePublicError, logApiError } from '@/lib/apiGuard';
import { auth } from '@/lib/auth';
import { resolveCaller } from '@/lib/apiSecurity';
import { monitorProjectRequestSlas } from '@/lib/growth/matching';

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { role } = await resolveCaller(session);
    const isAuthorized = role === 'OPERATOR' || role === 'SUPER_ADMIN' || role === 'ADMIN';

    if (!isAuthorized) {
      return NextResponse.json(
        { error: 'Forbidden: Only operators and administrators can view SLA monitoring reports.' },
        { status: 403 }
      );
    }

    const report = await monitorProjectRequestSlas();

    return NextResponse.json({
      success: true,
      report,
    });
  } catch (err: any) {
    logApiError('[Growth SLA Monitor Error]', err);
    return NextResponse.json(
      { error: safePublicError(err, 'Failed to generate SLA monitor report.', 500) },
      { status: 500 }
    );
  }
}

