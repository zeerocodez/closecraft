import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { RevenueEngine } from '@/lib/revenue-engine/engine';
import { timingSafeEqualString } from '@/lib/apiSecurity';
import { rateLimit, clientIp } from '@/lib/rateLimit';
import { normalizeWhatsAppNumber } from '@/lib/whatsapp';
import { isOptOutMessage } from '@/lib/whatsapp/optOut';
import { recordCaptureSafe, type CaptureDb } from '@/lib/capture/service';
import { extractInboundMedia } from '@/lib/whatsapp/inboundMedia';
import crypto from 'crypto';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get('hub.mode');
  const token = url.searchParams.get('hub.verify_token');
  const challenge = url.searchParams.get('hub.challenge');

  // Both product webhooks (Pages/Lead Ads and WhatsApp) belong to the same
  // Meta app, and operators commonly configure a single verify token in the
  // dashboard. Accept the shared app verify token as a fallback so a missing
  // WhatsApp-specific variable cannot silently block webhook verification.
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN || process.env.FACEBOOK_VERIFY_TOKEN || process.env.META_VERIFY_TOKEN;
  if (!verifyToken) {
    console.error('[WhatsApp Webhook] No webhook verify token configured (WHATSAPP_VERIFY_TOKEN / FACEBOOK_VERIFY_TOKEN).');
    return new NextResponse('Configuration error', { status: 500 });
  }

  // Verify the webhook subscription with Meta
  if (mode === 'subscribe' && token && timingSafeEqualString(token, verifyToken)) {
    console.log('[WhatsApp Webhook] Verified successfully with Meta');
    return new NextResponse(challenge, { status: 200 });
  }

  return new NextResponse('Forbidden', { status: 403 });
}

export async function POST(request: Request) {
  try {
    const ip = clientIp(request);
    const limiter = await rateLimit(`wa-webhook:${ip}`, 120, 60 * 1000);
    if (!limiter.allowed) {
      return new NextResponse('Too Many Requests', { status: 429 });
    }

    const rawBody = await request.text();
    const signature = request.headers.get('x-hub-signature-256');
    const appSecret = process.env.WHATSAPP_APP_SECRET || process.env.META_APP_SECRET;

    // Cryptographic signature verification per AGENTS.md
    if (appSecret) {
      if (!signature) {
        console.warn('[WhatsApp Webhook] Missing x-hub-signature-256');
        return new NextResponse('Missing signature', { status: 401 });
      }
      const expected = 'sha256=' + crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
      if (!timingSafeEqualString(signature, expected)) {
        console.warn('[WhatsApp Webhook] Invalid signature rejected');
        return new NextResponse('Invalid signature', { status: 401 });
      }
    } else if (process.env.NODE_ENV === 'production') {
      console.error('[WhatsApp Webhook] WHATSAPP_APP_SECRET / META_APP_SECRET unconfigured in production');
      return new NextResponse('Configuration error', { status: 500 });
    }

    let body: any;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return new NextResponse('Invalid JSON', { status: 400 });
    }

    if (body.object !== 'whatsapp_business_account') {
      return new NextResponse('Not Found', { status: 404 });
    }

    const entries = body.entry || [];
    for (const entry of entries) {
      const changes = entry.changes || [];
      for (const change of changes) {
        const val = change.value;
        if (!val) continue;

        // 1. Process delivery & read status updates from WhatsApp Cloud API
        if (Array.isArray(val.statuses)) {
          for (const st of val.statuses) {
            const providerMsgId = st.id;
            const rawStatus = (st.status || '').toUpperCase();
            if (providerMsgId && rawStatus) {
              const mappedStatus = rawStatus === 'READ' ? 'DELIVERED' : rawStatus;
              await db.message.updateMany({
                where: { providerMessageId: providerMsgId },
                data: {
                  status: mappedStatus,
                  deliveredAt: rawStatus === 'DELIVERED' || rawStatus === 'READ' ? new Date() : undefined,
                  readAt: rawStatus === 'READ' ? new Date() : undefined,
                  errorMessage: st.errors ? JSON.stringify(st.errors) : undefined,
                },
              }).catch(() => null);
            }
          }
        }

        // 2. Process incoming messages
        if (Array.isArray(val.messages)) {
          const messages = val.messages;
          const contacts = val.contacts || [];
          const metadata = val.metadata || {};
          const phoneNumberId = String(metadata.phone_number_id || '').trim();

          for (const message of messages) {
            const contactName = contacts.find((c: any) => c.wa_id === message.from)?.profile?.name || message.from;
            await processWhatsAppMessage(message, contactName, phoneNumberId);
          }
        }
      }
    }

    return new NextResponse('OK', { status: 200 });
  } catch (error) {
    console.error('[WhatsApp Webhook Error]:', error);
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}

function extractInboundWhatsAppContent(message: any): string {
  const direct =
    message.text?.body ||
    message.button?.text ||
    message.interactive?.button_reply?.title ||
    message.interactive?.list_reply?.title ||
    message.image?.caption ||
    message.video?.caption ||
    message.document?.caption;
  if (typeof direct === 'string' && direct.trim()) return direct.trim();

  if (message.document?.filename) return `[Document: ${message.document.filename}]`;
  if (message.image) return '[Image attachment received]';
  if (message.video) return '[Video attachment received]';
  if (message.audio || message.voice) return '[Voice/Audio message received]';
  if (message.location) {
    return `[Location shared: ${message.location.latitude}, ${message.location.longitude}]`;
  }
  if (message.type) return `[WhatsApp ${message.type} message received]`;
  return '';
}

async function processWhatsAppMessage(message: any, contactName: string, phoneNumberId: string) {
  const fromPhone = String(message.from || '').trim();
  const cleanPhone = normalizeWhatsAppNumber(fromPhone);
  const content = extractInboundWhatsAppContent(message);
  const messageId = String(message.id || `wa_msg_${fromPhone}_${Date.now()}`);

  if (!content) return;

  // 1. Duplicate Event Protection & Idempotency
  const existingEvent = await db.webhookEvent.findUnique({
    where: { eventId: messageId },
  });
  if (existingEvent) {
    console.log(`[WhatsApp Webhook] Duplicate message ID ${messageId} already processed. Skipping.`);
    return;
  }

  // 2. Strict Multi-Tenant Organization Resolution by verified Phone Number ID
  // NEVER use a generic fallback or select the first approved organization
  let org = null;
  if (phoneNumberId && phoneNumberId !== 'UNKNOWN') {
    org = await db.organization.findFirst({
      where: {
        OR: [
          { whatsappPhoneNumberId: phoneNumberId },
          { whatsappNumber: { contains: phoneNumberId } },
        ],
        status: { in: ['APPROVED', 'PENDING'] },
      },
    });
  }

  // If unmapped, quarantine immediately to prevent cross-tenant data leakage
  if (!org) {
    console.warn(`[WhatsApp Webhook] Quarantining message: Unmapped WhatsApp Phone Number ID "${phoneNumberId}". Dropping to prevent cross-tenant contamination.`);
    await db.webhookEvent.create({
      data: {
        eventId: messageId,
        provider: 'WHATSAPP',
        eventType: 'messages.quarantined',
        status: 'IGNORED',
        payload: JSON.stringify({
          messageId,
          phoneNumberId,
          fromPhone,
          contactName,
          reason: 'UNMAPPED_WHATSAPP_PHONE_NUMBER_ID',
        }),
      },
    }).catch(() => null);

    return;
  }

  // Record successful event ingestion
  await db.webhookEvent.create({
    data: {
      eventId: messageId,
      provider: 'WHATSAPP',
      eventType: 'messages.received',
      status: 'PROCESSED',
      payload: JSON.stringify({
        organizationId: org.id,
        phoneNumberId,
        fromPhone,
        contactName,
      }),
    },
  }).catch(() => null);

  // 3. Find or create Lead strictly scoped to the resolved organization (matching phone variants)
  const national = cleanPhone && cleanPhone.startsWith('234') && cleanPhone.length === 13
    ? cleanPhone.slice(3) : null;
  const phoneCandidates = Array.from(
    new Set([
      fromPhone, cleanPhone, cleanPhone ? `+${cleanPhone}` : null,
      national ? `0${national}` : null, national,
    ].filter(Boolean) as string[])
  );

  let lead = await db.lead.findFirst({
    where: {
      organizationId: org.id,
      OR: phoneCandidates.map((p) => ({ phone: p })),
    },
  });
  // AG-1: distinguishes the lead's first-ever enquiry (not a "reply")
  // from a follow-up message by an already-known prospect.
  const leadExistedBefore = !!lead;

  // Phase 0: natural opt-out variants ("please stop messaging me"),
  // with false-positive guards — see src/lib/whatsapp/optOut.ts.
  const isOptOut = isOptOutMessage(content);

  if (!lead) {
    lead = await db.lead.create({
      data: {
        organizationId: org.id,
        type: 'SALES_LEAD',
        name: contactName,
        email: `${fromPhone.replace(/[^0-9]/g, '')}@inbound.whatsapp.internal`,
        phone: fromPhone,
        message: content,
        source: 'WHATSAPP',
        status: isOptOut ? 'LOST' : 'NEW',
        optedOutOfMarketing: isOptOut,
        optedOutAt: isOptOut ? new Date() : null,
        disqualificationReason: isOptOut ? 'Customer requested opt-out via WhatsApp (STOP)' : null,
        buyingIntent: 50,
        currency: 'NGN',
        nextAction: isOptOut ? 'Opted out - no further outreach' : 'First touch via WhatsApp',
        nextActionDueAt: new Date(Date.now() + 15 * 60 * 1000), // 15-minute human-reply SLA in coverage (instant ack goes out immediately)
      },
    });
    if (isOptOut) {
      // A first-ever message that opts out must not start a
      // conversation, qualification, or any follow-up sequence.
      console.log(`[WhatsApp Webhook] New prospect ${fromPhone} in org ${org.slug} opted out on first contact; no follow-up started.`);
      return;
    }
  } else if (isOptOut) {
    await db.lead.update({
      where: { id: lead.id },
      data: {
        optedOutOfMarketing: true,
        optedOutAt: new Date(),
        status: 'LOST',
        disqualificationReason: 'Customer requested opt-out via WhatsApp (STOP)',
        nextAction: 'Opted out - no further outreach',
      },
    });
    // Lead Recovery Agent (AG-1): an opt-out stops the agent for this
    // lead immediately — cancel any queued/pending touches.
    try {
      const { cancelLeadRecoveryChain } = await import('@/lib/agents/lead-recovery/service');
      await cancelLeadRecoveryChain(db as any, { leadId: lead.id, stopCode: 'OPTED_OUT' });
    } catch (err) {
      console.error('[WhatsApp Webhook] Lead Recovery Agent opt-out cancel failed:', err);
    }
    console.log(`[WhatsApp Webhook] Prospect ${fromPhone} in org ${org.slug} marked as opted-out.`);
    return;
  }

  // 4. Find or create Conversation strictly scoped to the organization
  let conversation = await db.conversation.findFirst({
    where: {
      leadId: lead.id,
      organizationId: org.id,
      channel: 'WHATSAPP',
    },
  });

  if (!conversation) {
    conversation = await db.conversation.create({
      data: {
        leadId: lead.id,
        organizationId: org.id,
        channel: 'WHATSAPP',
        status: 'ACTIVE',
      },
    });
  } else {
    await db.conversation.update({
      where: { id: conversation.id },
      data: { updatedAt: new Date() },
    }).catch(() => null);
  }

  await db.lead.update({
    where: { id: lead.id },
    data: { updatedAt: new Date() },
  }).catch(() => null);

  // Slice A: canonical capture attribution. A Click-to-WhatsApp ad puts a
  // referral object on the first message; first-touch wins, so an existing
  // lead keeps the source that originally produced it. Failure-isolated.
  await recordCaptureSafe(db as unknown as CaptureDb, lead.id, {
    source: 'WHATSAPP',
    whatsappReferral: message.referral || null,
  });

  // 5. Create Message record (+ media part, so customer photos,
  // videos, voice notes and documents display in the thread).
  const inboundMedia = extractInboundMedia(message);
  const createdMessage = await db.message.create({
    data: {
      conversationId: conversation.id,
      content,
      senderType: 'PROSPECT',
      status: 'DELIVERED',
      providerMessageId: messageId,
      deliveredAt: new Date(),
    },
  });
  if (inboundMedia) {
    // Failure-isolated: before the MessageMedia migration runs this
    // no-ops and the caption/placeholder still shows. Never lose the
    // enquiry over an attachment row.
    await (db as any).messageMedia.create({
      data: {
        messageId: createdMessage.id,
        organizationId: org.id,
        kind: inboundMedia.kind,
        metaMediaId: inboundMedia.metaMediaId,
        mimeType: inboundMedia.mimeType,
        fileName: inboundMedia.fileName,
      },
    }).catch((err: any) => {
      console.warn('[WhatsApp Webhook] Inbound media row not stored (migration pending?):', err?.message);
    });
  }

  console.log(`[WhatsApp Webhook] Ingested message from ${contactName} (${fromPhone}) into org "${org.name}" (Lead ID: ${lead.id})`);

  // 5b. Instant acknowledgement: one pre-approved message per enquiry
  // episode so the customer never waits in silence, then a named
  // human replies within 15 minutes in coverage. Sender AI_ACK never
  // clears the human SLA clock/escalation. Dispatch enforces STOP,
  // kill switch, 24h window and dry-run. Failure-isolated.
  try {
    const prior = await db.message.findMany({
      where: { conversationId: conversation.id, id: { not: createdMessage.id } },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: { senderType: true, createdAt: true },
    });
    const priorOutboundCount = prior.filter(
      (m) => m.senderType === 'HUMAN' || m.senderType === 'AI' || m.senderType === 'AI_ACK'
    ).length;
    const prevProspect = prior.find((m) => m.senderType === 'PROSPECT');
    const { getAiSettings } = await import('@/lib/ai/settings');
    const { shouldSendInstantAck, instantAckText } = await import('@/lib/whatsapp/instantAck');
    const settings = await getAiSettings(org.id);
    if (
      shouldSendInstantAck({
        optedOut: false, // opt-outs returned above; sender re-checks
        enabled: settings.instantAck && !settings.automationPaused,
        priorOutboundCount,
        minutesSincePreviousProspectMessage: prevProspect
          ? (Date.now() - new Date(prevProspect.createdAt).getTime()) / 60000
          : null,
      })
    ) {
      const { sendWhatsAppMessage } = await import('@/lib/whatsapp');
      await sendWhatsAppMessage({
        organizationId: org.id,
        leadId: lead.id,
        recipientPhone: fromPhone,
        text: instantAckText(org.name),
        conversationId: conversation.id,
        senderType: 'AI_ACK',
      });
    }
  } catch (err) {
    console.error('[WhatsApp Webhook] Instant acknowledgement failed (human reply still owed):', err);
  }

  // 6. Canonical Revenue Engine Evaluation
  // Evaluates intent, fit, urgency, value, assigns sales reps and sets Next Best Action
  try {
    await RevenueEngine.processNewLead(lead.id);
  } catch (err: any) {
    console.error(`[WhatsApp Webhook] RevenueEngine evaluation error for lead ${lead.id}:`, err.message);
  }

  // 6b. Human-cover loop: alert the assigned responder immediately and leave
  // an AI draft in the thread as an internal note, so the named human
  // only reviews/edits/sends. The draft is NEVER dispatched — sender
  // type INTERNAL_NOTE is team-only in the inbox and sendWhatsAppMessage
  // is not called here. Failure-isolated: alert/draft problems must
  // not lose the enquiry (already persisted above).
  try {
    // Alert the tenant's assigned responder — the person who must
    // reply within 15 minutes in coverage — not CloseCraft's operator inboxes.
    // Operator fallback only if the tenant has nobody reachable.
    const { notifyTenantInbox, escapeHtml } = await import('@/lib/notifications/responder');
    await notifyTenantInbox(db as any, {
      organizationId: org.id,
      leadId: lead.id,
      kind: 'inbound',
      subject: `WhatsApp enquiry — human reply within 15 minutes: ${contactName} (${org.name})`,
      text: `New WhatsApp enquiry in ${org.name} from ${contactName} (${fromPhone}):\n"${content.slice(0, 300)}"\n\nYou are the responder on this conversation. Open the team inbox now — an AI draft is waiting for your review/send: https://www.closecrafthq.com/inbox?leadId=${lead.id}`,
      html: `<p>New WhatsApp enquiry in <strong>${escapeHtml(org.name)}</strong> from ${escapeHtml(contactName)} (${escapeHtml(fromPhone)}).</p><p>"${escapeHtml(content.slice(0, 300))}"</p><p>You are the responder on this conversation.</p><p><a href="https://www.closecrafthq.com/inbox?leadId=${lead.id}">Open team inbox — AI draft waiting for your review/send</a></p>`,
    });
  } catch (err) {
    console.error('[WhatsApp Webhook] Responder alert failed:', err);
  }
  try {
    const { draftReply } = await import('@/lib/ai/draftReply');
    const freshLead = await db.lead.findUnique({
      where: { id: lead.id },
      select: { name: true, source: true, aiAssessment: true, nextStepsRecommendation: true, nextAction: true },
    });
    const thread = await db.message.findMany({
      where: { conversationId: conversation.id, senderType: { in: ['PROSPECT', 'HUMAN', 'AI'] } },
      orderBy: { createdAt: 'asc' },
      take: 20,
      select: { senderType: true, content: true },
    });
    const { loadTenantResponseProfile } = await import('@/lib/ai/tenantProfile');
    const tenantProfile = await loadTenantResponseProfile(db as any, org.id).catch(() => null);
    const draft = await draftReply({
      businessName: org.name,
      leadName: freshLead?.name || contactName,
      leadSource: freshLead?.source,
      aiAssessment: freshLead?.aiAssessment,
      nextStepsRecommendation: freshLead?.nextStepsRecommendation,
      nextAction: freshLead?.nextAction,
      purpose: 'REPLY',
      messages: thread,
      tenantProfile,
    });
    if (draft.draft?.trim()) {
      await db.message.create({
        data: {
          conversationId: conversation.id,
          content: `AI DRAFT (${draft.source === 'AI' ? 'AI' : 'fallback'}) — review, edit, then send as yourself:\n${draft.draft.trim()}`,
          senderType: 'INTERNAL_NOTE',
          status: 'DELIVERED',
        },
      });
    }
  } catch (err) {
    console.error('[WhatsApp Webhook] Auto-draft failed (human can still draft in inbox):', err);
  }

  // 7. Lead Recovery Agent (AG-1) hand-off: a follow-up message from an
  // already-known prospect means they are engaged — the agent stops
  // for this lead and a human takes over (§5.2.4). A brand-new lead's
  // first message is the enquiry itself, not a reply, so it is exempt.
  // Runs after the Revenue Engine so the hand-off is the final state.
  // Failure-isolated.
  if (leadExistedBefore) {
    try {
      const { handleLeadRecoveryInboundReply } = await import('@/lib/agents/lead-recovery/runtime');
      await handleLeadRecoveryInboundReply(org.id, lead.id);
    } catch (err) {
      console.error('[WhatsApp Webhook] Lead Recovery Agent hand-off failed:', err);
    }
  }
}
