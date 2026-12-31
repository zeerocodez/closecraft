import { NextResponse } from 'next/server';
import { safePublicError, logApiError } from '@/lib/apiGuard';
import crypto from 'crypto';
import { db } from '@/lib/db';
import { encryptToken } from '@/lib/integrations/meta/crypto';
import { writeSensitiveAuditLog } from '@/lib/guardrails/audit';
import {
  requireIntegrationManager,
  fetchWhatsAppPhoneNumberInfo,
  phoneNumberBelongsToWaba,
  subscribeWabaToApp,
  isWabaSubscribedToApp,
  summarizeWhatsAppConnection,
} from '@/lib/integrations/whatsapp/config';
import {
  getEmbeddedSignupPublicConfig,
  exchangeEmbeddedSignupCode,
  resolveEmbeddedSignupAssets,
  registerWhatsAppPhoneNumber,
} from '@/lib/integrations/whatsapp/embeddedSignup';

/**
 * Completes WhatsApp Embedded Signup: the client connected their own
 * WhatsApp number through Meta's Facebook popup, so they never handled a
 * WABA ID, Phone Number ID or token. The browser sends only the single-use
 * authorization code plus the asset IDs Meta posted back; everything else
 * happens here:
 *   code -> Business Integration System User token (app secret stays server)
 *   IDs validated against the token's granted scopes (debug_token)
 *   WABA subscribed to this app so inbound messages reach the webhook
 *   number registered for Cloud API sending (two-step PIN)
 *   token stored encrypted, never returned to the browser
 * The manual ID/token connect route remains the fallback.
 */
export async function POST(req: Request) {
  try {
    const guard = await requireIntegrationManager();
    if (!guard.ok) {
      return NextResponse.json({ error: guard.error }, { status: guard.status });
    }
    const { organizationId } = guard;

    if (!getEmbeddedSignupPublicConfig().available) {
      return NextResponse.json(
        {
          error:
            'We will connect your WhatsApp number with you — tap Connect my WhatsApp with support and send us a message.',
        },
        { status: 503 },
      );
    }

    const body = await req.json().catch(() => ({}));
    const code = String(body.code || '').trim();
    const suppliedWabaId = String(body.wabaId || '').trim();
    const suppliedPhoneNumberId = String(body.phoneNumberId || '').trim();
    const pin = String(body.pin || '').trim();
    const flowEvent = String(body.flowEvent || '').trim().toUpperCase();

    if (!code || code.length < 10 || code.length > 2000) {
      return NextResponse.json(
        { error: 'Meta did not return a connection code. Connect again and finish the Facebook popup.' },
        { status: 400 },
      );
    }
    if (suppliedWabaId && !/^\d{5,25}$/.test(suppliedWabaId)) {
      return NextResponse.json({ error: 'Meta returned an invalid WhatsApp Business Account ID. Connect again.' }, { status: 400 });
    }
    if (suppliedPhoneNumberId && !/^\d{5,25}$/.test(suppliedPhoneNumberId)) {
      return NextResponse.json({ error: 'Meta returned an invalid phone number ID. Connect again.' }, { status: 400 });
    }
    if (pin && !/^\d{6}$/.test(pin)) {
      return NextResponse.json(
        { error: 'The two-step verification PIN must be exactly 6 digits, or leave it blank if your number has none.' },
        { status: 400 },
      );
    }

    // 1. Code -> client-scoped token. Single-use: no retries here.
    const { accessToken } = await exchangeEmbeddedSignupCode(code);

    // 2. Resolve + validate the selected WABA and number against the token.
    const { wabaId, phoneNumberId } = await resolveEmbeddedSignupAssets({
      accessToken,
      wabaId: suppliedWabaId || null,
      phoneNumberId: suppliedPhoneNumberId || null,
    });

    // A Phone Number ID routes inbound webhooks to exactly one workspace.
    const clash = await db.organization.findFirst({
      where: { whatsappPhoneNumberId: phoneNumberId, NOT: { id: organizationId } },
      select: { id: true },
    });
    if (clash) {
      return NextResponse.json(
        { error: 'That WhatsApp number is already connected to another CloseCraft workspace. Disconnect it there first.' },
        { status: 409 },
      );
    }

    const info = await fetchWhatsAppPhoneNumberInfo(phoneNumberId, accessToken);
    const belongs = await phoneNumberBelongsToWaba(wabaId, phoneNumberId, accessToken);
    if (belongs === false) {
      return NextResponse.json(
        { error: 'That phone number is not listed under the WhatsApp Business Account Meta returned. Connect again and select the number inside the popup.' },
        { status: 400 },
      );
    }

    // 3. Subscribe the WABA to this app — without it Meta withholds every
    // inbound message even though the webhook verifies green.
    const sub = await subscribeWabaToApp(wabaId, accessToken);
    if (!sub.subscribed) {
      return NextResponse.json(
        { error: `Your WhatsApp account was approved, but CloseCraft could not switch on inbound messages: ${sub.error}` },
        { status: 400 },
      );
    }
    const subscriptionVerified = await isWabaSubscribedToApp(wabaId, accessToken);
    if (subscriptionVerified === false) {
      return NextResponse.json(
        { error: 'Meta accepted the connection but has not listed CloseCraft on your WhatsApp Business Account yet. Connect again — if it persists, contact support.' },
        { status: 400 },
      );
    }

    // 4. Register the number for Cloud API sending. If the client gave no
    // PIN (number never had two-step verification), generate one, set it,
    // and return it once so they can save it — it is never stored or logged.
    // A number already CONNECTED (e.g. kept on the WhatsApp Business app via
    // coexistence) may refuse re-registration; that is not a failure.
    const generatedPin = pin ? null : String(crypto.randomInt(100000, 1000000));
    const registration = await registerWhatsAppPhoneNumber(
      phoneNumberId,
      accessToken,
      pin || generatedPin!,
    );
    let registrationWarning: string | undefined;
    let pinToSave: string | undefined;
    if (registration.registered) {
      if (generatedPin) pinToSave = generatedPin;
    } else {
      const live = await fetchWhatsAppPhoneNumberInfo(phoneNumberId, accessToken).catch(() => null);
      if (live?.status === 'CONNECTED') {
        registrationWarning =
          'Your number was already registered with Meta, so CloseCraft kept its existing registration and two-step PIN.';
      } else {
        return NextResponse.json(
          {
            error: `Your WhatsApp account was approved, but Meta could not register the number for sending: ${registration.error} If your number already has a two-step verification PIN, enter it and connect again.`,
          },
          { status: 400 },
        );
      }
    }

    // 5. Store encrypted; the token never goes back to the browser.
    const org = await db.organization.update({
      where: { id: organizationId },
      data: {
        whatsappPhoneNumberId: phoneNumberId,
        whatsappBusinessAccountId: wabaId,
        whatsappAccessToken: encryptToken(accessToken),
        whatsappNumber: info.displayPhoneNumber || undefined,
      },
    });

    const auditLogged = await writeSensitiveAuditLog({
      organizationId,
      actorId: guard.userId,
      action: 'WHATSAPP_CONNECTED',
      resourceType: 'Organization',
      resourceId: organizationId,
      reason: 'Tenant WhatsApp Business number connected via Embedded Signup',
      metadata: {
        method: 'embedded_signup',
        phoneNumberId,
        hasWabaId: true,
        subscriptionAttempted: true,
        subscribed: true,
        registered: registration.registered,
        coexistence: flowEvent === 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING',
      },
    });

    return NextResponse.json({
      success: true,
      auditLogged,
      message: `WhatsApp connected: ${info.verifiedName || 'Business'} ${info.displayPhoneNumber || ''}`.trim(),
      connection: summarizeWhatsAppConnection(org),
      subscription: { attempted: true, subscribed: true, verified: subscriptionVerified },
      verifiedName: info.verifiedName,
      qualityRating: info.qualityRating,
      warning: registrationWarning,
      // Shown once to the workspace manager who just connected, only when
      // CloseCraft set a brand-new two-step PIN on their number.
      pinToSave,
    });
  } catch (err: any) {
    logApiError('[WhatsApp Embedded Signup] Error:', err);
    return NextResponse.json(
      { error: safePublicError(err, 'Could not complete the Facebook connection. Connect again and finish every step.', 400) },
      { status: 400 },
    );
  }
}
