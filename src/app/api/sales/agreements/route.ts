import { NextResponse } from 'next/server';
import { safePublicError, requireWorkspaceMember } from '@/lib/apiGuard';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { createSalesEngagementAgreement } from '@/lib/sales/commissionEngine';

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const organizationId = (session as any).organizationId;
    const dbUser = await db.user.findUnique({ where: { id: session.user.id }, select: { role: true } });
    const isSuperAdmin = dbUser?.role === 'SUPER_ADMIN' || dbUser?.role === 'OPERATOR';
    if (!isSuperAdmin) {
      // Membership re-read (security phase 2); also closes the
      // no-organisation-claim case, where an undefined filter would
      // have listed every workspace's agreements.
      const guard = await requireWorkspaceMember(db, session);
      if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });
    }

    const agreements = await db.salesEngagementAgreement.findMany({
      where: isSuperAdmin ? {} : { organizationId },
      orderBy: { createdAt: 'desc' },
      include: {
        organization: { select: { id: true, name: true } },
        _count: { select: { commissions: true } },
      },
    });

    return NextResponse.json({ agreements });
  } catch (error: any) {
    return NextResponse.json({ error: safePublicError(error, 'Failed to load agreements', 500) }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const organizationId = (session as any).organizationId;
    if (!organizationId) {
      return NextResponse.json({ error: 'Missing organization context' }, { status: 400 });
    }

    const body = await req.json().catch(() => null);
    if (!body) {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }

    const agreement = await createSalesEngagementAgreement(session.user.id, {
      ...body,
      organizationId,
    });

    return NextResponse.json({ success: true, agreement }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ error: safePublicError(error, 'Failed to create sales engagement agreement', 400) }, { status: 400 });
  }
}
