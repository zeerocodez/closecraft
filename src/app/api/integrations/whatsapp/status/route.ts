import { NextResponse } from 'next/server';
import { safePublicError, requireWorkspaceMember, logApiError } from '@/lib/apiGuard';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import {
  summarizeWhatsAppConnection,
  getStoredWhatsAppToken,
  fetchWhatsAppPhoneNumberInfo,
  isWabaSubscribedToApp,
} from '@/lib/integrations/whatsapp/config';
import { funnelReadiness, webhookConfiguredFromEnv } from '@/lib/funnel/readiness';
import { getEmbeddedSignupPublicConfig } from '@/lib/integrations/whatsapp/embeddedSignup';

/**
 * Returns the workspace's WhatsApp connection state. Never exposes the token.
 * With ?live=1 it also re-validates the stored credentials against Meta, so
 * the settings page can show a truthful health state instead of assuming.
 */
export async function GET(req: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const organizationId = (session as any).organizationId;
    if (!organizationId) {
      return NextResponse.json({ error: 'Missing organization context' }, { status: 400 });
    }
    // Membership re-read (security phase 2): the JWT organisation claim
    // alone must not authorise access — a removed/demoted member loses
    // access immediately, not at token expiry.
    const guard = await requireWorkspaceMember(db, session);
    if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });

    const org = await db.organization.findUnique({
      where: { id: organizationId },
      select: {
        whatsappPhoneNumberId: true,
        whatsappBusinessAccountId: true,
        whatsappNumber: true,
        whatsappAccessToken: true,
      },
    });
    if (!org) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 404 });
    }

    const connection = summarizeWhatsAppConnection(org);
    const { searchParams } = new URL(req.url);
    let live: { ok: boolean; verifiedName?: string; qualityRating?: string; error?: string; subscribed?: boolean | null } | undefined;

    if (connection.connected && searchParams.get('live') === '1') {
      const token = getStoredWhatsAppToken(org);
      try {
        const info = await fetchWhatsAppPhoneNumberInfo(connection.phoneNumberId!, token!);
        live = { ok: true, verifiedName: info.verifiedName, qualityRating: info.qualityRating };
        // A reachable number is only half the inbound chain: the WABA must
        // also be subscribed to the app. Report it when the account ID is
        // known; null means the check could not be performed, not "no".
        if (connection.businessAccountId) {
          live.subscribed = await isWabaSubscribedToApp(connection.businessAccountId, token!);
        }
      } catch (err: any) {
        live = { ok: false, error: safePublicError(err, 'Stored credentials were rejected by Meta', 500) };
      }
    }

    // Funnel readiness: connected is not working. Dry-run dispatch,
    // missing approved template, unsubscribed WABA or missing webhook
    // config each block the under-a-minute promise — name them here.
    let approvedTemplateCount: number | null = null;
    try {
      approvedTemplateCount = await (db as any).whatsAppTemplate.count({
        where: { organizationId, status: 'APPROVED' },
      });
    } catch { approvedTemplateCount = null; }
    const metaIntegration = await db.metaIntegration.findUnique({
      where: { organizationId }, select: { status: true },
    }).catch(() => null);
    const readiness = funnelReadiness({
      metaConnected: metaIntegration?.status === 'CONNECTED',
      whatsappConnected: connection.connected,
      liveDispatchEnabled: process.env.WHATSAPP_LIVE_DISPATCH_ENABLED === 'true',
      approvedTemplateCount,
      wabaSubscribed: live?.subscribed ?? null,
      webhookConfigured: webhookConfiguredFromEnv(process.env),
    });
    return NextResponse.json({
      connection,
      live,
      liveDispatchEnabled: process.env.WHATSAPP_LIVE_DISPATCH_ENABLED === 'true',
      approvedTemplateCount,
      readiness,
      // Public Embedded Signup launch config (app ID + configuration ID are
      // not secrets) so Settings can offer "Connect with Facebook" when the
      // Meta configuration exists, and say plainly when it does not yet.
      embeddedSignup: getEmbeddedSignupPublicConfig(),
    });
  } catch (err: any) {
    logApiError('[WhatsApp Status] Error:', err);
    return NextResponse.json({ error: safePublicError(err, 'Internal Server Error', 500) }, { status: 500 });
  }
}
