import { NextResponse } from 'next/server';
import { safePublicError, requireWorkspaceMember } from '@/lib/apiGuard';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { recordVerifiedSaleCommission, transitionCommissionStatus } from '@/lib/sales/commissionEngine';

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const organizationId = (session as any).organizationId;
    const dbUser = await db.user.findUnique({ where: { id: session.user.id }, select: { role: true } });
    const isSuperAdmin = dbUser?.role === 'SUPER_ADMIN' || dbUser?.role === 'OPERATOR';
    if (!isSuperAdmin && organizationId) {
      // Membership re-read (security phase 2).
      const guard = await requireWorkspaceMember(db, session);
      if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });
    }

    const commissions = await db.salesCommissionRecord.findMany({
      where: isSuperAdmin
        ? {}
        : {
            // Never let an undefined organisation claim widen the
            // filter to every workspace (security phase 2).
            OR: [
              ...(organizationId ? [{ organizationId }] : []),
              { representativeUserId: session.user.id },
            ],
          },
      orderBy: { createdAt: 'desc' },
      include: {
        organization: { select: { id: true, name: true } },
        agreement: { select: { serviceType: true, commissionModel: true } },
      },
    });

    return NextResponse.json({ commissions });
  } catch (error: any) {
    return NextResponse.json({ error: safePublicError(error, 'Failed to load commissions', 500) }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const dbUser = await db.user.findUnique({ where: { id: session.user.id }, select: { role: true } });
    const isSuperAdmin = dbUser?.role === 'SUPER_ADMIN' || dbUser?.role === 'OPERATOR';
    const body = await req.json().catch(() => null);

    if (!body) {
      return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
    }

    if (body.action === 'TRANSITION') {
      if (!isSuperAdmin && body.nextStatus !== 'DISPUTED') {
        return NextResponse.json({ error: 'Forbidden: Superadmin required for commission approval or payout' }, { status: 403 });
      }
      if (!isSuperAdmin) {
        // A dispute may only be raised by the representative on the
        // record or a current member of its workspace (phase 2) —
        // not by any signed-in user who learns a commission id.
        const rec = await db.salesCommissionRecord.findUnique({
          where: { id: body.commissionId },
          select: { organizationId: true, representativeUserId: true },
        });
        if (!rec) {
          return NextResponse.json({ error: 'Commission record not found.' }, { status: 404 });
        }
        if (rec.representativeUserId !== session.user.id) {
          const member = await db.organizationMember.findFirst({
            where: { userId: session.user.id, organizationId: rec.organizationId },
            select: { role: true },
          });
          if (!member) {
            return NextResponse.json({ error: 'Forbidden: Not a member of this workspace' }, { status: 403 });
          }
        }
      }
      const updated = await transitionCommissionStatus({
        commissionId: body.commissionId,
        actorId: session.user.id,
        nextStatus: body.nextStatus,
        payoutReference: body.payoutReference,
        reason: body.reason,
      });
      return NextResponse.json({ success: true, commission: updated });
    }

    if (!isSuperAdmin) {
      return NextResponse.json({ error: 'Forbidden: Only authorized admins can propose verified commissions' }, { status: 403 });
    }

    const record = await recordVerifiedSaleCommission({
      organizationId: body.organizationId,
      agreementId: body.agreementId,
      representativeUserId: body.representativeUserId,
      leadId: body.leadId,
      dealId: body.dealId,
      invoiceId: body.invoiceId,
      commissionType: body.commissionType || 'CLOSING',
      verifiedPaymentAmount: Number(body.verifiedPaymentAmount),
      proposedById: session.user.id,
      splitSharePercent: body.splitSharePercent,
    });

    return NextResponse.json({ success: true, commission: record }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ error: safePublicError(error, 'Commission action failed', 400) }, { status: 400 });
  }
}
