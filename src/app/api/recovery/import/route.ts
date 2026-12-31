import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { safePublicError, requireWorkspaceMember, MANAGER_MEMBER_ROLES, logApiError } from '@/lib/apiGuard';
import { auth } from '@/lib/auth';
import { executeLeadRecoveryImport } from '@/lib/recovery/importService';
import { rateLimit } from '@/lib/rateLimit';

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
    const guard = await requireWorkspaceMember(db, session, MANAGER_MEMBER_ROLES);
    if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });

    const limiter = await rateLimit(`recovery-import:${organizationId}`, 10, 60 * 1000);
    if (!limiter.allowed) {
      return NextResponse.json({ error: 'Rate limit exceeded. Please wait a moment.' }, { status: 429 });
    }

    const body = await req.json().catch(() => null);
    if (!body || !Array.isArray(body.leads) || body.leads.length === 0) {
      return NextResponse.json({ error: 'No valid leads provided' }, { status: 400 });
    }

    const fileName = body.fileName || 'imported_leads.csv';
    const format = body.format || 'CSV';

    const result = await executeLeadRecoveryImport({
      organizationId,
      userId: session.user.id,
      fileName,
      format,
      leads: body.leads
    });

    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    logApiError('[API /recovery/import Error]:', err);
    return NextResponse.json({ error: safePublicError(err, 'Failed to import recovery leads', 500) }, { status: 500 });
  }
}
