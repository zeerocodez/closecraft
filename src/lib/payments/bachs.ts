import crypto from 'crypto';
import { db, withTenantContext } from '@/lib/db';
import { ensureDeliveryTasksForClientService } from '@/lib/services/deliveryTasks';
import {
  classifyBachsInvoice, parseMetadata, paymentTagMetadata, purposeForInvoiceType,
} from '@/lib/payments/payment-tags';

export function getBachsApiBase(): string {
  if (process.env.BACHS_API_BASE) {
    return process.env.BACHS_API_BASE.replace(/\/$/, '');
  }

  const isSandboxForced = process.env.BACHS_FORCE_SANDBOX === 'true';
  if (isSandboxForced) {
    return 'https://sandbox-api.bachs.io';
  }

  const key = process.env.BACHS_SECRET_KEY || process.env.BACHS_API_KEY || '';
  const isLiveKey = key.startsWith('sk_live_') || key.startsWith('sec_live_') || key.startsWith('live_');
  const isExplicitLive = process.env.BACHS_MODE === 'live' || process.env.BACHS_FORCE_SANDBOX === 'false';
  const isProduction = process.env.NODE_ENV === 'production';

  if (isLiveKey || isExplicitLive || isProduction) {
    return 'https://api.bachs.io';
  }

  return 'https://sandbox-api.bachs.io';
}

export interface BachsCheckoutParams {
  amount?: number; // e.g. 15000 or 35000
  currency?: string; // e.g. 'NGN', 'USD', 'GBP', 'CAD'
  customerEmail?: string;
  customerName?: string;
  customerPhone?: string;
  organizationId: string;
  invoiceId?: string;
  engagementId?: string;
  type?:
    | 'SOFTWARE_SUBSCRIPTION'
    | 'WORKSPACE_INVOICE'
    | 'PILOT_ENGAGEMENT'
    | 'PERFORMANCE_FEE'
    | 'GROWTH_SERVICE'
    | 'LEAD_RECOVERY'
    | 'USAGE_CREDIT'
    | 'DSS_TUITION'
    | 'DFY_BUNDLE'
    | 'DFY_BUNDLE_BALANCE'
    | 'DIGITAL_PRODUCT'
    | 'SERVICE_PURCHASE';
  plan?: 'STARTER' | 'GROWTH' | 'SCALE' | 'ENTERPRISE' | 'PRO';
  billingInterval?: 'MONTHLY' | 'ANNUAL';
  marketRegion?: string;
  successUrl: string;
  cancelUrl: string;
  metadata?: Record<string, any>;
}

export interface BachsCheckoutResult {
  checkoutId: string;
  checkoutUrl: string;
  status: string;
  invoiceNumber: string;
  invoiceId: string;
}

/**
 * Creates a Bachs hosted checkout session.
 * Official convention: Money is always an exact decimal string at the currency's precision ("15000.00").
 * Raw pricing checkout uses { pricing: { currency: "NGN", amount: "15000.00" } }.
 * Never use minor units for Bachs.
 */
export async function createBachsCheckoutSession(params: BachsCheckoutParams): Promise<BachsCheckoutResult> {
  const apiKey = process.env.BACHS_SECRET_KEY || process.env.BACHS_API_KEY;

  let invoice: any = null;

  if (params.invoiceId) {
    invoice = await db.bachsInvoice.findUnique({
      where: { id: params.invoiceId }
    });

    if (!invoice) {
      throw new Error(`Invoice with ID ${params.invoiceId} not found`);
    }

    if (invoice.organizationId !== params.organizationId) {
      throw new Error("Unauthorized: Invoice does not belong to this organization");
    }

    if (['PAID', 'CONFIRMED', 'FUNDS_AVAILABLE'].includes(invoice.status)) {
      throw new Error(`Invoice ${invoice.invoiceNumber} is already paid`);
    }
  } else {
    // Derive amount and currency server-side
    const baseAmount = params.amount ?? 15000.0;
    const currency = params.currency || 'NGN';
    // Payment tagging (11 Dec 2026): product reference prefix on
    // every invoice — DSS-… for DSS tuition, CC-… for CloseCraft.
    const invoiceNumber = params.type === 'DSS_TUITION'
      ? `DSS-${currency}-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`
      : `CC-INV-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;

    invoice = await db.bachsInvoice.create({
      data: {
        organizationId: params.organizationId,
        engagementId: params.engagementId || null,
        invoiceNumber,
        type: params.type || 'WORKSPACE_INVOICE',
        amount: baseAmount,
        currency,
        status: 'APPROVED',
        customerEmail: params.customerEmail || null,
        customerName: params.customerName || null,
        metadata: JSON.stringify({
          ...(params.metadata || {}),
          ...paymentTagMetadata(
            params.type === 'DSS_TUITION' ? 'DSS' : 'CLOSECRAFT_SAAS',
            purposeForInvoiceType((params.metadata as any)?.type || params.type) || 'CloseCraft payment',
          ),
        }),
      }
    });
  }

  // Payment tag for this checkout: stored tags win, else provable
  // classification from invoice type/reference. Persisted back onto
  // the invoice so the webhook and admin split read the same tags.
  const paymentTag = classifyBachsInvoice({
    type: invoice.type,
    invoiceNumber: invoice.invoiceNumber,
    metadata: { ...parseMetadata(invoice.metadata), ...(params.metadata || {}) },
  });
  if (paymentTag.product !== 'UNCLASSIFIED' && !parseMetadata(invoice.metadata).product) {
    const mergedMetadata = JSON.stringify({
      ...parseMetadata(invoice.metadata),
      ...paymentTagMetadata(paymentTag.product, paymentTag.purpose),
    });
    await db.bachsInvoice.update({
      where: { id: invoice.id },
      data: { metadata: mergedMetadata },
    }).catch(() => {});
    invoice = { ...invoice, metadata: mergedMetadata };
  }

  // Derive amount and currency strictly server-side from invoice record
  const finalAmount = invoice.amount;
  const currency = invoice.currency || 'NGN';
  const decimalAmount = finalAmount.toFixed(2);
  const idempotencyKey = `checkout-${invoice.id}-${Date.now()}`;

  const publicFallback = (process.env.NEXT_PUBLIC_APP_URL && !process.env.NEXT_PUBLIC_APP_URL.includes('localhost'))
    ? process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, '')
    : 'https://www.closecrafthq.com';

  let safeSuccessUrl = params.successUrl;
  let safeCancelUrl = params.cancelUrl;

  if (safeSuccessUrl.includes('localhost') || safeSuccessUrl.includes('127.0.0.1')) {
    safeSuccessUrl = safeSuccessUrl.replace(/https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/, publicFallback);
  }
  if (safeCancelUrl.includes('localhost') || safeCancelUrl.includes('127.0.0.1')) {
    safeCancelUrl = safeCancelUrl.replace(/https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/, publicFallback);
  }

  const resolvedSuccessUrl = safeSuccessUrl.includes('?')
    ? `${safeSuccessUrl}&checkout_id={CHECKOUT_ID}&invoice_id=${invoice.id}`
    : `${safeSuccessUrl}?checkout_id={CHECKOUT_ID}&invoice_id=${invoice.id}`;

  if (!apiKey) {
    if (process.env.NODE_ENV === 'production' || process.env.ALLOW_PAYMENT_SIMULATOR !== 'true') {
      throw new Error('Bachs API key is required');
    }
    // If Bachs API key is not yet configured, provide simulated sandbox checkout
    const simulatedCheckoutId = `chk_mock_${invoice.id}_${Date.now()}`;
    const simulatedCheckoutUrl = `/billing/checkout/mock?checkout_id=${simulatedCheckoutId}&invoice_id=${invoice.id}&amount=${decimalAmount}&currency=${currency}`;

    await db.bachsInvoice.update({
      where: { id: invoice.id },
      data: {
        bachsCheckoutId: simulatedCheckoutId,
        bachsCheckoutUrl: simulatedCheckoutUrl,
      }
    });

    await db.paymentAttempt.create({
      data: {
        invoiceId: invoice.id,
        organizationId: invoice.organizationId,
        checkoutId: simulatedCheckoutId,
        idempotencyKey,
        amount: finalAmount,
        currency,
        status: 'PENDING',
        provider: 'BACHS',
        rawResponse: JSON.stringify({ checkout_id: simulatedCheckoutId, simulated: true }),
      }
    });

    return {
      checkoutId: simulatedCheckoutId,
      checkoutUrl: simulatedCheckoutUrl,
      status: 'open',
      invoiceNumber: invoice.invoiceNumber,
      invoiceId: invoice.id,
    };
  }

  // Raw pricing checkout payload adhering strictly to Bachs specification
  const payload = {
    pricing: {
      currency,
      amount: decimalAmount,
    },
    customer: params.customerEmail ? {
      email: params.customerEmail,
      name: params.customerName || undefined,
      phone_number: params.customerPhone || undefined,
    } : undefined,
    success_url: resolvedSuccessUrl,
    cancel_url: safeCancelUrl,
    reference: invoice.invoiceNumber,
    metadata: {
      organizationId: invoice.organizationId,
      invoiceId: invoice.id,
      engagementId: invoice.engagementId || '',
      type: invoice.type,
      plan: params.plan || (params.metadata as any)?.plan || 'STARTER',
      ...(params.metadata || {}),
      ...(paymentTag.product === 'UNCLASSIFIED'
        ? {}
        : paymentTagMetadata(paymentTag.product, paymentTag.purpose)),
      reference: invoice.invoiceNumber,
    }
  };

  const response = await fetch(`${getBachsApiBase()}/v1/checkout-sessions`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('[Bachs] Checkout session creation failed:', response.status, errorText);
    throw new Error(`Bachs checkout creation failed: ${response.statusText} - ${errorText}`);
  }

  const data = await response.json();
  const checkoutId = data.checkout_id || data.id;
  const checkoutUrl = data.checkout_url || data.url;

  // Persist checkout_id and checkout_url on invoice
  await db.bachsInvoice.update({
    where: { id: invoice.id },
    data: {
      bachsCheckoutId: checkoutId,
      bachsCheckoutUrl: checkoutUrl,
    }
  });

  // Record payment attempt
  await db.paymentAttempt.create({
    data: {
      invoiceId: invoice.id,
      organizationId: invoice.organizationId,
      checkoutId,
      idempotencyKey,
      amount: finalAmount,
      currency,
      status: 'PENDING',
      provider: 'BACHS',
      rawResponse: JSON.stringify(data),
    }
  });

  return {
    checkoutId,
    checkoutUrl,
    status: data.status || 'open',
    invoiceNumber: invoice.invoiceNumber,
    invoiceId: invoice.id,
  };
}

/**
 * Verifies Bachs webhook authenticity.
 * Checks Svix headers (svix-id, svix-timestamp, svix-signature / webhook-signature)
 * and Bachs V2 headers (X-Bachs-Signature-V2, X-Bachs-Signature, X-Bachs-Timestamp).
 * Supports both whsec_ base64 secrets and standard utf8 secrets, with base64 and hex signature digests.
 * Uses HMAC-SHA256 with 300s replay tolerance.
 */
export function verifyBachsWebhookSignature(
  rawBody: string,
  headers: Headers | Record<string, string | null | undefined>,
  secret: string,
  toleranceSeconds: number = 300
): { isValid: boolean; timestamp?: number; error?: string } {
  if (!secret) {
    return { isValid: false, error: 'Webhook secret is not configured' };
  }

  const secrets = secret.split(',').map(s => s.trim()).filter(Boolean);
  if (secrets.length > 1) {
    let lastResult: { isValid: boolean; timestamp?: number; error?: string } = { isValid: false, error: 'Signature mismatch' };
    for (const singleSecret of secrets) {
      const res = verifyBachsWebhookSignature(rawBody, headers, singleSecret, toleranceSeconds);
      if (res.isValid) return res;
      lastResult = res;
    }
    return lastResult;
  }

  const getHeader = (name: string): string | null => {
    if (typeof (headers as any).get === 'function') {
      return (headers as Headers).get(name) || (headers as Headers).get(name.toLowerCase());
    }
    const record = headers as Record<string, string | null | undefined>;
    return record[name] || record[name.toLowerCase()] || null;
  };

  const v2Header = getHeader('X-Bachs-Signature-V2') || getHeader('x-bachs-signature-v2');
  const sigHeader = getHeader('X-Bachs-Signature') || getHeader('x-bachs-signature') || getHeader('webhook-signature') || getHeader('svix-signature');
  const timestampHeader = getHeader('X-Bachs-Timestamp') || getHeader('x-bachs-timestamp') || getHeader('webhook-timestamp') || getHeader('svix-timestamp');
  const msgIdHeader = getHeader('X-Bachs-Id') || getHeader('x-bachs-id') || getHeader('webhook-id') || getHeader('svix-id');

  // Strategy 1: X-Bachs-Signature-V2 (t={timestamp},v1={sig})
  if (v2Header) {
    const parts = v2Header.split(',').map(p => p.trim());
    let timestamp: number | null = null;
    const signatures: string[] = [];

    for (const part of parts) {
      const [k, v] = part.split('=');
      if (k === 't' && v) timestamp = parseInt(v, 10);
      if (k === 'v1' && v) signatures.push(v);
    }

    if (!timestamp || signatures.length === 0) {
      return { isValid: false, error: 'Malformed X-Bachs-Signature-V2 header' };
    }

    const nowSeconds = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSeconds - timestamp) > toleranceSeconds) {
      return { isValid: false, error: 'Webhook timestamp outside tolerance window (replay protection)' };
    }

    const message = `${timestamp}.${rawBody}`;
    const expectedHex = crypto.createHmac('sha256', secret).update(message, 'utf8').digest('hex');
    const expectedBase64 = crypto.createHmac('sha256', secret).update(message, 'utf8').digest('base64');

    const match = signatures.some(sig => {
      try {
        if (crypto.timingSafeEqual(Buffer.from(sig, 'hex'), Buffer.from(expectedHex, 'hex'))) return true;
      } catch {}
      try {
        if (crypto.timingSafeEqual(Buffer.from(sig, 'base64'), Buffer.from(expectedBase64, 'base64'))) return true;
      } catch {}
      return false;
    });

    return { isValid: match, timestamp, error: match ? undefined : 'Signature mismatch' };
  }

  // Strategy 2: Svix / Standard Webhook headers (webhook-signature / svix-signature + webhook-timestamp)
  if (sigHeader && timestampHeader) {
    const timestamp = parseInt(timestampHeader, 10);
    if (isNaN(timestamp)) {
      return { isValid: false, error: 'Invalid timestamp format' };
    }

    const nowSeconds = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSeconds - timestamp) > toleranceSeconds) {
      return { isValid: false, error: 'Webhook timestamp outside tolerance window (replay protection)' };
    }

    // Prepare secrets: check if secret is whsec_ base64 formatted
    const secretBuffers: Buffer[] = [];
    if (secret.startsWith('whsec_')) {
      try {
        secretBuffers.push(Buffer.from(secret.slice(6), 'base64'));
      } catch {}
    }
    secretBuffers.push(Buffer.from(secret, 'utf8'));

    // Prepare candidate payloads to sign (Svix signs msg_id.timestamp.body; Bachs signs timestamp.body)
    const messages: string[] = [];
    if (msgIdHeader) {
      messages.push(`${msgIdHeader}.${timestamp}.${rawBody}`);
    }
    messages.push(`${timestamp}.${rawBody}`);

    // Parse signatures from sigHeader (may be space-delimited "v1,abc v1,def" or single token)
    const rawTokens = sigHeader.split(/\s+/).map(t => t.trim()).filter(Boolean);
    const candidateSignatures: string[] = [];
    for (const tok of rawTokens) {
      if (tok.startsWith('v1,')) {
        candidateSignatures.push(tok.slice(3));
      } else if (tok.startsWith('v1=')) {
        candidateSignatures.push(tok.slice(3));
      } else {
        candidateSignatures.push(tok);
      }
    }

    for (const secBuf of secretBuffers) {
      for (const msg of messages) {
        const expectedHex = crypto.createHmac('sha256', secBuf).update(msg, 'utf8').digest('hex');
        const expectedBase64 = crypto.createHmac('sha256', secBuf).update(msg, 'utf8').digest('base64');

        for (const sig of candidateSignatures) {
          try {
            if (crypto.timingSafeEqual(Buffer.from(sig, 'hex'), Buffer.from(expectedHex, 'hex'))) {
              return { isValid: true, timestamp };
            }
          } catch {}
          try {
            if (crypto.timingSafeEqual(Buffer.from(sig, 'base64'), Buffer.from(expectedBase64, 'base64'))) {
              return { isValid: true, timestamp };
            }
          } catch {}
        }
      }
    }

    return { isValid: false, timestamp, error: 'Signature mismatch' };
  }

  // Strategy 3: Single hex/base64 signature without timestamp header
  if (sigHeader && !timestampHeader) {
    const expectedHex = crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
    const expectedBase64 = crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('base64');
    try {
      if (crypto.timingSafeEqual(Buffer.from(sigHeader, 'hex'), Buffer.from(expectedHex, 'hex'))) {
        return { isValid: true };
      }
    } catch {}
    try {
      if (crypto.timingSafeEqual(Buffer.from(sigHeader, 'base64'), Buffer.from(expectedBase64, 'base64'))) {
        return { isValid: true };
      }
    } catch {}
    return { isValid: false, error: 'Signature mismatch' };
  }

  return { isValid: false, error: 'Missing Bachs signature headers' };
}

/**
 * Idempotently handles Bachs webhook events.
 * Double-level idempotency:
 * 1. Event-level: ignores duplicate webhook event IDs (WebhookEvent table)
 * 2. Invoice-level: does not re-process already fulfilled invoices
 * Entitlement is granted strictly via invoice-to-workspace relationship (never merely payer email).
 */

/** Merge the provable payment tag into stored invoice metadata (webhook persistence). */
function taggedInvoiceMetadata(invoice: any, eventMetadata: Record<string, any> = {}): string {
  const existing = parseMetadata(invoice?.metadata);
  if (existing.product) return JSON.stringify(existing);
  const tag = classifyBachsInvoice({
    type: invoice?.type,
    invoiceNumber: invoice?.invoiceNumber,
    metadata: { ...existing, ...eventMetadata },
  });
  if (tag.product === 'UNCLASSIFIED') return JSON.stringify(existing);
  return JSON.stringify({ ...existing, ...paymentTagMetadata(tag.product, tag.purpose) });
}

export async function processBachsWebhookEvent(event: any): Promise<{
  handled: boolean;
  duplicate?: boolean;
  alreadyFulfilled?: boolean;
  details?: string;
  error?: string;
}> {
  const eventId = event.id;
  const eventType = event.type || event.event;
  const eventData = event.data || {};
  const metadata = eventData.metadata || event.metadata || {};

  console.log(`[Bachs Webhook] Processing event: ${eventType}, ID: ${eventId || 'N/A'}`);

  // Level 1: Event-level idempotency
  if (eventId) {
    const existingEvent = await db.webhookEvent.findUnique({
      where: { eventId }
    });
    if (existingEvent) {
      console.log(`[Bachs Webhook] Event ${eventId} already processed, skipping`);
      return { handled: true, duplicate: true, details: `Event ${eventId} already processed` };
    }
  }

  // Fulfill on collection.succeeded or equivalent successful payment events
  if (eventType === 'collection.succeeded' || eventType === 'invoice.paid' || eventType === 'checkout.completed') {
    const checkoutId = eventData.checkout_id || eventData.id;
    const chargeId = eventData.charge_id || eventData.payment_id || eventData.id;
    const invoiceId = metadata.invoiceId;
    const engagementId = metadata.engagementId;
    const purchaseType = metadata.type || 'WORKSPACE_INVOICE';
    // Invoice type is authoritative (DSS tuition invoices carry it).

    // Find invoice by invoiceId or checkoutId
    let invoice = null;
    if (invoiceId) {
      invoice = await db.bachsInvoice.findUnique({ where: { id: invoiceId } });
    }
    if (!invoice && checkoutId) {
      invoice = await db.bachsInvoice.findFirst({
        where: {
          OR: [
            { bachsCheckoutId: checkoutId },
            { id: checkoutId }
          ]
        }
      });
    }

    if (!invoice) {
      console.warn(`[Bachs Webhook] No invoice found for checkout_id=${checkoutId}, invoiceId=${invoiceId}`);
      return { handled: false, details: 'Invoice not found' };
    }

    // Level 2: Invoice-level idempotency
    if (['PAID', 'CONFIRMED', 'FUNDS_AVAILABLE'].includes(invoice.status)) {
      console.log(`[Bachs Webhook] Invoice ${invoice.invoiceNumber} is already fulfilled`);
      // Record event so subsequent retries are recognized as duplicates
      if (eventId) {
        await db.webhookEvent.create({
          data: {
            eventId,
            provider: 'BACHS',
            eventType,
            status: 'PROCESSED',
            payload: JSON.stringify(event),
          }
        }).catch(() => {});
      }
      return { handled: true, alreadyFulfilled: true, details: `Invoice ${invoice.invoiceNumber} already marked as paid` };
    }

    // Verify expected amount and currency
    if (eventData.amount !== undefined && eventData.amount !== null) {
      const payloadAmount = parseFloat(eventData.amount);
      if (!isNaN(payloadAmount) && Math.abs(payloadAmount - invoice.amount) > 0.01) {
        console.error(`[Bachs Webhook] Amount mismatch: expected ${invoice.amount}, received ${payloadAmount}`);
        return { handled: false, error: `Amount mismatch: expected ${invoice.amount}, got ${payloadAmount}` };
      }
    }

    if (eventData.currency) {
      const payloadCurrency = String(eventData.currency).toUpperCase();
      if (payloadCurrency !== invoice.currency.toUpperCase()) {
        console.error(`[Bachs Webhook] Currency mismatch: expected ${invoice.currency}, received ${payloadCurrency}`);
        return { handled: false, error: `Currency mismatch: expected ${invoice.currency}, got ${payloadCurrency}` };
      }
    }

    // Entitlement granted strictly through authenticated invoice-to-workspace relationship
    const targetOrgId = invoice.organizationId;
    const now = new Date();

    // 1. Mark invoice as PAID with immutable receipt reference
    const receiptNumber = invoice.receiptNumber || `CC-RCPT-${invoice.invoiceNumber.replace(/^INV-|^CC-INV-/, '')}`;
    await withTenantContext({ isServiceRole: true, organizationId: targetOrgId }, async (tx) => {
      await tx.bachsInvoice.update({
        where: { id: invoice.id },
        data: {
          status: 'PAID',
          receiptNumber,
          bachsChargeId: chargeId || invoice.bachsChargeId,
          paidAt: now,
          fundsAvailableAt: now,
          metadata: taggedInvoiceMetadata(invoice, metadata),
        }
      });
    });

    // Increment promo code usage if applicable
    if (invoice.promotionalCode) {
      await db.promotionalCode.updateMany({
        where: { code: invoice.promotionalCode },
        data: { redemptionsCount: { increment: 1 } }
      }).catch(() => {});
    }

    // 2. Mark payment attempt as SUCCEEDED
    if (checkoutId) {
      await db.paymentAttempt.updateMany({
        where: { checkoutId },
        data: { status: 'SUCCEEDED' }
      });
    }

    // 3.0 Fulfill DSS tuition (diaspora USD + naira, 11 Dec 2026):
    // enrolment + cohort/pod + claim email, only after the verified
    // amount/currency checks above. Idempotent via paid enrolment.
    if (invoice.type === 'DSS_TUITION') {
      const { fulfilDssBachsInvoice } = await import('@/lib/dss/bachs-tuition');
      const { activatePaidEnrolment } = await import('@/lib/dss/paid-enrolment');
      const { confirmScholarship } = await import('@/lib/dss/scholarship');
      const { confirmStarterCredit, grantStarterCredit } = await import('@/lib/dss/starter-credit');
      const { sendClaimWelcomeEmail, sendPlacementEmail } = await import('@/lib/dss/emails');
      const result = await fulfilDssBachsInvoice(invoice, {
        activate: (input: any) => activatePaidEnrolment(db as any, input),
        confirmScholarship: (input: any) => confirmScholarship(db as any, input),
        confirmStarterCredit: (input: any) => confirmStarterCredit(db as any, input),
        grantStarterCredit: (input: any) => grantStarterCredit(db as any, input),
        markTuitionPlanFirstPaid: async (orderReference: string) => {
          await (db as any).dssTuitionPlan.updateMany({
            where: { orderReference, firstPaidAt: null },
            data: { status: 'ACTIVE_BALANCE_OUTSTANDING', firstPaidAt: new Date() },
          });
        },
        sendClaim: (input: any) => sendClaimWelcomeEmail(input),
        sendPlacement: (input: any) => sendPlacementEmail(db as any, input),
      });
      if (!result.fulfilled) {
        console.error(`[Bachs Webhook] DSS tuition not fulfilled for ${invoice.invoiceNumber}: ${result.reason}`);
        return { handled: false, error: `DSS tuition fulfilment refused: ${result.reason}` };
      }
      await db.auditLog.create({
        data: {
          organizationId: targetOrgId, actorType: 'INTEGRATION',
          action: 'DSS_BACHS_TUITION_PAID', resourceType: 'BILLING',
          resourceId: invoice.id,
          newState: JSON.stringify({ invoiceNumber: invoice.invoiceNumber, amount: invoice.amount, currency: invoice.currency, enrollmentId: result.enrollmentId }),
        },
      }).catch(() => {});
    }

    // 3. Fulfill Workspace Subscription / Software Access
    if (purchaseType === 'SOFTWARE_SUBSCRIPTION' || purchaseType === 'WORKSPACE_INVOICE') {
      let parsedMetadata: any = {};
      try {
        parsedMetadata = typeof invoice.metadata === 'string' ? JSON.parse(invoice.metadata) : (invoice.metadata || {});
      } catch (_) {}

      const { normalizePlanCode, resolveServerPlanPrice } = await import('@/lib/billing/catalog');
      const { calculateNextPaidThroughDate } = await import('@/lib/payments/subscription');
      const { DEFAULT_GRACE_PERIOD_DAYS } = await import('@/lib/billing/stateMachine');

      const rawPlan = metadata.plan || parsedMetadata.plan || (invoice.amount >= 70000 && invoice.currency === 'NGN' ? 'SCALE' : invoice.amount >= 30000 && invoice.currency === 'NGN' ? 'GROWTH' : 'STARTER');
      const targetPlan = normalizePlanCode(rawPlan);
      const billingInterval = (metadata.billingInterval || parsedMetadata.billingInterval || invoice.billingInterval || 'MONTHLY').toUpperCase() === 'ANNUAL' ? 'ANNUAL' : 'MONTHLY';
      const marketRegion = metadata.marketRegion || parsedMetadata.marketRegion || 'NG';

      let planPrice = invoice.amount;
      let planSeats = targetPlan === 'SCALE' ? 15 : targetPlan === 'GROWTH' ? 5 : 2;
      try {
        const resolved = await resolveServerPlanPrice({
          planCode: targetPlan,
          marketRegion,
          currency: invoice.currency,
          billingInterval,
        });
        planPrice = resolved.priceRow.monthlyPrice;
        planSeats = resolved.entitlements?.maxTeamMembers || planSeats;
      } catch {
        // Enterprise custom invoice or direct amount fallback
      }

      const sub = await db.workspaceSubscription.findUnique({
        where: { organizationId: targetOrgId }
      });

      const graceDays = sub?.gracePeriodDays || DEFAULT_GRACE_PERIOD_DAYS;
      const durationMonths = billingInterval === 'ANNUAL' ? 12 : 1;
      const { nextPaidThroughDate: nextPaidThrough, gracePeriodEndsAt: gracePeriodEnd } = calculateNextPaidThroughDate(
        sub?.paidThroughDate || null,
        durationMonths,
        graceDays
      );

      const fromStatus = sub?.status || 'NONE';
      const fromPlan = sub?.plan || null;

      const updatedSub = await db.workspaceSubscription.upsert({
        where: { organizationId: targetOrgId },
        update: {
          status: 'ACTIVE',
          plan: targetPlan,
          pricePerMonth: planPrice,
          currency: invoice.currency || 'NGN',
          billingInterval,
          billingMode: billingInterval === 'ANNUAL' ? 'MANUAL_ANNUAL' : 'MANUAL_MONTHLY',
          marketRegion,
          maxInternalSeats: planSeats,
          paidThroughDate: nextPaidThrough,
          gracePeriodEndsAt: gracePeriodEnd,
          pastDueSince: null,
          cancelledAt: null,
          cancelAtPeriodEnd: false,
          suspendedAt: null,
          expiredAt: null,
        },
        create: {
          organizationId: targetOrgId,
          status: 'ACTIVE',
          plan: targetPlan,
          pricePerMonth: planPrice,
          currency: invoice.currency || 'NGN',
          billingInterval,
          billingMode: billingInterval === 'ANNUAL' ? 'MANUAL_ANNUAL' : 'MANUAL_MONTHLY',
          marketRegion,
          maxInternalSeats: planSeats,
          gracePeriodDays: graceDays,
          trialStartedAt: now,
          trialEndsAt: now,
          paidThroughDate: nextPaidThrough,
          gracePeriodEndsAt: gracePeriodEnd,
        }
      });

      await db.subscriptionEvent.create({
        data: {
          organizationId: targetOrgId,
          subscriptionId: updatedSub.id,
          eventType: fromStatus === 'ACTIVE' ? (fromPlan !== targetPlan ? 'UPGRADED' : 'RENEWED') : 'ACTIVATED',
          fromStatus,
          toStatus: 'ACTIVE',
          fromPlan,
          toPlan: targetPlan,
          actorType: 'WEBHOOK',
          reason: `Payment verified via Bachs.io (${invoice.invoiceNumber}, ${billingInterval})`,
          metadata: { invoiceId: invoice.id, receiptNumber, amount: invoice.amount, currency: invoice.currency },
        }
      }).catch(() => {});

      await db.organization.update({
        where: { id: targetOrgId },
        data: { plan: targetPlan, status: 'APPROVED' }
      });

      await db.auditLog.create({
        data: {
          organizationId: targetOrgId,
          actorType: 'INTEGRATION',
          action: 'WORKSPACE_INVOICE_PAID',
          resourceType: 'BILLING',
          resourceId: invoice.id,
          newState: JSON.stringify({ plan: targetPlan, billingInterval, paidThroughDate: nextPaidThrough, amount: invoice.amount, receiptNumber })
        }
      });

      // Dispatch CC-05: Payment Received & Subscription Active (non-blocking)
      try {
        const { sendTransactionalEmailEvent } = await import('@/lib/email/service');
        const { formatMoneyDisplay } = await import('@/lib/billing/catalog');
        const orgRecord = await db.organization.findUnique({
          where: { id: targetOrgId },
          include: {
            members: {
              where: { role: 'OWNER' },
              include: { user: true }
            }
          }
        });
        const recipientEmail = invoice.customerEmail || orgRecord?.members[0]?.user?.email;
        if (recipientEmail) {
          const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://www.closecrafthq.com';
          await sendTransactionalEmailEvent({
            templateId: 'CC-05',
            recipientEmail,
            recipientName: orgRecord?.name || 'Workspace Owner',
            data: {
              first_name: orgRecord?.members[0]?.user?.name?.split(' ')[0] || 'there',
              workspace_name: orgRecord?.name || 'Your Workspace',
              plan_name: targetPlan,
              billing_period: billingInterval === 'ANNUAL' ? 'Annual (12 Months)' : 'Monthly',
              amount_paid: formatMoneyDisplay(invoice.amount, invoice.currency),
              payment_reference: `${invoice.invoiceNumber} / Receipt ${receiptNumber}`,
              dashboard_url: `${baseUrl}/dashboard`,
              billing_url: `${baseUrl}/billing`,
            },
            deduplicationKey: `cc-05-${invoice.id}`,
            sourceEvent: 'BACHS_INVOICE_PAID',
            organizationId: targetOrgId,
          });
        }
      } catch (emailErr) {
        console.warn('[CC-05 Dispatch Notice]', emailErr);
      }
    }

    // 3.B Fulfill Prepaid Usage Credits
    if (purchaseType === 'USAGE_CREDIT') {
      let parsedMetadata: any = {};
      try {
        parsedMetadata = typeof invoice.metadata === 'string' ? JSON.parse(invoice.metadata) : (invoice.metadata || {});
      } catch (_) {}
      const creditType = metadata.creditType || parsedMetadata.creditType || 'AI_OPS';
      const units = Number(metadata.units || parsedMetadata.units || 500);
      await db.usageCredit.create({
        data: {
          organizationId: targetOrgId,
          creditType,
          purchasedUnits: units,
          remainingUnits: units,
          amountPaid: invoice.amount,
          currency: invoice.currency || 'NGN',
          invoiceId: invoice.id,
          consentConfirmed: true,
        },
      });
    }

    // 3.C Fulfill Lead Recovery Campaign Package
    if (purchaseType === 'LEAD_RECOVERY') {
      let parsedMetadata: any = {};
      try {
        parsedMetadata = typeof invoice.metadata === 'string' ? JSON.parse(invoice.metadata) : (invoice.metadata || {});
      } catch (_) {}
      const campaignId = metadata.recoveryCampaignId || parsedMetadata.recoveryCampaignId;
      if (campaignId) {
        await db.reactivationCampaign.updateMany({
          where: { id: campaignId, organizationId: targetOrgId },
          data: {
            paymentVerified: true,
            invoiceId: invoice.id,
            status: 'PAID',
          },
        });
      }
    }

    // 4. Fulfill Managed Pilot Engagement (payment satisfies ONLY payment prerequisite)
    if (purchaseType === 'PILOT_ENGAGEMENT' && (engagementId || invoice.engagementId)) {
      const targetEngagementId = engagementId || invoice.engagementId;
      const engagement = await db.pilotEngagement.findUnique({
        where: { id: targetEngagementId },
        include: { professional: true }
      });

      if (engagement) {
        // Payment verifies payment prerequisite; does NOT bypass accepted terms or professional readiness
        const canActivate = engagement.isTermsAccepted && engagement.isProfessionalApproved && engagement.isClientReadinessApproved;
        const updatedPrereq = {
          isPaymentVerified: true,
          status: canActivate ? 'ACTIVE' : 'AWAITING_READINESS',
          activatedAt: canActivate ? now : null,
          startDate: engagement.startDate || now,
          endDate: engagement.endDate || new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
        };

        await db.pilotEngagement.update({
          where: { id: targetEngagementId },
          data: updatedPrereq
        });

        // Ensure Workspace Subscription includes pilot
        const pilotEndDate = updatedPrereq.endDate;
        await db.workspaceSubscription.upsert({
          where: { organizationId: targetOrgId },
          update: {
            status: 'PILOT_INCLUDED',
            activePilotEngagementId: targetEngagementId,
            paidThroughDate: pilotEndDate,
          },
          create: {
            organizationId: targetOrgId,
            status: 'PILOT_INCLUDED',
            trialStartedAt: now,
            trialEndsAt: now,
            activePilotEngagementId: targetEngagementId,
            paidThroughDate: pilotEndDate,
          }
        });

        await db.auditLog.create({
          data: {
            organizationId: targetOrgId,
            actorType: 'INTEGRATION',
            action: 'PILOT_ENGAGEMENT_PAYMENT_VERIFIED',
            resourceType: 'PILOT_ENGAGEMENT',
            resourceId: targetEngagementId,
            newState: JSON.stringify(updatedPrereq)
          }
        });
      }
    }

    // 4.B Fulfill Modular Service Purchase (ClientService)
    if (purchaseType === 'SERVICE_PURCHASE' || metadata.clientServiceId) {
      let parsedMetadata: any = {};
      try {
        parsedMetadata = typeof invoice.metadata === 'string' ? JSON.parse(invoice.metadata) : (invoice.metadata || {});
      } catch (_) {}

      const clientServiceId = metadata.clientServiceId || parsedMetadata.clientServiceId;
      const paidThrough = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

      let activatedServiceId: string | null = null;
      if (clientServiceId) {
        const pendingSvc = await db.clientService.findUnique({ where: { id: clientServiceId } }).catch(() => null);
        await db.clientService.update({
          where: { id: clientServiceId },
          data: {
            status: 'PENDING_SETUP',
            progressPercent: 20,
            pricePaid: pendingSvc && pendingSvc.pricePaid > 0 ? pendingSvc.pricePaid : invoice.amount,
            paidThroughDate: paidThrough,
            lastActivityAt: now,
          }
        }).catch((err) => {
          console.warn('[Bachs Webhook] Error updating clientService:', err.message);
        });
        activatedServiceId = clientServiceId;
      } else {
        const packageName = metadata.packageName || parsedMetadata.packageName || 'CloseCraft Modular Service';
        const category = metadata.category || parsedMetadata.category || 'LEAD_GENERATION';
        const createdService = await db.clientService.create({
          data: {
            organizationId: targetOrgId,
            name: packageName,
            category,
            description: `Activated via Invoice ${invoice.invoiceNumber}`,
            status: 'ACTIVE',
            pricePaid: invoice.amount,
            currency: invoice.currency,
            paidThroughDate: paidThrough,
            progressPercent: 20,
          }
        }).catch((err) => {
          console.warn('[Bachs Webhook] Error creating clientService:', err.message);
          return null;
        });
        activatedServiceId = createdService?.id ?? null;
      }

      // W-1: a paid service should arrive on the workforce board as
      // ready-to-assign tasks, not wait for an operator to create them.
      // Idempotent — webhook retries never duplicate tasks.
      if (activatedServiceId) {
        await ensureDeliveryTasksForClientService(activatedServiceId).catch((err) => {
          console.warn('[Bachs Webhook] Error creating delivery tasks:', err.message);
        });
      }

      await db.auditLog.create({
        data: {
          organizationId: targetOrgId,
          actorType: 'INTEGRATION',
          action: 'CLIENT_SERVICE_ACTIVATED',
          resourceType: 'SERVICE',
          resourceId: clientServiceId || invoice.id,
          newState: JSON.stringify({ invoiceNumber: invoice.invoiceNumber, amount: invoice.amount, paidThrough })
        }
      }).catch(() => {});
    }

    // 4.B2 Fulfill Done-For-You Bundle (Get Offer checkout, 30 Dec
    // 2026): payment creates the delivery record and activates the
    // included workspace for the bundle term. Launch/Growth paid 50%
    // to start — the balance stays recorded on the invoice for
    // ads-live. Delivery itself starts after the free teardown/fit
    // check, so the service record is PENDING_SETUP, not ACTIVE.
    if (purchaseType === 'DFY_BUNDLE') {
      let parsedMetadata: any = {};
      try {
        parsedMetadata = typeof invoice.metadata === 'string' ? JSON.parse(invoice.metadata) : (invoice.metadata || {});
      } catch (_) {}
      const bundleCode = String(metadata.bundleCode || parsedMetadata.bundleCode || 'GROWTH').toUpperCase();
      const bundleName = metadata.bundleName || parsedMetadata.bundleName || 'Growth';
      const workspacePlan = ['STARTER', 'GROWTH', 'SCALE'].includes(String(metadata.plan || parsedMetadata.plan || '').toUpperCase())
        ? String(metadata.plan || parsedMetadata.plan).toUpperCase()
        : 'GROWTH';
      const termDays = Number(metadata.termDays || parsedMetadata.termDays || 30);
      const paidThrough = new Date(now.getTime() + termDays * 24 * 60 * 60 * 1000);

      // One delivery record per paid invoice: a renewal/repurchase is
      // a new engagement, never silently merged into the old record.
      // Webhook retries dedupe on the invoice id in metadata.
      const bundleServices = await db.clientService.findMany({
        where: { organizationId: targetOrgId, category: 'DONE_FOR_YOU_BUNDLE' },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }).catch(() => []);
      const existingService =
        bundleServices.find((svc: any) => {
          try {
            return JSON.parse(svc.metadata || '{}').invoiceId === invoice.id;
          } catch {
            return false;
          }
        }) || null;
      let serviceId = existingService?.id ?? null;
      if (!existingService) {
        const created = await db.clientService.create({
          data: {
            organizationId: targetOrgId,
            name: `CloseCraft ${bundleName} bundle`,
            category: 'DONE_FOR_YOU_BUNDLE',
            description: `Paid via checkout invoice ${invoice.invoiceNumber}. Free teardown and fit check before ads-live.${Number(parsedMetadata.balanceDue || 0) > 0 ? ` Balance ${invoice.currency} ${parsedMetadata.balanceDue} due at ads-live.` : ''}`,
            status: 'PENDING_SETUP',
            pricePaid: invoice.amount,
            currency: invoice.currency,
            billingFrequency: bundleCode === 'SCALE' ? 'MONTHLY' : 'ONE_TIME',
            progressPercent: 10,
            paidThroughDate: paidThrough,
            assignedTeamMember: 'CloseCraft Service Delivery Specialist',
            accountManagerEmail: 'sales@closecrafthq.com',
            metadata: JSON.stringify({
              invoiceId: invoice.id,
              bundleCode,
              totalAmount: parsedMetadata.totalAmount || invoice.amount,
              balanceDue: Number(parsedMetadata.balanceDue || 0),
              fitAnswers: parsedMetadata.fitAnswers || undefined,
            }),
          },
        }).catch((err) => {
          console.warn('[Bachs Webhook] Error creating bundle service:', err.message);
          return null;
        });
        serviceId = created?.id ?? null;
      }
      if (serviceId) {
        await ensureDeliveryTasksForClientService(serviceId).catch((err) => {
          console.warn('[Bachs Webhook] Error creating bundle delivery tasks:', err.message);
        });
      }

      // Balance due at ads-live becomes a real payable invoice in
      // Billing (was only a metadata note nobody could collect).
      const balanceDue = Number(parsedMetadata.balanceDue || 0);
      if (balanceDue > 0) {
        const existingBalances = await db.bachsInvoice.findMany({
          where: { organizationId: targetOrgId, type: 'DFY_BUNDLE_BALANCE' },
          orderBy: { createdAt: 'desc' },
          take: 20,
        }).catch(() => []);
        const already = existingBalances.some((inv: any) => {
          try {
            return JSON.parse(inv.metadata || '{}').parentInvoiceId === invoice.id;
          } catch {
            return false;
          }
        });
        if (!already) {
          await db.bachsInvoice.create({
            data: {
              organizationId: targetOrgId,
              invoiceNumber: `CC-INV-BND-BAL-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`,
              type: 'DFY_BUNDLE_BALANCE',
              subtotalAmount: balanceDue,
              amount: balanceDue,
              currency: invoice.currency,
              status: 'APPROVED',
              billingInterval: parsedMetadata.billingInterval || 'MONTHLY',
              customerEmail: invoice.customerEmail,
              customerName: invoice.customerName,
              lineItemsJson: JSON.stringify([
                { description: `CloseCraft ${bundleName} bundle — balance due at ads-live`, quantity: 1, unitPrice: balanceDue, total: balanceDue },
              ]),
              metadata: JSON.stringify({
                type: 'DFY_BUNDLE_BALANCE',
                description: `CloseCraft ${bundleName} bundle balance due at ads-live`,
                parentInvoiceId: invoice.id,
                clientServiceId: serviceId,
                bundleCode,
                bundleName,
                plan: workspacePlan,
                marketRegion: parsedMetadata.marketRegion || 'NG',
              }),
            },
          }).catch((err) => console.warn('[Bachs Webhook] Balance invoice creation failed:', err.message));
        }
      }

      // Included workspace: activate the bundle tier for the term,
      // never shortening or downgrading an existing paid plan.
      const planRank: Record<string, number> = { STARTER: 1, GROWTH: 2, SCALE: 3, ENTERPRISE: 4 };
      const sub = await db.workspaceSubscription.findUnique({ where: { organizationId: targetOrgId } });
      // Never downgrade a higher paid plan, never shorten paid time:
      // the workspace keeps the better of (existing plan, bundle plan)
      // until the later of the two paid-through dates.
      const existingRank = planRank[String(sub?.plan || '').toUpperCase()] || 0;
      const bundleRank = planRank[workspacePlan] || 0;
      const existingPaidActive =
        sub?.status === 'ACTIVE' && sub.paidThroughDate && sub.paidThroughDate > now;
      const effectivePlan = existingPaidActive && existingRank > bundleRank ? String(sub!.plan).toUpperCase() : workspacePlan;
      const effectivePaidThrough =
        sub?.paidThroughDate && sub.paidThroughDate > paidThrough ? sub.paidThroughDate : paidThrough;
      const { DEFAULT_SUBSCRIPTION_PLANS } = await import('@/lib/billing/catalog');
      const planDef = DEFAULT_SUBSCRIPTION_PLANS.find((d) => d.code === effectivePlan);
      const regional = planDef?.regionalPrices.find(
        (r) => r.marketRegion === (parsedMetadata.marketRegion || 'NG'),
      );
      await db.workspaceSubscription.upsert({
        where: { organizationId: targetOrgId },
        update: {
          status: 'ACTIVE',
          plan: effectivePlan,
          pricePerMonth: regional?.monthlyPrice ?? sub?.pricePerMonth ?? 0,
          currency: regional?.currency || invoice.currency || 'NGN',
          billingInterval: parsedMetadata.billingInterval || sub?.billingInterval || 'MONTHLY',
          billingMode:
            (parsedMetadata.billingInterval || sub?.billingInterval) === 'ANNUAL'
              ? 'MANUAL_ANNUAL'
              : 'MANUAL_MONTHLY',
          marketRegion: parsedMetadata.marketRegion || sub?.marketRegion || 'NG',
          maxInternalSeats: planDef?.entitlements.maxTeamMembers ?? sub?.maxInternalSeats ?? 2,
          paidThroughDate: effectivePaidThrough,
          gracePeriodEndsAt: new Date(effectivePaidThrough.getTime() + (sub?.gracePeriodDays || 5) * 24 * 60 * 60 * 1000),
          pastDueSince: null,
          cancelledAt: null,
          cancelAtPeriodEnd: false,
          expiredAt: null,
          suspendedAt: null,
        },
        create: {
          organizationId: targetOrgId,
          status: 'ACTIVE',
          plan: workspacePlan,
          pricePerMonth: regional?.monthlyPrice ?? 0,
          currency: invoice.currency || 'NGN',
          billingInterval: parsedMetadata.billingInterval || 'MONTHLY',
          marketRegion: parsedMetadata.marketRegion || 'NG',
          maxInternalSeats: planDef?.entitlements.maxTeamMembers ?? 2,
          trialStartedAt: now,
          trialEndsAt: now,
          paidThroughDate: paidThrough,
        },
      }).catch((err) => console.warn('[Bachs Webhook] Bundle workspace activation failed:', err.message));

      await db.auditLog.create({
        data: {
          organizationId: targetOrgId,
          actorType: 'INTEGRATION',
          action: 'DFY_BUNDLE_PAID',
          resourceType: 'SERVICE',
          resourceId: serviceId || invoice.id,
          newState: JSON.stringify({ bundleCode, invoiceNumber: invoice.invoiceNumber, amount: invoice.amount, currency: invoice.currency, balanceDue: parsedMetadata.balanceDue || 0, paidThrough }),
        },
      }).catch(() => {});
    }

    // 4.B3 Bundle balance paid at ads-live: record against the
    // delivery record; does not re-activate workspace or re-bill.
    if (purchaseType === 'DFY_BUNDLE_BALANCE') {
      let parsedMetadata: any = {};
      try {
        parsedMetadata = typeof invoice.metadata === 'string' ? JSON.parse(invoice.metadata) : (invoice.metadata || {});
      } catch (_) {}
      const clientServiceId = metadata.clientServiceId || parsedMetadata.clientServiceId;
      if (clientServiceId) {
        const svc = await db.clientService.findUnique({ where: { id: clientServiceId } }).catch(() => null);
        if (svc && svc.organizationId === targetOrgId) {
          let svcMeta: any = {};
          try { svcMeta = JSON.parse(svc.metadata || '{}'); } catch {}
          if (!svcMeta.balancePaidInvoiceId) {
            await db.clientService.update({
              where: { id: svc.id },
              data: {
                pricePaid: (svc.pricePaid || 0) + invoice.amount,
                lastActivityAt: now,
                metadata: JSON.stringify({
                  ...svcMeta,
                  balanceDue: 0,
                  balancePaidInvoiceId: invoice.id,
                  balancePaidAt: now.toISOString(),
                }),
              },
            }).catch((err) => console.warn('[Bachs Webhook] Balance record update failed:', err.message));
          }
        }
      }
      await db.auditLog.create({
        data: {
          organizationId: targetOrgId,
          actorType: 'INTEGRATION',
          action: 'DFY_BUNDLE_BALANCE_PAID',
          resourceType: 'SERVICE',
          resourceId: clientServiceId || invoice.id,
          newState: JSON.stringify({ invoiceNumber: invoice.invoiceNumber, amount: invoice.amount, currency: invoice.currency }),
        },
      }).catch(() => {});
    }

    // 4.B4 Digital product (Kit/Toolkit, 1 Jan 2027): paid invoice is
    // the entitlement; download route checks it. Record delivery once.
    if (purchaseType === 'DIGITAL_PRODUCT' || invoice.type === 'DIGITAL_PRODUCT') {
      let parsedMetadata: any = {};
      try { parsedMetadata = typeof invoice.metadata === 'string' ? JSON.parse(invoice.metadata) : (invoice.metadata || {}); } catch (_) {}
      const productCode = String(metadata.productCode || parsedMetadata.productCode || '').toLowerCase();
      const productName = metadata.productName || parsedMetadata.productName || 'CloseCraft digital product';
      const existing = await db.clientService.findMany({
        where: { organizationId: targetOrgId, category: 'DIGITAL_PRODUCT' },
        orderBy: { createdAt: 'desc' }, take: 20,
      }).catch(() => []);
      const already = existing.some((svc: any) => {
        try { return JSON.parse(svc.metadata || '{}').invoiceId === invoice.id; } catch { return false; }
      });
      if (!already) {
        await db.clientService.create({
          data: {
            organizationId: targetOrgId,
            name: productName,
            category: 'DIGITAL_PRODUCT',
            description: `Delivered via paid invoice ${invoice.invoiceNumber}. Download from your workspace billing return page.`,
            status: 'ACTIVE',
            pricePaid: invoice.amount,
            currency: invoice.currency,
            billingFrequency: 'ONE_TIME',
            progressPercent: 100,
            metadata: JSON.stringify({ invoiceId: invoice.id, productCode }),
          },
        }).catch((err) => console.warn('[Bachs Webhook] Digital product delivery record failed:', err.message));
      }
      await db.auditLog.create({
        data: {
          organizationId: targetOrgId, actorType: 'INTEGRATION',
          action: 'DIGITAL_PRODUCT_PAID', resourceType: 'BILLING',
          resourceId: invoice.id,
          newState: JSON.stringify({ productCode, invoiceNumber: invoice.invoiceNumber, amount: invoice.amount, currency: invoice.currency }),
        },
      }).catch(() => {});
    }

    // 4.C Fulfill Concierge Growth Service Project Request & ProjectInvoice
    if (purchaseType === 'GROWTH_SERVICE' || metadata.projectRequestId || metadata.projectInvoiceId) {
      let parsedMetadata: any = {};
      try {
        parsedMetadata = typeof invoice.metadata === 'string' ? JSON.parse(invoice.metadata) : (invoice.metadata || {});
      } catch (_) {}

      const projectRequestId = metadata.projectRequestId || parsedMetadata.projectRequestId;
      const projectInvoiceId = metadata.projectInvoiceId || parsedMetadata.projectInvoiceId;

      // Find matching ProjectInvoice
      let projInvoice = null;
      if (projectInvoiceId) {
        projInvoice = await db.projectInvoice.findUnique({ where: { id: projectInvoiceId } });
      } else if (checkoutId) {
        projInvoice = await db.projectInvoice.findFirst({
          where: {
            OR: [
              { bachsCheckoutId: checkoutId },
              { id: checkoutId },
            ],
          },
        });
      }

      if (projInvoice) {
        await db.projectInvoice.update({
          where: { id: projInvoice.id },
          data: {
            status: 'PAID',
            paidAt: now,
            bachsChargeId: chargeId || invoice.bachsChargeId,
          },
        });
      }

      const targetRequestId = projectRequestId || projInvoice?.projectRequestId;
      if (targetRequestId) {
        await db.projectRequest.update({
          where: { id: targetRequestId },
          data: {
            status: 'IN_DELIVERY',
          },
        });

        // Activate first milestone if any
        const firstMilestone = await db.projectMilestone.findFirst({
          where: { projectRequestId: targetRequestId, status: 'PENDING' },
          orderBy: { sequenceOrder: 'asc' },
        });

        if (firstMilestone) {
          await db.projectMilestone.update({
            where: { id: firstMilestone.id },
            data: { status: 'IN_PROGRESS' },
          });
        }

        await db.auditLog.create({
          data: {
            organizationId: targetOrgId,
            actorType: 'INTEGRATION',
            action: 'PROJECT_REQUEST_PAID_IN_DELIVERY',
            resourceType: 'PROJECT_REQUEST',
            resourceId: targetRequestId,
            newState: JSON.stringify({
              invoiceNumber: invoice.invoiceNumber,
              projectInvoiceId: projInvoice?.id,
              amount: invoice.amount,
              paidAt: now,
            }),
          },
        }).catch(() => {});
      }
    }

    // 5. Check and award Affiliate Commission if an active referral attribution exists
    // (never for DSS tuition — learner payments, not workspace sales)
    try {
      if (invoice.type === 'DSS_TUITION') throw new Error('skip-affiliate-dss');
      const attribution = await db.referralAttribution.findUnique({
        where: {
          organizationId: targetOrgId,
        },
        include: { affiliate: true },
      });

      if (attribution && attribution.affiliate && attribution.affiliate.status !== 'SUSPENDED') {
        const ratePercent = attribution.affiliate.commissionRate || 15.0; // 15% default
        const commissionAmount = (invoice.amount * ratePercent) / 100.0;

        if (commissionAmount > 0) {
          // Idempotency: verify commission hasn't already been created for this invoiceId
          const existingCommission = await db.affiliateCommission.findUnique({
            where: { invoiceId: invoice.id },
          });

          if (!existingCommission) {
            await db.affiliateCommission.create({
              data: {
                affiliateId: attribution.affiliate.id,
                invoiceId: invoice.id,
                amount: commissionAmount,
                saleAmount: invoice.amount,
                status: 'PAYABLE',
                clearsAt: now,
              },
            });
          }
        }
      }
    } catch (affErr: any) {
      console.warn('[Bachs Webhook] Affiliate Commission Error:', affErr.message);
    }

    // 6. Record processed WebhookEvent for event-level idempotency
    if (eventId) {
      await db.webhookEvent.create({
        data: {
          eventId,
          provider: 'BACHS',
          eventType,
          status: 'PROCESSED',
          payload: JSON.stringify(event),
        }
      }).catch((e) => {
        console.warn('[Bachs Webhook] WebhookEvent record insertion notice:', e.message);
      });
    }

    return { handled: true, details: `Fulfillment completed for ${purchaseType} (Invoice ${invoice.invoiceNumber})` };
  }

  // Handle failed payment events (collection.failed, charge.failed, invoice.payment_failed)
  if (['collection.failed', 'charge.failed', 'invoice.payment_failed', 'payment.failed'].includes(eventType)) {
    const checkoutId = eventData.checkout_id || eventData.id;
    const invoiceId = metadata.invoiceId;

    let invoice = null;
    if (invoiceId) {
      invoice = await db.bachsInvoice.findUnique({ where: { id: invoiceId } });
    }
    if (!invoice && checkoutId) {
      invoice = await db.bachsInvoice.findFirst({ where: { bachsCheckoutId: checkoutId } });
    }

    if (checkoutId) {
      await db.paymentAttempt.updateMany({
        where: { checkoutId },
        data: { status: 'FAILED', rawResponse: JSON.stringify(event) },
      });
    }

    if (invoice) {
      const targetOrgId = invoice.organizationId;
      // DSS tuition failure: release scholarship/starter reservations
      // so the learner can retry (plain failure state, no enrolment).
      if (invoice.type === 'DSS_TUITION') {
        try {
          const { parseDssBachsMetadata } = await import('@/lib/dss/bachs-tuition');
          const { releaseScholarship } = await import('@/lib/dss/scholarship');
          const { releaseStarterCredit } = await import('@/lib/dss/starter-credit');
          const meta = parseDssBachsMetadata(invoice);
          if (meta) {
            await releaseScholarship(db as any, { orderReference: meta.orderReference }).catch(() => {});
            await releaseStarterCredit(db as any, { orderReference: meta.orderReference }).catch(() => {});
          }
          await db.bachsInvoice.update({ where: { id: invoice.id }, data: { status: 'CANCELLED', metadata: taggedInvoiceMetadata(invoice, metadata) } }).catch(() => {});
        } catch (relErr) {
          console.warn('[Bachs Webhook] DSS reservation release notice:', relErr);
        }
      }
      const sub = await db.workspaceSubscription.findUnique({ where: { organizationId: targetOrgId } });
      if (sub && ['ACTIVE', 'PAST_DUE'].includes(sub.status)) {
        const { transitionSubscriptionState } = await import('@/lib/billing/stateMachine');
        await transitionSubscriptionState({
          organizationId: targetOrgId,
          toStatus: 'GRACE_PERIOD',
          eventType: 'PAYMENT_FAILED',
          actorType: 'WEBHOOK',
          reason: `Bachs payment failed for ${invoice.invoiceNumber}. Entered 5-day grace period; data preserved.`,
          metadata: { invoiceId: invoice.id, eventType },
        }).catch(() => {});
      }

      if (eventId) {
        await db.webhookEvent.create({
          data: { eventId, provider: 'BACHS', eventType, status: 'PROCESSED', payload: JSON.stringify(event) },
        }).catch(() => {});
      }
      return { handled: true, details: `Payment failure recorded for Invoice ${invoice.invoiceNumber}; grace period notifications triggered` };
    }
  }

  // Handle refund events (charge.refunded, refund.succeeded, collection.refunded, invoice.refunded)
  if (['refund.succeeded', 'charge.refunded', 'collection.refunded', 'invoice.refunded'].includes(eventType)) {
    const checkoutId = eventData.checkout_id || eventData.id;
    const chargeId = eventData.charge_id || eventData.payment_id || eventData.id;
    const invoiceId = metadata.invoiceId;

    let invoice = null;
    if (invoiceId) {
      invoice = await db.bachsInvoice.findUnique({ where: { id: invoiceId } });
    }
    if (!invoice && (chargeId || checkoutId)) {
      invoice = await db.bachsInvoice.findFirst({
        where: {
          OR: [
            { bachsChargeId: chargeId },
            { bachsCheckoutId: checkoutId },
            { id: checkoutId },
          ],
        },
      });
    }

    if (invoice) {
      const now = new Date();

      // 1. Mark invoice as REFUNDED
      await db.bachsInvoice.update({
        where: { id: invoice.id },
        data: {
          status: 'REFUNDED',
          updatedAt: now,
          metadata: taggedInvoiceMetadata(invoice, metadata),
        },
      });

      // 2. Clawback or cancel any unpaid affiliate & sales commissions for this invoice
      await db.affiliateCommission.updateMany({
        where: {
          invoiceId: invoice.id,
          status: { in: ['PENDING', 'PAYABLE'] },
        },
        data: {
          status: 'CANCELLED',
        },
      });
      const { reverseCommissionsForRefundedInvoice } = await import('@/lib/sales/commissionEngine');
      await reverseCommissionsForRefundedInvoice(invoice.id).catch(() => {});

      // 3. Cancel any ClientService activated via this invoice
      const clientServices = await db.clientService.findMany({
        where: {
          organizationId: invoice.organizationId,
          description: { contains: invoice.invoiceNumber },
        },
      });
      for (const service of clientServices) {
        await db.clientService.update({
          where: { id: service.id },
          data: {
            status: 'CANCELLED',
            lastActivityAt: now,
          },
        });
      }

      // 4. Audit log the refund
      await db.auditLog.create({
        data: {
          organizationId: invoice.organizationId,
          actorType: 'INTEGRATION',
          action: 'INVOICE_REFUNDED',
          resourceType: 'BILLING',
          resourceId: invoice.id,
          newState: JSON.stringify({ invoiceNumber: invoice.invoiceNumber, amount: invoice.amount }),
        },
      }).catch(() => {});

      // 5. Record webhook event for idempotency
      if (eventId) {
        await db.webhookEvent.create({
          data: {
            eventId,
            provider: 'BACHS',
            eventType,
            status: 'PROCESSED',
            payload: JSON.stringify(event),
          },
        }).catch(() => {});
      }

      return { handled: true, details: `Refund processed for Invoice ${invoice.invoiceNumber}` };
    }

    return { handled: true, details: `Refund event recorded, no matching invoice found` };
  }

  // Record other events for audit trail
  if (eventId) {
    await db.webhookEvent.create({
      data: {
        eventId,
        provider: 'BACHS',
        eventType,
        status: 'PROCESSED',
        payload: JSON.stringify(event),
      }
    }).catch(() => {});
  }

  return { handled: true, details: `Event ${eventType} recorded without action` };
}
