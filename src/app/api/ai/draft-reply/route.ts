import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { draftReply, type DraftPurpose } from '@/lib/ai/draftReply';

/**
 * AI Copilot drafting (Phase AI-1).
 *
 * POST { leadId, purpose: 'REPLY' | 'FOLLOW_UP' } -> { draft, source }
 *
 * Tenant isolation: the organisation comes from the session, never the
 * request, and the lead must belong to it. The endpoint only drafts —
 * sending stays with the human through the normal messages route.
 */
export async function POST(request: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id || !session.organizationId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const organizationId = session.organizationId;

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

    const result = await draftReply({
      businessName: lead.organization?.name || 'our team',
      leadName: lead.name,
      leadSource: lead.source,
      aiAssessment: lead.aiAssessment,
      nextStepsRecommendation: lead.nextStepsRecommendation,
      nextAction: lead.nextAction,
      purpose,
      messages,
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error('[API /ai/draft-reply Error]:', error);
    return NextResponse.json({ error: 'Failed to draft a reply' }, { status: 500 });
  }
}
