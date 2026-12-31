import { NextResponse } from 'next/server';
import { inngest } from '@/lib/inngest/client';
import { verifyTimestampedHmac, moneyAmount, enumValue, logApiError } from '@/lib/apiGuard';
import { rateLimit, clientIp } from '@/lib/rateLimit';
import crypto from 'crypto';

/**
 * Legacy Stripe-style billing webhook (security review, 31 Dec 2026).
 * Hardened: signature verification goes through the shared guard
 * (Stripe t=/v1= with 5-minute replay tolerance, or plain HMAC) with
 * NO "secret sent as the signature" fallback; the plan must be a
 * known catalogue code and the amount a positive finite number
 * before anything is queued; the Inngest event carries a stable
 * idempotency id derived from the provider event so a redelivery
 * cannot apply the entitlement twice. Fails closed (500) in
 * production when no webhook secret is configured. Primary payment
 * rails remain Bachs/Paystack — this endpoint must never become a
 * softer side door around them.
 */
const BILLING_WEBHOOK_PLANS = ['STARTER', 'GROWTH', 'SCALE', 'ENTERPRISE'] as const;

export async function POST(req: Request) {
  try {
    const ip = clientIp(req);
    const limiter = await rateLimit(`billing-webhook:${ip}`, 120, 60 * 1000);
    if (!limiter.allowed) {
      return new NextResponse('Too Many Requests', { status: 429 });
    }

    const rawBody = await req.text();
    if (rawBody.length > 256 * 1024) {
      return new NextResponse('Payload too large', { status: 413 });
    }
    const signature =
      req.headers.get('stripe-signature') ||
      req.headers.get('x-webhook-signature') ||
      req.headers.get('x-signature');
    const secret = process.env.STRIPE_WEBHOOK_SECRET || process.env.BILLING_WEBHOOK_SECRET;

    if (secret) {
      if (!verifyTimestampedHmac({ rawBody, signatureHeader: signature, secret })) {
        console.warn('[Billing Webhook] Rejected: Invalid signature');
        return new NextResponse('Unauthorized: Invalid webhook signature', { status: 401 });
      }
    } else if (process.env.NODE_ENV === 'production') {
      console.error('[Billing Webhook] STRIPE_WEBHOOK_SECRET / BILLING_WEBHOOK_SECRET is unconfigured in production');
      return new NextResponse('Configuration error', { status: 500 });
    }

    let body: any;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return new NextResponse('Invalid JSON payload', { status: 400 });
    }

    if (body.type === 'checkout.session.completed' || body.event === 'charge.success') {
      const session = body.data?.object || body.data;
      const type = session?.metadata?.purchaseType || 'SAAS_SUBSCRIPTION';
      const amount = moneyAmount(session?.amount_total ?? session?.amount, 'amount', { min: 0.01 });
      if (!amount.ok) {
        return NextResponse.json({ error: 'Invalid payment amount' }, { status: 400 });
      }
      if (type === 'SAAS_SUBSCRIPTION') {
        const plan = enumValue(session?.metadata?.plan, 'plan', BILLING_WEBHOOK_PLANS);
        if (!plan.ok || !session?.metadata?.organizationId) {
          return NextResponse.json({ error: 'Invalid subscription metadata' }, { status: 400 });
        }
      }
      if (type === 'DSS_COURSE' && (!session?.metadata?.courseId || !session?.metadata?.studentId)) {
        return NextResponse.json({ error: 'Invalid course metadata' }, { status: 400 });
      }

      // Stable idempotency id: provider event id when present, else a
      // hash of the signed body — a redelivered webhook is one event.
      const eventId =
        typeof body.id === 'string' && body.id
          ? `billing-webhook:${body.id}`
          : `billing-webhook:${crypto.createHash('sha256').update(rawBody).digest('hex')}`;

      await inngest.send({
        id: eventId,
        name: 'billing/payment.success',
        data: {
          organizationId: session?.metadata?.organizationId,
          type,
          plan: session?.metadata?.plan,
          courseId: session?.metadata?.courseId,
          studentId: session?.metadata?.studentId,
          amount: amount.value,
        },
      });
    }

    return new NextResponse('Webhook Received', { status: 200 });
  } catch (error) {
    logApiError('Billing webhook error:', error);
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}
