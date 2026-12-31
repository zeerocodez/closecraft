import { NextResponse } from 'next/server';
import { safePublicError, logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import { decryptCredential } from '@/lib/integrations/meta/crypto';
import { unsubscribePageFromLeadgenWebhook } from '@/lib/integrations/meta/client';
import { requireIntegrationManager } from '@/lib/integrations/whatsapp/config';
import { writeSensitiveAuditLog } from '@/lib/guardrails/audit';

/**
 * Disconnects the client's Meta access (Slice C guardrails).
 *
 * Role-gated like every other integration mutation (Owner/Admin/
 * Manager/SUPER_ADMIN) — previously any signed-in member of the
 * workspace, including setters/closers, could disconnect the
 * client's Page/ad access. Disconnecting wipes ALL stored Meta
 * credential material (integration token, per-Page tokens, and the
 * legacy organisation Meta token) so "revocable access" is true in
 * the database, not just in the UI. The client's Page, ad account
 * and data remain theirs in their own Business Portfolio.
 */
export async function POST() {
  try {
    const guard = await requireIntegrationManager();
    if (!guard.ok) {
      return NextResponse.json({ error: guard.error }, { status: guard.status });
    }
    const { organizationId, userId } = guard;

    const integration = await db.metaIntegration.findUnique({
      where: { organizationId },
      include: {
        pages: true,
      },
    });

    if (!integration) {
      return NextResponse.json({ error: 'No active Meta integration found' }, { status: 404 });
    }

    // Attempt to unsubscribe all connected pages from webhook notifications gracefully
    for (const page of integration.pages) {
      try {
        if (page.pageAccessToken) {
          const token = decryptCredential(page.pageAccessToken);
          await unsubscribePageFromLeadgenWebhook(page.pageId, token);
        }
      } catch (unsubErr) {
        console.warn(`[Meta Disconnect] Warning unsubscribing page ${page.pageId}:`, unsubErr);
      }
    }

    // Update integration status to DISCONNECTED, deactivate pages,
    // forms and ad accounts, and wipe every stored Meta token.
    await db.$transaction([
      db.metaIntegration.update({
        where: { id: integration.id },
        data: {
          status: 'DISCONNECTED',
          accessToken: '',
          syncEnabled: false,
        },
      }),
      db.metaConnectedPage.updateMany({
        where: { metaIntegrationId: integration.id },
        data: {
          isActive: false,
          isSubscribed: false,
          leadAccessStatus: 'DISCONNECTED',
          pageAccessToken: null,
        },
      }),
      db.metaLeadForm.updateMany({
        where: { metaIntegrationId: integration.id },
        data: {
          isActive: false,
        },
      }),
      db.metaAdAccount.updateMany({
        where: { metaIntegrationId: integration.id },
        data: {
          isActive: false,
        },
      }),
      db.organization.update({
        where: { id: organizationId },
        data: { metaAccessToken: null },
      }),
      db.metaLeadSyncLog.create({
        data: {
          metaIntegrationId: integration.id,
          organizationId,
          status: 'SUCCESS',
          errorMessage: 'Integration disconnected by workspace administrator.',
        },
      }),
    ]);

    const auditLogged = await writeSensitiveAuditLog({
      organizationId,
      actorId: userId,
      action: 'META_INTEGRATION_DISCONNECTED',
      resourceType: 'MetaIntegration',
      resourceId: integration.id,
      reason: 'Meta access disconnected and stored tokens wiped by workspace manager',
      metadata: { pagesDisconnected: integration.pages.length },
    });

    return NextResponse.json({
      success: true,
      message: 'Meta Lead Ads integration disconnected successfully. Stored Meta tokens were wiped; your Page and ad account remain in your Business Portfolio.',
      auditLogged,
    });
  } catch (err: any) {
    logApiError('[Meta Disconnect] Error:', err);
    return NextResponse.json({ error: safePublicError(err, 'Internal Server Error', 500) }, { status: 500 });
  }
}
