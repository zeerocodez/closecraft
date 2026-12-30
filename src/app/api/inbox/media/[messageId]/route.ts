import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { resolveOrgToken } from '@/lib/whatsapp';

/**
 * Inbound customer media proxy: GET /api/inbox/media/[messageId]
 *
 * Streams a customer photo/video/voice note/document from Meta with
 * the tenant's own WhatsApp token. Authenticated + tenant-scoped:
 * the media row must belong to the caller's workspace, and customer
 * media is never exposed on a public URL. Meta media ids expire
 * (about 30 days); an expired id returns a plain 404 the inbox can
 * explain instead of a broken image.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ messageId: string }> }
) {
  const session: any = await auth();
  if (!session?.user?.id || !session.organizationId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const member = await db.organizationMember.findFirst({
    where: { userId: session.user.id, organizationId: session.organizationId },
    select: { role: true },
  });
  if (!member) return NextResponse.json({ error: 'Not a member of this workspace' }, { status: 403 });

  const { messageId } = await params;
  const media = await (db as any).messageMedia.findFirst({
    where: { messageId, organizationId: session.organizationId },
    select: { kind: true, metaMediaId: true, mimeType: true, fileName: true },
  }).catch(() => null);
  if (!media) {
    return NextResponse.json(
      { error: 'That attachment is no longer available (WhatsApp media expires after about 30 days). Ask the customer to resend it.' },
      { status: 404 }
    );
  }

  const org = await db.organization.findUnique({
    where: { id: session.organizationId },
    select: { whatsappAccessToken: true, metaAccessToken: true },
  });
  const token = resolveOrgToken(org?.whatsappAccessToken) || resolveOrgToken(org?.metaAccessToken);
  if (!token) {
    return NextResponse.json(
      { error: 'WhatsApp is not connected for this workspace, so the attachment cannot be loaded. Reconnect in Settings → WhatsApp.' },
      { status: 409 }
    );
  }

  // Step 1: media id -> short-lived download URL. Step 2: fetch bytes.
  const metaRes = await fetch(
    `https://graph.facebook.com/v21.0/${encodeURIComponent(media.metaMediaId)}`,
    { headers: { Authorization: `Bearer ${token}` } }
  ).catch(() => null);
  const meta: any = metaRes ? await metaRes.json().catch(() => null) : null;
  if (!metaRes?.ok || !meta?.url) {
    return NextResponse.json(
      { error: 'That attachment has expired on WhatsApp (media lasts about 30 days). Ask the customer to resend it.' },
      { status: 404 }
    );
  }
  const fileRes = await fetch(meta.url, {
    headers: { Authorization: `Bearer ${token}` },
  }).catch(() => null);
  if (!fileRes?.ok || !fileRes.body) {
    return NextResponse.json(
      { error: 'Could not load that attachment from WhatsApp. Try again, or ask the customer to resend it.' },
      { status: 502 }
    );
  }

  const headers = new Headers();
  headers.set('Content-Type', media.mimeType || meta.mime_type || fileRes.headers.get('content-type') || 'application/octet-stream');
  headers.set('Cache-Control', 'private, max-age=3600');
  if (media.kind === 'document' && media.fileName) {
    headers.set('Content-Disposition', `inline; filename="${String(media.fileName).replace(/"/g, '')}"`);
  }
  return new NextResponse(fileRes.body, { status: 200, headers });
}
