import { NextResponse } from 'next/server';
import { safePublicError, requireWorkspaceMember, MUTATING_MEMBER_ROLES, logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { generateLeadBrief } from '@/lib/ai/leadBrief';
import { getAiSettings } from '@/lib/ai/settings';
import { rateLimit } from '@/lib/rateLimit';

/**
 * AI lead briefs (Phase AI-2).
 *
 * POST { leadId } -> { summary, leadWants, blockers, nextStep, source }
 *
 * Tenant isolation: the organisation comes from the session, never the
 * request, and the lead must belong to it. Read-only — the brief is
 * generated on demand and never stored or sent anywhere.
 */
export async function POST(request: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id || !session.organizationId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const organizationId = session.organizationId;
    // Membership re-read (security phase 2): the JWT organisation claim
    // alone must not authorise access — a removed/demoted member loses
    // access immediately, not at token expiry.
    const guard = await requireWorkspaceMember(db, session, MUTATING_MEMBER_ROLES);
    if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });

    const limiter = await rateLimit(`ai-brief:${session.user.id}`, 30, 5 * 60 * 1000);
    if (!limiter.allowed) {
      return NextResponse.json({ error: 'Too many AI requests. Please wait a moment.' }, { status: 429 });
    }

    // AI_OPS entitlement gate + metering, at parity with draft-reply:
    // briefs previously bypassed the workspace AI allowance entirely.
    const { assertEntitlementLimit, recordMeteredUsage } = await import('@/lib/billing/entitlements');
    try {
      await assertEntitlementLimit(organizationId, 'AI_REQUESTS');
    } catch (err: any) {
      return NextResponse.json(
        { error: safePublicError(err, 'AI briefs are not available on your current plan.', 403) },
        { status: 403 }
      );
    }

    // AI-3b: honour the workspace's lead-briefs toggle.
    const aiSettings = await getAiSettings(organizationId);
    if (!aiSettings.leadBriefs) {
      return NextResponse.json(
        { error: 'AI conversation briefs are turned off for this workspace. An owner or admin can turn them back on in Settings → AI Qualification & Intent Rules.' },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    const leadId = body?.leadId;
    if (!leadId || typeof leadId !== 'string') {
      return NextResponse.json({ error: 'Missing required field: leadId' }, { status: 400 });
    }

    const lead = await db.lead.findFirst({
      where: { id: leadId, organizationId },
      select: {
        id: true,
        name: true,
        source: true,
        status: true,
        message: true,
        aiAssessment: true,
        nextStepsRecommendation: true,
        nextAction: true,
        organization: { select: { name: true } },
        conversations: {
          orderBy: { updatedAt: 'desc' },
          take: 1,
          select: { id: true },
        },
      },
    });
    if (!lead) {
      return NextResponse.json({ error: 'Lead not found' }, { status: 404 });
    }

    let messages: { senderType: string; content: string }[] = [];
    const conversationId = lead.conversations[0]?.id;
    if (conversationId) {
      const recent = await db.message.findMany({
        where: { conversationId },
        orderBy: { createdAt: 'desc' },
        take: 14,
        select: { senderType: true, content: true },
      });
      messages = recent.reverse();
    }
    if (messages.length === 0 && lead.message) {
      messages = [{ senderType: 'PROSPECT', content: lead.message }];
    }

    const brief = await generateLeadBrief({
      businessName: lead.organization?.name || 'our team',
      leadName: lead.name,
      leadSource: lead.source,
      leadStatus: lead.status,
      aiAssessment: lead.aiAssessment,
      nextStepsRecommendation: lead.nextStepsRecommendation,
      nextAction: lead.nextAction,
      messages,
    });

    if (brief.source === 'AI') {
      await recordMeteredUsage({
        organizationId,
        type: 'AI_REQUEST',
        units: 1,
        estimatedProviderCostUsd: 0.002,
      }).catch(() => {});
    }

    return NextResponse.json(brief);
  } catch (error) {
    logApiError('[API /ai/lead-brief Error]:', error);
    return NextResponse.json({ error: 'Failed to generate a brief' }, { status: 500 });
  }
}
