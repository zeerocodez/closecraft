import { NextResponse } from 'next/server';
import { logApiError } from '@/lib/apiGuard';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { RevenueEngine } from '@/lib/revenue-engine/engine';
import { rateLimit } from '@/lib/rateLimit';

export async function POST(req: Request) {
  try {
    // SECURITY (11 Dec 2026): this endpoint previously accepted
    // UNAUTHENTICATED requests, wrote a lead into the demo workspace
    // and ran the Revenue Engine (AI qualification cost, outbound
    // automation) on attacker-supplied name/phone/email/message.
    // It now requires a signed-in workspace member, writes only into
    // the caller's own session workspace, and is rate limited.
    const session = await auth();
    if (!session?.user?.id || !session.organizationId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const organizationId = session.organizationId;
    const member = await db.organizationMember.findFirst({
      where: { userId: session.user.id, organizationId },
      select: { role: true },
    });
    if (!member) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    const limiter = await rateLimit(`demo-simulate:${session.user.id}`, 10, 10 * 60 * 1000);
    if (!limiter.allowed) {
      return NextResponse.json({ error: 'Too many simulations. Please wait a few minutes.' }, { status: 429 });
    }

    const body = await req.json().catch(() => ({}));
    // Bound every attacker-controlled string before it is stored or
    // fed to the AI qualification engine.
    for (const field of ['name', 'phone', 'email', 'message', 'source', 'scenarioKey'] as const) {
      if (body[field] !== undefined && typeof body[field] !== 'string') body[field] = undefined;
      if (typeof body[field] === 'string') body[field] = body[field].slice(0, field === 'message' ? 2000 : 200);
    }
    const scenarioKey = body.scenarioKey || 'high_intent_enterprise';

    let leadData = {
      name: body.name || 'Alhaji Garba Danladi',
      phone: body.phone || '+2348028889901',
      email: body.email || 'garba.danladi@danladi-agro.ng',
      message: body.message || 'Good afternoon. I am the Managing Director of Danladi Agro Industries. We have 150 field distributors and orders are leaking because follow-ups take 24 hours. We need an enterprise advisory sprint and WhatsApp CRM setup within 3 weeks. Budget is ₦5M. Can we speak today?',
      source: body.source || 'WHATSAPP',
      currency: 'NGN',
    };

    if (scenarioKey === 'meta_ad_sme') {
      leadData = {
        name: body.name || 'Mrs. Bukola Adeniran',
        phone: body.phone || '+2348039991202',
        email: body.email || 'bukola@nexusretail.ng',
        message: body.message || 'Interested in sales process automation for our 4 store locations in Lagos. Stated budget ₦2.5M. Looking for appointment setting and objection handling support.',
        source: 'FACEBOOK_AD',
        currency: 'NGN',
      };
    } else if (scenarioKey === 'low_budget_disqualified') {
      leadData = {
        name: body.name || 'Emeka Junior',
        phone: body.phone || '+2348071112233',
        email: body.email || 'emeka.student@campus.edu.ng',
        message: body.message || 'Hello, I am an undergraduate student. Can you review my CV and help me with my university project? My budget is ₦50,000.',
        source: 'WHATSAPP',
        currency: 'NGN',
      };
    }

    // 1. Create Lead in Database
    const lead = await db.lead.create({
      data: {
        organizationId,
        name: leadData.name,
        phone: leadData.phone,
        email: leadData.email,
        message: leadData.message,
        source: leadData.source,
        currency: leadData.currency,
        status: 'NEW',
        conversations: {
          create: {
            organizationId,
            channel: leadData.source === 'FACEBOOK_AD' ? 'META_LEAD_AD' : 'WHATSAPP',
            status: 'OPEN',
            messages: {
              create: {
                content: leadData.message,
                senderType: 'PROSPECT',
                status: 'DELIVERED',
                providerMessageId: `wamid_sim_${Date.now()}`,
              },
            },
          },
        },
      },
    });

    // 2. Trigger Revenue Engine processing
    await RevenueEngine.processNewLead(lead.id);

    // 3. Fetch comprehensive qualified state
    const processedLead = await db.lead.findUnique({
      where: { id: lead.id },
      include: {
        qualificationData: true,
        revenueSignals: { orderBy: { createdAt: 'desc' } },
        revenueActions: { orderBy: { createdAt: 'desc' }, take: 3 },
        assignedUser: { select: { id: true, name: true, email: true } },
      },
    });

    return NextResponse.json({
      success: true,
      lead: processedLead,
      signals: processedLead?.revenueSignals || [],
      primaryAction: processedLead?.revenueActions?.[0] || null,
      assignedRep: processedLead?.assignedUser || null,
    });
  } catch (error: any) {
    logApiError('[Simulate Lead Error]', error);
    return NextResponse.json({ error: 'Simulation failed' }, { status: 500 });
  }
}
