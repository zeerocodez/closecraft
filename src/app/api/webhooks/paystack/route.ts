import { NextResponse } from 'next/server';
import { logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import crypto from 'crypto';
import { timingSafeEqualString } from '@/lib/apiSecurity';
import {
  confirmStarterCredit,
  grantStarterCredit,
  releaseStarterCredit,
  starterCreditDueForPayment,
} from '@/lib/dss/starter-credit';
import { DSS_STARTER_SLUG } from '@/lib/dss/products';
import { confirmScholarship, releaseScholarship } from '@/lib/dss/scholarship';
import { activatePaidEnrolment } from '@/lib/dss/paid-enrolment';
import { sendTransactionalEmailEvent } from '@/lib/email/service';
import { sendClaimWelcomeEmail, sendPlacementEmail } from '@/lib/dss/emails';
import { classifyPaystackRecord } from '@/lib/payments/payment-tags';


/**
 * Persist every Paystack charge/refund with its payment tag
 * (product/entity/purpose) so admin Money can split DSS vs
 * CloseCraft SaaS. Idempotent by reference+event; best-effort so a
 * recording failure never blocks enrolment — it is logged loudly.
 */
async function recordTaggedPaystackEvent(event: any): Promise<void> {
  const reference = event?.data?.reference;
  if (!reference || !event?.event) return;
  const paymentTag = classifyPaystackRecord({ reference, metadata: event.data?.metadata });
  try {
    await (db as any).webhookEvent.create({
      data: {
        eventId: `paystack:${reference}:${event.event}`,
        provider: 'PAYSTACK',
        eventType: event.event,
        status: 'PROCESSED',
        payload: JSON.stringify({ ...event, paymentTag }),
      },
    });
  } catch (err: any) {
    // Unique eventId = webhook retry already recorded; anything else is logged.
    if (!String(err?.message || '').toLowerCase().includes('unique')) {
      logApiError('[Paystack Webhook] Tagged payment record failed:', err);
    }
  }
}

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get('x-paystack-signature');
    const secret = process.env.PAYSTACK_SECRET_KEY;

    if (!secret) {
      if (process.env.NODE_ENV === 'production') {
        console.error('[Paystack Webhook] PAYSTACK_SECRET_KEY is unconfigured in production.');
        return NextResponse.json({ error: 'Webhook secret unconfigured' }, { status: 500 });
      }
    }

    if (secret) {
      const expectedSignature = crypto
        .createHmac('sha512', secret)
        .update(rawBody)
        .digest('hex');

      if (!signature || !timingSafeEqualString(signature, expectedSignature)) {
        console.warn('[Paystack Webhook] Invalid Paystack signature rejected.');
        return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 401 });
      }
    } else if (process.env.NODE_ENV === 'production') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const event = JSON.parse(rawBody);
    if (['charge.success', 'charge.failed', 'refund.processed'].includes(event.event)) {
      await recordTaggedPaystackEvent(event);
    }
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://www.closecrafthq.com';

    // 1. Handle Successful Charges
    if (event.event === 'charge.success') {
      const email = event.data.customer?.email?.toLowerCase()?.trim();
      const amount = (event.data.amount || 0) / 100; // Paystack minor units to Naira
      const reference = event.data.reference;
      const metadata = event.data.metadata || {};

      console.log(`[Paystack Webhook] Successful charge of ₦${amount} (${reference})`);

      // A: DSS Programme Payment
      if (metadata.orderReference || metadata.productSlug) {
        // Starter credit (pricing ladder): a verified upgrade payment
        // applies any credit reserved against that order. The Starter
        // grant itself happens after enrolment activation below, and
        // only when the Starter fee is fully paid — instalment 1
        // enrols the student but earns no credit until the balance
        // completes (pay-balance final instalment grants it, keyed on
        // the original order reference, exactly once).
        try {
          if (metadata.productSlug !== DSS_STARTER_SLUG && metadata.orderReference) {
            await confirmStarterCredit(db as any, {
              orderReference: metadata.orderReference,
            });
          }
        } catch (creditErr) {
          console.error('[Starter Credit Error]', creditErr);
        }
        // 50% scholarship: verified payment redeems the reserved
        // award and records funding on the enrolment (best-effort;
        // the redeemed award row is itself the funding record).
        if (metadata.scholarshipAwardId && metadata.orderReference) {
          try {
            await confirmScholarship(db as any, { orderReference: metadata.orderReference });
            const payer = email ? await (db as any).user.findUnique({ where: { email } }) : null;
            const profile = payer ? await (db as any).studentProfile.findFirst({ where: { userId: payer.id } }) : null;
            if (profile) {
              await (db as any).enrollment.updateMany({
                where: { studentId: profile.id, status: 'ACTIVE' },
                data: { funding: 'SCHOLARSHIP_50' },
              });
            }
          } catch (awardErr) {
            console.error('[Scholarship Confirm Error]', awardErr);
          }
        }

        // Activate the paid enrolment (DSS LMS readiness build): a
        // verified DSS charge must create the student's course access,
        // not just emails. Idempotent, so webhook retries and
        // instalment 2 are safe. A refusal that retrying cannot fix
        // (unknown product, amount mismatch, no account for the paying
        // email) is logged for admissions and still acknowledged; an
        // unexpected failure returns 500 so Paystack retries.
        try {
          const activation = await activatePaidEnrolment(db as any, {
            email: email || '',
            productSlug: metadata.productSlug,
            reference,
            amountKobo: event.data.amount || 0,
            metadata,
          });
          if (!activation.activated) {
            console.warn(
              `[Paystack Webhook] DSS enrolment not activated for ${email} (${reference}): ${activation.reason}`,
            );
          } else {
            if (metadata.productSlug === DSS_STARTER_SLUG && email) {
              const due = starterCreditDueForPayment(metadata, reference);
              if (due.due && due.sourceOrderReference) {
                try {
                  await grantStarterCredit(db as any, {
                    learnerEmail: email,
                    sourceOrderReference: due.sourceOrderReference,
                  });
                } catch (creditErr) {
                  console.error('[Starter Credit Grant Error]', creditErr);
                }
              }
            }
            // Self-serve checkout: account created for the paying
            // email → claim link email; cohort/pod placement → intro
            // email. Both best-effort, deduplicated by reference.
            if (activation.accountCreated && activation.claimToken && email) {
              await sendClaimWelcomeEmail({
                email, name: metadata.learnerName || '',
                programmeName: metadata.programmeName || 'Digital Sales School',
                claimToken: activation.claimToken, reference,
              });
            }
            if (email) {
              await sendPlacementEmail(db as any, {
                email, name: metadata.learnerName || '',
                programmeName: metadata.programmeName || 'Digital Sales School',
                placement: activation.placement, reference,
              });
            }
          }
        } catch (activationErr) {
          console.error('[DSS Paid Enrolment Activation Failed]', activationErr);
          return NextResponse.json(
            { error: 'Enrolment activation failed; retry requested' },
            { status: 500 },
          );
        }

        // Send DSS-03: Payment Received Receipt
        try {
          await sendTransactionalEmailEvent({
            templateId: 'DSS-03',
            recipientEmail: email,
            recipientName: metadata.learnerName || '',
            data: {
              first_name: (metadata.learnerName || '').split(' ')[0] || 'there',
              programme_name: metadata.programmeName || 'DSS Programme',
              cohort_name: 'January 2027 cohort',
              original_fee: `₦${(metadata.originalFeeNGN || amount).toLocaleString()}`,
              discount_amount: metadata.discountNGN ? `₦${metadata.discountNGN.toLocaleString()}` : undefined,
              amount_paid: `₦${amount.toLocaleString()}`,
              payment_reference: reference,
              order_reference: metadata.orderReference || reference,
              access_status: 'ACTIVE',
              receipt_url: `${baseUrl}/dss/dashboard?order=${metadata.orderReference || reference}`,
            },
            deduplicationKey: `dss-receipt-${reference}`,
            sourceEvent: 'PAYSTACK_CHARGE_SUCCESS',
          });
        } catch (emailErr) {
          logApiError('[DSS-03 Send Failed]', emailErr);
        }

        // Send DSS-04: Enrolment Confirmed and Dashboard Ready
        try {
          await sendTransactionalEmailEvent({
            templateId: 'DSS-04',
            recipientEmail: email,
            recipientName: metadata.learnerName || '',
            data: {
              first_name: (metadata.learnerName || '').split(' ')[0] || 'there',
              programme_name: metadata.programmeName || 'DSS Programme',
              cohort_name: 'January 2027 cohort',
              dashboard_url: `${baseUrl}/dss/dashboard`,
            },
            deduplicationKey: `dss-enrolment-${reference}`,
            sourceEvent: 'PAYSTACK_ENROLMENT_READY',
          });
        } catch (emailErr) {
          logApiError('[DSS-04 Send Failed]', emailErr);
        }

        return NextResponse.json({ received: true, dss: true });
      }

      // B: Closecraft Workspace Subscription Payment
      const org = await db.organization.findFirst({
        where: {
          members: {
            some: {
              user: { email }
            }
          }
        }
      });

      if (org) {
        await db.organization.update({
          where: { id: org.id },
          data: { plan: 'PRO' }
        });

        await db.auditLog.create({
          data: {
            organizationId: org.id,
            actorType: 'SYSTEM',
            action: 'SUBSCRIPTION_UPGRADED',
            resourceType: 'BILLING',
            resourceId: reference,
            newState: 'PRO',
            metadata: JSON.stringify(classifyPaystackRecord({ reference, metadata })),
          }
        });

        // Send CC-05: Payment Received and Subscription Active
        try {
          await sendTransactionalEmailEvent({
            templateId: 'CC-05',
            recipientEmail: email,
            recipientName: org.name,
            data: {
              first_name: 'there',
              workspace_name: org.name,
              plan_name: 'Pro',
              billing_period: 'Monthly',
              amount_paid: `₦${amount.toLocaleString()}`,
              payment_reference: reference,
              dashboard_url: `${baseUrl}/dashboard`,
              billing_url: `${baseUrl}/billing`,
            },
            deduplicationKey: `cc-payment-${reference}`,
            sourceEvent: 'PAYSTACK_SUBSCRIPTION_ACTIVE',
            organizationId: org.id,
          });
        } catch (emailErr) {
          logApiError('[CC-05 Send Failed]', emailErr);
        }
      }
    }

    // 2. Handle Failed Charges
    if (event.event === 'charge.failed') {
      const email = event.data.customer?.email?.toLowerCase()?.trim();
      const amount = (event.data.amount || 0) / 100;
      const reference = event.data.reference;
      const metadata = event.data.metadata || {};

      console.warn(`[Paystack Webhook] Charge failed of ₦${amount} (${reference})`);

      // Release any starter credit reserved against the failed order.
      if (metadata.orderReference) {
        try {
          await releaseStarterCredit(db as any, {
            orderReference: metadata.orderReference,
          });
        } catch (creditErr) {
          console.error('[Starter Credit Release Error]', creditErr);
        }
        try {
          await releaseScholarship(db as any, { orderReference: metadata.orderReference });
        } catch (awardErr) {
          console.error('[Scholarship Release Error]', awardErr);
        }
      }

      if (metadata.orderReference || metadata.productSlug) {
        // Send DSS-10: Tuition Payment Not Completed
        try {
          await sendTransactionalEmailEvent({
            templateId: 'DSS-10',
            recipientEmail: email,
            recipientName: metadata.learnerName || '',
            data: {
              first_name: (metadata.learnerName || '').split(' ')[0] || 'there',
              programme_name: metadata.programmeName || 'DSS Programme',
              order_url: `${baseUrl}/dss/dashboard?order=${metadata.orderReference || reference}`,
              order_reference: metadata.orderReference || reference,
            },
            deduplicationKey: `dss-failed-${reference}`,
            sourceEvent: 'PAYSTACK_CHARGE_FAILED',
          });
        } catch (emailErr) {
          logApiError('[DSS-10 Send Failed]', emailErr);
        }
      } else {
        // Send CC-06: Closecraft Payment Not Completed
        const org = await db.organization.findFirst({
          where: {
            members: {
              some: {
                user: { email }
              }
            }
          }
        });

        try {
          await sendTransactionalEmailEvent({
            templateId: 'CC-06',
            recipientEmail: email,
            recipientName: org?.name || 'there',
            data: {
              first_name: 'there',
              workspace_name: org?.name || 'Your Workspace',
              amount_due: `₦${amount.toLocaleString()}`,
              billing_url: `${baseUrl}/billing`,
              order_reference: reference,
            },
            deduplicationKey: `cc-failed-${reference}`,
            sourceEvent: 'PAYSTACK_CHARGE_FAILED',
            organizationId: org?.id,
          });
        } catch (emailErr) {
          logApiError('[CC-06 Send Failed]', emailErr);
        }
      }
    }

    // 3. Handle Refunds
    if (event.event === 'refund.processed') {
      const email = event.data.customer?.email?.toLowerCase()?.trim();
      const amount = (event.data.amount || 0) / 100;
      const reference = event.data.reference;
      const refundReference = event.data.refund_reference || `REF-${reference}`;
      const metadata = event.data.metadata || {};

      if (metadata.orderReference || metadata.productSlug) {
        try {
          await sendTransactionalEmailEvent({
            templateId: 'DSS-11',
            recipientEmail: email,
            recipientName: metadata.learnerName || '',
            data: {
              first_name: (metadata.learnerName || '').split(' ')[0] || 'there',
              programme_name: metadata.programmeName || 'DSS Programme',
              order_reference: metadata.orderReference || reference,
              refund_reference: refundReference,
              refund_amount: `₦${amount.toLocaleString()}`,
              refund_processed_datetime: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
              refund_details_url: `${baseUrl}/dss/dashboard`,
            },
            deduplicationKey: `dss-refund-${refundReference}`,
            sourceEvent: 'PAYSTACK_REFUND_PROCESSED',
          });
        } catch (emailErr) {
          logApiError('[DSS-11 Send Failed]', emailErr);
        }
      }
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    logApiError('Paystack webhook error:', error);
    return NextResponse.json({ error: 'Webhook handler failed' }, { status: 500 });
  }
}
