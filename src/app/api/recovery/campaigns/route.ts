import { NextResponse } from 'next/server';
import { safePublicError, requireWorkspaceMember, MANAGER_MEMBER_ROLES, logApiError } from '@/lib/apiGuard';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { createReactivationCampaign } from '@/lib/recovery/campaignService';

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

    const campaigns = await db.reactivationCampaign.findMany({
      where: { organizationId },
      include: {
        _count: {
          select: { messages: true }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    return NextResponse.json({ success: true, campaigns });
  } catch (err: any) {
    return NextResponse.json({ error: safePublicError(err, 'Failed to fetch campaigns', 500) }, { status: 500 });
  }
}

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

    const body = await req.json().catch(() => null);
    if (!body || !body.name || !body.targetSegment) {
      return NextResponse.json({ error: 'Campaign name and targetSegment are required' }, { status: 400 });
    }

    const { assertEntitlementLimit, recordMeteredUsage } = await import('@/lib/billing/entitlements');
    await assertEntitlementLimit(organizationId, 'CAMPAIGNS');

    const result = await createReactivationCampaign({
      organizationId,
      userId: session.user.id,
      name: body.name,
      targetSegment: body.targetSegment,
      channel: body.channel || 'WHATSAPP',
      tone: body.tone || 'PROFESSIONAL',
      customMessagePrompt: body.customMessagePrompt,
      leadSource: body.leadSource,
      consentConfirmed: Boolean(body.consentConfirmed),
    });

    await recordMeteredUsage({
      organizationId,
      type: 'CAMPAIGN',
      units: 1,
    }).catch(() => {});

    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    logApiError('[API /recovery/campaigns Error]:', err);
    return NextResponse.json({ error: safePublicError(err, 'Failed to create campaign', 500) }, { status: 500 });
  }
}
