import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { rateLimit } from '@/lib/rateLimit';
import { requireWorkspaceMember, mediaBytesMatchMime, MUTATING_MEMBER_ROLES, safePublicError } from '@/lib/apiGuard';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import { decryptCredential } from '@/lib/integrations/meta/crypto';
import { canSendToLead, claimLeadForTeam, auditTeamAction } from '@/lib/whatsapp/teamAccess';
import {
  validateWhatsAppMedia,
  plainWhatsAppMediaError,
  catalogueCaption,
  type WhatsAppMediaKind,
} from '@/lib/whatsapp/media';

/**
 * Inbox media: upload an image/video/document to Meta and (optionally)
 * send it to the customer, or send a catalogue item's media + price.
 *
 * - Multipart POST { file, leadId?, conversationId?, caption?, send }
 *   validates WhatsApp limits first (plain fix-it errors), uploads to
 *   Meta with the tenant's own token, then sends when send=1.
 * - JSON POST { catalogueItemId, leadId, conversationId } sends the
 *   item's media with name + price caption; items without media send
 *   as a clear text message instead of failing.
 * Tenant isolation, team collision rules, opt-out and the 24-hour
 * window are enforced by the same gates as text sends.
 */

async function tenantWhatsApp(organizationId: string) {
  const org = await db.organization.findUnique({
    where: { id: organizationId },
    select: { whatsappAccessToken: true, whatsappPhoneNumberId: true, metaAccessToken: true },
  });
  const resolve = (stored: string | null | undefined) => {
    if (!stored) return null;
    try {
      return decryptCredential(stored);
    } catch {
      return null;
    }
  };
  return {
    accessToken: resolve(org?.whatsappAccessToken) || resolve(org?.metaAccessToken),
    phoneNumberId: org?.whatsappPhoneNumberId || null,
  };
}

async function sendGate(session: any, leadId: string) {
  const lead = await db.lead.findFirst({
    where: { id: leadId, organizationId: session.organizationId },
    select: { id: true, phone: true, assignedUserId: true },
  });
  if (!lead) return { error: 'Enquiry not found in this workspace.', status: 404 as const };
  if (!lead.phone) return { error: 'This enquiry has no WhatsApp number recorded.', status: 400 as const };
  const member = await db.organizationMember.findFirst({
    where: { userId: session.user.id, organizationId: session.organizationId },
    select: { role: true },
  });
  if (!member) return { error: 'Not a member of this workspace', status: 403 as const };
  const gate = canSendToLead({ role: member.role, userId: session.user.id, assignedUserId: lead.assignedUserId });
  if (!gate.allowed) return { error: gate.reason || 'You cannot send to this conversation.', status: 403 as const };
  if (gate.autoClaim) {
    const claimed = await claimLeadForTeam(db, {
      organizationId: session.organizationId,
      leadId: lead.id,
      userId: session.user.id,
      role: member.role,
    });
    if (!claimed.ok) return { error: claimed.error || 'Could not claim conversation', status: (claimed.status || 409) as 409 };
  }
  return { lead, role: member.role };
}

async function dispatchAndRecord(session: any, params: {
  leadId: string;
  phone: string;
  conversationId?: string;
  kind: WhatsAppMediaKind;
  mediaId?: string;
  mediaLink?: string;
  caption: string;
  filename?: string;
  role: string;
}) {
  const dispatch = await sendWhatsAppMessage({
    organizationId: session.organizationId,
    leadId: params.leadId,
    recipientPhone: params.phone,
    messageType: params.kind,
    mediaId: params.mediaId,
    mediaLink: params.mediaLink,
    mediaCaption: params.caption,
    mediaFilename: params.filename,
    conversationId: params.conversationId,
    senderType: 'HUMAN',
  });
  await auditTeamAction(db, {
    organizationId: session.organizationId,
    actorId: session.user.id,
    actorRole: params.role,
    action: 'WHATSAPP_MEDIA_SENT',
    leadId: params.leadId,
    metadata: { kind: params.kind, deliveryStatus: dispatch.deliveryStatus },
  }).catch(() => null);
  return dispatch;
}

export async function POST(request: Request) {
  const session: any = await auth();
  // Membership re-read from the DB before ANY upload/send (security
  // review, 31 Dec 2026): the JWT org claim alone previously let a
  // removed member keep uploading media through the tenant's number.
  const guard = await requireWorkspaceMember(db, session, MUTATING_MEMBER_ROLES);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }
  const limiter = await rateLimit(`media-send:${session.user.id}`, 30, 60 * 1000);
  if (!limiter.allowed) {
    return NextResponse.json({ error: 'Too many uploads. Wait a minute and retry.' }, { status: 429 });
  }

  const contentType = request.headers.get('content-type') || '';

  // ---- JSON: send a catalogue item ----
  if (contentType.includes('application/json')) {
    const body = await request.json().catch(() => null);
    const catalogueItemId = String(body?.catalogueItemId || '');
    const leadId = String(body?.leadId || '');
    if (!catalogueItemId || !leadId) {
      return NextResponse.json({ error: 'Pick a catalogue item and a conversation first.' }, { status: 400 });
    }
    const gate = await sendGate(session, leadId);
    if ('error' in gate) return NextResponse.json({ error: gate.error }, { status: gate.status });

    let item: any = null;
    try {
      item = await (db as any).catalogueItem.findFirst({
        where: { id: catalogueItemId, organizationId: session.organizationId, active: true },
      });
    } catch {
      return NextResponse.json(
        { error: 'Catalogue is not switched on yet. Run the CatalogueItem migration SQL in Supabase, then set items up in Settings → Catalogue.' },
        { status: 503 }
      );
    }
    if (!item) return NextResponse.json({ error: 'Catalogue item not found in this workspace.' }, { status: 404 });

    const caption = catalogueCaption(item);
    if (!item.mediaId && !item.mediaUrl) {
      // No photo/video yet: send the name + price as text, never fail silently.
      const dispatch = await sendWhatsAppMessage({
        organizationId: session.organizationId,
        leadId,
        recipientPhone: gate.lead.phone!,
        messageType: 'text',
        text: caption,
        conversationId: body?.conversationId || undefined,
        senderType: 'HUMAN',
      });
      return NextResponse.json({
        success: dispatch.success,
        dispatch: { deliveryStatus: dispatch.deliveryStatus, dryRun: Boolean(dispatch.dryRun), error: dispatch.error ? plainWhatsAppMediaError(dispatch.error) : null },
        note: 'Sent as text — add a photo or video to this item in Settings → Catalogue to send media next time.',
      });
    }
    const kind = (['image', 'video', 'document'].includes(item.mediaType) ? item.mediaType : 'image') as WhatsAppMediaKind;
    const dispatch = await dispatchAndRecord(session, {
      leadId,
      phone: gate.lead.phone!,
      conversationId: body?.conversationId || undefined,
      kind,
      mediaId: item.mediaId || undefined,
      mediaLink: item.mediaUrl || undefined,
      caption,
      filename: item.mediaFileName || undefined,
      role: gate.role,
    });
    return NextResponse.json({
      success: dispatch.success,
      dispatch: { deliveryStatus: dispatch.deliveryStatus, dryRun: Boolean(dispatch.dryRun), error: dispatch.error ? plainWhatsAppMediaError(dispatch.error) : null },
    });
  }

  // ---- Multipart: upload a file, optionally send it now ----
  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  if (!form || !(file instanceof File)) {
    return NextResponse.json({ error: 'Choose an image, video or PDF file first.' }, { status: 400 });
  }
  const caption = String(form.get('caption') || '').slice(0, 2000);
  const validation = validateWhatsAppMedia({
    fileName: file.name,
    mimeType: file.type,
    sizeBytes: file.size,
    caption,
  });
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }
  // Declared MIME type is client input: verify the actual bytes.
  const head = new Uint8Array(await file.slice(0, 512).arrayBuffer());
  if (!mediaBytesMatchMime(head, file.type)) {
    return NextResponse.json(
      { error: 'That file does not look like the type it claims to be. Re-export it as a JPEG, PNG, MP4 or PDF and try again.' },
      { status: 400 }
    );
  }

  const { accessToken, phoneNumberId } = await tenantWhatsApp(session.organizationId);
  if (!accessToken || !phoneNumberId) {
    return NextResponse.json(
      { error: 'Connect your WhatsApp number first (Settings → WhatsApp). Media uploads go through your own number.' },
      { status: 400 }
    );
  }

  const metaForm = new FormData();
  metaForm.append('messaging_product', 'whatsapp');
  metaForm.append('file', file, file.name);
  metaForm.append('type', file.type);
  const uploadRes = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/media`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
    body: metaForm,
  }).catch(() => null);
  const uploadData: any = uploadRes ? await uploadRes.json().catch(() => ({})) : {};
  if (!uploadRes?.ok || !uploadData.id) {
    return NextResponse.json(
      { error: plainWhatsAppMediaError(safePublicError(uploadData?.error, 'Meta could not accept that upload.', 400)) },
      { status: 400 }
    );
  }

  const mediaId = String(uploadData.id);
  const kind = validation.kind!;
  const sendNow = String(form.get('send') || '') === '1';
  if (!sendNow) {
    return NextResponse.json({
      mediaId,
      mediaType: kind,
      mediaFileName: file.name,
      note: 'Uploaded. WhatsApp keeps uploads about 30 days — re-upload in Settings → Catalogue if sending later fails.',
    });
  }

  const leadId = String(form.get('leadId') || '');
  if (!leadId) return NextResponse.json({ error: 'Open a conversation first, then attach the file.', mediaId }, { status: 400 });
  const gate = await sendGate(session, leadId);
  if ('error' in gate) return NextResponse.json({ error: gate.error, mediaId }, { status: gate.status });

  const dispatch = await dispatchAndRecord(session, {
    leadId,
    phone: gate.lead.phone!,
    conversationId: String(form.get('conversationId') || '') || undefined,
    kind,
    mediaId,
    caption,
    filename: file.name,
    role: gate.role,
  });
  return NextResponse.json({
    success: dispatch.success,
    mediaId,
    mediaType: kind,
    dispatch: { deliveryStatus: dispatch.deliveryStatus, dryRun: Boolean(dispatch.dryRun), error: dispatch.error ? plainWhatsAppMediaError(dispatch.error) : null },
  });
}
