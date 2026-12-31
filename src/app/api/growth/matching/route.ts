import { NextRequest, NextResponse } from 'next/server';
import { safePublicError, logApiError } from '@/lib/apiGuard';
import { auth } from '@/lib/auth';
import { resolveCaller } from '@/lib/apiSecurity';
import { rankEligiblePartnersForProject } from '@/lib/growth/matching';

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
        { error: 'Forbidden: Only operators and administrators can access partner matching.' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const projectRequestId = searchParams.get('projectRequestId');

    if (!projectRequestId) {
      return NextResponse.json(
        { error: 'Missing required parameter: projectRequestId' },
        { status: 400 }
      );
    }

    const rankedMatches = await rankEligiblePartnersForProject(projectRequestId);

    return NextResponse.json({
      success: true,
      projectRequestId,
      matchCount: rankedMatches.length,
      matches: rankedMatches,
    });
  } catch (err: any) {
    logApiError('[Growth Partner Matching Error]', err);
    return NextResponse.json(
      { error: safePublicError(err, 'Failed to match partners for project request.', 500) },
      { status: 500 }
    );
  }
}

