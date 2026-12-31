import { NextResponse } from 'next/server';
import { safePublicError, logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import { requireIntegrationManager } from '@/lib/integrations/whatsapp/config';
import { writeSensitiveAuditLog } from '@/lib/guardrails/audit';

/** Disconnects the tenant's WhatsApp number and wipes stored credentials. */
export async function POST() {
  try {
    const guard = await requireIntegrationManager();
    if (!guard.ok) {
      return NextResponse.json({ error: guard.error }, { status: guard.status });
    }

    await db.organization.update({
      where: { id: guard.organizationId },
      data: {
        whatsappPhoneNumberId: null,
        whatsappBusinessAccountId: null,
        whatsappAccessToken: null,
      },
    });

    const auditLogged = await writeSensitiveAuditLog({
      organizationId: guard.organizationId,
      actorId: guard.userId,
      action: 'WHATSAPP_DISCONNECTED',
      resourceType: 'Organization',
      resourceId: guard.organizationId,
      reason: 'WhatsApp number disconnected and stored token wiped by workspace manager',
    });

    return NextResponse.json({ success: true, auditLogged, message: 'WhatsApp disconnected. Inbound messages to that number will no longer be routed to this workspace.' });
  } catch (err: any) {
    logApiError('[WhatsApp Disconnect] Error:', err);
    return NextResponse.json({ error: safePublicError(err, 'Internal Server Error', 500) }, { status: 500 });
  }
}
