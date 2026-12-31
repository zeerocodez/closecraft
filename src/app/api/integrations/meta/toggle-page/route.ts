import { NextResponse } from 'next/server';
import { safePublicError, logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import { requireIntegrationManager } from '@/lib/integrations/whatsapp/config';
import { writeSensitiveAuditLog } from '@/lib/guardrails/audit';
import { decryptCredential } from '@/lib/integrations/meta/crypto';
import { subscribePageToLeadgenWebhook, unsubscribePageFromLeadgenWebhook } from '@/lib/integrations/meta/client';

export async function POST(req: Request) {
  try {
    // Integration mutation: Owner/Admin/Manager only (Slice C
    // guardrails — previously any workspace member could toggle the
    // client's Page access).
    const guard = await requireIntegrationManager();
    if (!guard.ok) {
      return NextResponse.json({ error: guard.error }, { status: guard.status });
    }
    const { organizationId, userId } = guard;

    const body = await req.json();
    const { pageId, isActive, subscribeWebhook } = body;

    if (!pageId) {
      return NextResponse.json({ error: 'pageId is required' }, { status: 400 });
    }

    // Tenant boundary: Verify that the page belongs to the tenant
    const page = await db.metaConnectedPage.findFirst({
      where: {
        pageId,
        organizationId,
      },
    });

    if (!page) {
      return NextResponse.json({ error: 'Connected page not found or unauthorized' }, { status: 404 });
    }

    const updateData: any = {};
    if (typeof isActive === 'boolean') {
      updateData.isActive = isActive;
    }

    // Handle webhook subscription toggle if explicitly requested
    if (typeof subscribeWebhook === 'boolean') {
      const pageToken = page.pageAccessToken ? decryptCredential(page.pageAccessToken) : '';
      if (subscribeWebhook && pageToken) {
        const subscribed = await subscribePageToLeadgenWebhook(page.pageId, pageToken);
        updateData.isSubscribed = subscribed;
        updateData.leadAccessStatus = subscribed ? 'ACTIVE' : 'FAILED_PERMISSION';
      } else if (!subscribeWebhook && pageToken) {
        const unsubscribed = await unsubscribePageFromLeadgenWebhook(page.pageId, pageToken);
        updateData.isSubscribed = !unsubscribed;
        updateData.leadAccessStatus = 'UNSUBSCRIBED';
      }
    }

    const updated = await db.metaConnectedPage.update({
      where: { id: page.id },
      data: updateData,
    });

    const auditLogged = await writeSensitiveAuditLog({
      organizationId,
      actorId: userId,
      action: 'META_PAGE_TOGGLED',
      resourceType: 'MetaConnectedPage',
      resourceId: page.id,
      reason: 'Connected Page settings changed by workspace manager',
      oldState: { isActive: page.isActive, isSubscribed: page.isSubscribed },
      newState: { isActive: updated.isActive, isSubscribed: updated.isSubscribed },
      metadata: { pageId: page.pageId, pageName: page.pageName },
    });

    // Never return credential material to the client — the stored
    // (encrypted) Page token stays server-side.
    const { pageAccessToken: _omittedToken, ...safePage } = updated;
    return NextResponse.json({ success: true, page: safePage, auditLogged });
  } catch (err: any) {
    logApiError('[Meta Page Toggle] Error:', err);
    return NextResponse.json({ error: safePublicError(err, 'Internal Server Error', 500) }, { status: 500 });
  }
}
