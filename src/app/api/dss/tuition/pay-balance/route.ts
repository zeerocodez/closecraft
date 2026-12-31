import { NextResponse } from 'next/server';
import { safePublicError, logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { rateLimit, clientIp } from '@/lib/rateLimit';
import {
  attachBalanceReference,
  instalmentCountForPlan,
  nextInstalmentForPlan,
  normalizeLearnerEmail,
  reconcileTuitionPlan,
  verifyPaystackTransaction,
  TuitionPlanError,
} from '@/lib/dss/tuition-plan';
import { paymentTagMetadata } from '@/lib/payments/payment-tags';

/**
 * POST /api/dss/tuition/pay-balance { planId }
 *
 * Initializes a Paystack payment for the exact next unpaid instalment
 * of the signed-in learner's own tuition plan. The plan
 * is reconciled against Paystack first, so a balance already paid is
 * never charged twice from this endpoint. The new order reference is
 * recorded on the plan BEFORE payment is initialized, so the payment
 * can always be reconciled back to the plan by server-side
 * verification. Ownership is enforced from the session — a learner can
 * only ever pay a plan recorded against their own account email.
 */
export async function POST(req: Request) {
  const ip = clientIp(req);
  const limiter = await rateLimit(`dss-tuition-pay-balance:${ip}`, 15, 5 * 60 * 1000);
  if (!limiter.allowed) {
    return NextResponse.json(
      { error: 'Too many payment attempts. Please wait a few moments before trying again.' },
      { status: 429 }
    );
  }

  const session = await auth();
  const sessionEmail = normalizeLearnerEmail(session?.user?.email || '');
  if (!sessionEmail) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const planId = typeof body?.planId === 'string' ? body.planId : '';
    if (!planId) {
      return NextResponse.json({ error: 'A tuition plan reference is required.' }, { status: 400 });
    }

    let plan = await db.dssTuitionPlan.findUnique({ where: { id: planId } });
    if (!plan || plan.learnerEmail !== sessionEmail) {
      // Same response whether the plan does not exist or belongs to
      // someone else — plan existence is never leaked across accounts.
      return NextResponse.json({ error: 'That tuition plan could not be found.' }, { status: 404 });
    }

    // Settle first if the balance was already paid through an earlier
    // initialized payment (e.g. the learner paid but closed the tab
    // before returning).
    plan = await reconcileTuitionPlan(db as any, plan, verifyPaystackTransaction);
    if (!plan) {
      return NextResponse.json({ error: 'That tuition plan could not be found.' }, { status: 404 });
    }
    if (plan.status === 'SETTLED') {
      return NextResponse.json({
        success: true,
        alreadySettled: true,
        message: 'Your tuition is already paid in full.',
      });
    }
    if (plan.status !== 'ACTIVE_BALANCE_OUTSTANDING') {
      return NextResponse.json(
        { error: 'This plan has no outstanding balance ready to pay.' },
        { status: 409 }
      );
    }

    const next = nextInstalmentForPlan(plan);
    if (!next || next.number < 2) {
      return NextResponse.json(
        { error: 'This plan has no outstanding balance ready to pay.' },
        { status: 409 }
      );
    }
    const balanceReference = `DSS-ORD-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
    await attachBalanceReference(db as any, plan.id, balanceReference);

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://www.closecrafthq.com';
    const callbackUrl = `${baseUrl}/dss/dashboard?order=${balanceReference}`;
    let checkoutUrl = `${baseUrl}/dss/dashboard?order=${balanceReference}&status=success`;
    let paymentReference = `PAY-${balanceReference}`;

    if (process.env.PAYSTACK_SECRET_KEY) {
      try {
        const paystackRes = await fetch('https://api.paystack.co/transaction/initialize', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: plan.learnerEmail,
            amount: next.amountKobo, // Paystack requires integer kobo
            currency: 'NGN',
            reference: balanceReference,
            callback_url: callbackUrl,
            metadata: {
              ...paymentTagMetadata('DSS', 'DSS tuition instalment balance'),
              reference: balanceReference,
              currency: 'NGN',
              orderReference: balanceReference,
              productSlug: plan.productSlug,
              programmeName: plan.programmeTitle,
              learnerName: plan.learnerName || '',
              learnerEmail: plan.learnerEmail,
              paymentPlan: `INSTALMENTS_${instalmentCountForPlan(plan)}`,
              instalmentNumber: next.number,
              instalmentCount: instalmentCountForPlan(plan),
              instalmentAmountKobo: next.amountKobo,
              totalPayableKobo: plan.totalPayableKobo,
              tuitionPlanId: plan.id,
              firstOrderReference: plan.orderReference,
            },
          }),
        });

        const paystackData = await paystackRes.json();
        if (paystackData.status && paystackData.data?.authorization_url) {
          checkoutUrl = paystackData.data.authorization_url;
          paymentReference = paystackData.data.reference || balanceReference;
        } else {
          console.warn('[Paystack Balance Initialize Warning]', paystackData.message);
        }
      } catch (paystackErr) {
        console.error('[Paystack Balance Initialization Failed]', paystackErr);
      }
    }

    return NextResponse.json({
      success: true,
      paymentReference,
      checkoutUrl,
      balanceSummary: {
        programmeTitle: plan.programmeTitle,
        balanceNGN: plan.instalment2Kobo / 100,
        balanceKobo: plan.instalment2Kobo,
        balance: `₦${(plan.instalment2Kobo / 100).toLocaleString()}`,
        totalPayableNGN: plan.totalPayableKobo / 100,
      },
    });
  } catch (err: any) {
    if (err instanceof TuitionPlanError) {
      return NextResponse.json({ error: safePublicError(err, 'Something went wrong. Please try again.', 409) }, { status: 409 });
    }
    logApiError('[DSS Tuition Pay Balance API Error]', err);
    return NextResponse.json({ error: 'Failed to initialize balance payment' }, { status: 500 });
  }
}
