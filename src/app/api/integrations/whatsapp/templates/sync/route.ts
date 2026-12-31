import { NextResponse } from 'next/server';
import { safePublicError, logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import {
  requireIntegrationManager,
  getStoredWhatsAppToken,
} from '@/lib/integrations/whatsapp/config';
import { syncTemplatesFromMeta } from '@/lib/whatsapp/templates';

/**
 * Sync the workspace's WhatsApp message templates from Meta into the
 * registry. Uses the tenant's own stored WABA id + token (never a
 * shared gateway). Meta stays the source of truth for approval
 * status; local purpose / parameter-key decisions survive the sync.
 */
export async function POST() {
  try {
    const guard = await requireIntegrationManager();
    if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });
    const { organizationId } = guard;

    const org = await db.organization.findUnique({
      where: { id: organizationId },
      select: {
        whatsappBusinessAccountId: true,
        whatsappAccessToken: true,
        metaAccessToken: true,
      },
    });
    const wabaId = org?.whatsappBusinessAccountId?.trim();
    if (!wabaId) {
      return NextResponse.json(
        {
          error:
            'No WhatsApp Business Account ID is connected for this workspace yet. ' +
            'Reconnect WhatsApp above with the WABA ID, then sync templates.',
        },
        { status: 400 }
      );
    }
    const token =
      getStoredWhatsAppToken(org ?? {}) ||
      (org?.metaAccessToken ? getStoredWhatsAppToken({ whatsappAccessToken: org.metaAccessToken }) : null);
    if (!token) {
      return NextResponse.json(
        { error: 'No WhatsApp access token is stored for this workspace. Connect WhatsApp above first.' },
        { status: 400 }
      );
    }

    const result = await syncTemplatesFromMeta(db as any, {
      organizationId,
      wabaId,
      accessToken: token,
    });
    if (result.setupRequired) {
      return NextResponse.json(
        {
          error:
            'The template registry table has not been created yet. Run the WhatsAppTemplate SQL ' +
            '(prisma/migrations/20261213_whatsapp_template_registry) in Supabase, then sync again.',
          setupRequired: true,
        },
        { status: 503 }
      );
    }
    return NextResponse.json({ sync: result });
  } catch (err: any) {
    logApiError('[WhatsApp Templates Sync] error:', err);
    return NextResponse.json(
      { error: safePublicError(err, 'Could not sync templates from Meta.', 502) },
      { status: 502 }
    );
  }
}
