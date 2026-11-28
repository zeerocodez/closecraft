import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { generateLeadBrief } from '@/lib/ai/leadBrief';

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

    return NextResponse.json(brief);
  } catch (error) {
    console.error('[API /ai/lead-brief Error]:', error);
    return NextResponse.json({ error: 'Failed to generate a brief' }, { status: 500 });
  }
}
