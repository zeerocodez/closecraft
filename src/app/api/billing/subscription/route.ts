import { NextResponse } from 'next/server';
import { safePublicError, requireWorkspaceMember, logApiError } from '@/lib/apiGuard';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { assertWorkspacePermission } from '@/lib/permissions/matrix';
import { getOrCreateWorkspaceSubscription } from '@/lib/payments/subscription';
import { cancelWorkspaceSubscription, reactivateWorkspaceSubscription } from '@/lib/billing/stateMachine';

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const organizationId = (session as any).organizationId;
    if (!organizationId) {
      return NextResponse.json({ error: 'Missing organization context' }, { status: 400 });
    }
    // Membership re-read (security phase 2): the JWT organisation claim
    // alone must not authorise access — a removed/demoted member loses
    // access immediately, not at token expiry.
    const guard = await requireWorkspaceMember(db, session);
    if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });

    const [subscription, events, invoices, credits] = await Promise.all([
      getOrCreateWorkspaceSubscription(organizationId),
      db.subscriptionEvent.findMany({
        where: { organizationId },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
      db.bachsInvoice.findMany({
        where: { organizationId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      db.usageCredit.findMany({
        where: { organizationId, remainingUnits: { gt: 0 } },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return NextResponse.json({
      subscription,
      events,
      invoices,
      credits,
    });
  } catch (error: any) {
    return NextResponse.json({ error: safePublicError(error, 'Failed to load subscription', 500) }, { status: 500 });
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

    await assertWorkspacePermission(organizationId, session.user.id, 'billing:manage');

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || '').toUpperCase();

    if (action === 'CANCEL') {
      const updated = await cancelWorkspaceSubscription({
        organizationId,
        actorId: session.user.id,
        immediate: Boolean(body.immediate),
        reason: body.reason ? String(body.reason).slice(0, 200) : undefined,
      });
      // CC-07 cancellation confirmation (existed, never dispatched).
      try {
        const org = await db.organization.findUnique({ where: { id: organizationId } });
        const base = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || 'https://www.closecrafthq.com';
        const { sendTransactionalEmailEvent } = await import('@/lib/email/service');
        const { formatTrialDateTime } = await import('@/lib/marketing/trialLifecycle');
        await sendTransactionalEmailEvent({
          templateId: 'CC-07',
          recipientEmail: session.user.email as string,
          recipientName: session.user.name || undefined,
          organizationId,
          sourceEvent: 'subscription.cancelled',
          data: {
            first_name: session.user.name ? session.user.name.split(' ')[0] : undefined,
            workspace_name: org?.name || 'your workspace',
            access_end_datetime: updated.paidThroughDate
              ? formatTrialDateTime(updated.paidThroughDate)
              : 'the end of your paid period',
            recurring_disabled: true,
            billing_url: `${base}/billing`,
          },
        });
      } catch (emailErr) {
        logApiError('[Subscription] CC-07 dispatch failed:', emailErr);
      }
      return NextResponse.json({ success: true, subscription: updated });
    }

    if (action === 'REACTIVATE') {
      const updated = await reactivateWorkspaceSubscription({
        organizationId,
        actorId: session.user.id,
      });
      return NextResponse.json({ success: true, subscription: updated });
    }

    return NextResponse.json({ error: 'Unsupported subscription action' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ error: safePublicError(error, 'Subscription update failed', 400) }, { status: 400 });
  }
}
