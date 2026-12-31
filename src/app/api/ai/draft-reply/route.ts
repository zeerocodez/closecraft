import { NextResponse } from 'next/server';
import { safePublicError, requireWorkspaceMember, MUTATING_MEMBER_ROLES, logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { draftReply, type DraftPurpose } from '@/lib/ai/draftReply';
import { getAiSettings } from '@/lib/ai/settings';
import { rateLimit } from '@/lib/rateLimit';

/**
 * AI Copilot drafting (Phase AI-1).
 *
 * POST { leadId, purpose: 'REPLY' | 'FOLLOW_UP' } -> { draft, source }
 *
 * Tenant isolation: the organisation comes from the session, never the
 * request, and the lead must belong to it. The endpoint only drafts —
 * sending stays with the human through the normal messages route.
 *
 * AI_OPS entitlement: like the qualification engine, drafting asserts
 * the workspace's AI allowance before any AI work happens and meters
 * each real provider call. A workspace that is out of allowance (or
 * whose subscription is inactive) gets a 403 with the entitlement
 * message — no draft is produced.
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

    const limiter = await rateLimit(`ai-draft:${session.user.id}`, 30, 5 * 60 * 1000);
    if (!limiter.allowed) {
      return NextResponse.json({ error: 'Too many AI requests. Please wait a moment.' }, { status: 429 });
    }

    // AI-3b: honour the workspace's drafting toggle.
    const aiSettings = await getAiSettings(organizationId);
    if (!aiSettings.draftReplies) {
      return NextResponse.json(
        { error: 'AI drafting is turned off for this workspace. An owner or admin can turn it back on in Settings → AI Qualification & Intent Rules.' },
        { status: 403 }
      );
    }

    // AI_OPS entitlement gate — the same assert the qualification
    // engine runs before AI work. Denial (limit reached, or the
    // subscription/trial is inactive) returns the entitlement message
    // as a 403 and no draft is produced.
    const { assertEntitlementLimit, recordMeteredUsage } = await import('@/lib/billing/entitlements');
    try {
      await assertEntitlementLimit(organizationId, 'AI_REQUESTS');
    } catch (err: any) {
      return NextResponse.json(
        { error: safePublicError(err, 'AI drafting is not available on your current plan.', 403) },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    const leadId = body?.leadId;
    if (!leadId || typeof leadId !== 'string') {
      return NextResponse.json({ error: 'Missing required field: leadId' }, { status: 400 });
    }
    const purpose: DraftPurpose = body?.purpose === 'FOLLOW_UP' ? 'FOLLOW_UP' : 'REPLY';

    const lead = await db.lead.findFirst({
      where: { id: leadId, organizationId },
      select: {
        id: true,
        name: true,
        source: true,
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
        take: 12,
        select: { senderType: true, content: true },
      });
      messages = recent.reverse();
    }
    // A lead with no thread yet still carries its original enquiry text.
    if (messages.length === 0 && lead.message) {
      messages = [{ senderType: 'PROSPECT', content: lead.message }];
    }

    // Tailored to this tenant: offer, catalogue, criteria, tone,
    // knowledge, guardrails — never a generic draft.
    const { loadTenantResponseProfile } = await import('@/lib/ai/tenantProfile');
    const tenantProfile = await loadTenantResponseProfile(db as any, organizationId).catch(() => null);
    const result = await draftReply({
      businessName: lead.organization?.name || 'our team',
      leadName: lead.name,
      leadSource: lead.source,
      aiAssessment: lead.aiAssessment,
      nextStepsRecommendation: lead.nextStepsRecommendation,
      nextAction: lead.nextAction,
      purpose,
      messages,
      tenantProfile,
    });

    // Meter only real provider calls — a deterministic fallback draft
    // consumed no AI allowance. Fire-and-forget, like the qualification
    // engine's metering: a metering failure never fails the draft.
    if (result.source === 'AI') {
      await recordMeteredUsage({
        organizationId,
        type: 'AI_REQUEST',
        units: 1,
        estimatedProviderCostUsd: 0.002,
      }).catch(() => {});
    }

    return NextResponse.json(result);
  } catch (error) {
    logApiError('[API /ai/draft-reply Error]:', error);
    return NextResponse.json({ error: 'Failed to draft a reply' }, { status: 500 });
  }
}
