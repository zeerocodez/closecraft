import { NextResponse } from 'next/server';
import { logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import { rateLimit, clientIp } from '@/lib/rateLimit';
import {
  payableNGNForProduct,
  splitIntoInstalments,
  DSS_STARTER_SLUG,
} from '@/lib/dss/products';
import { resolveDssProduct } from '@/lib/dss/course-builder';
import { activatePaidEnrolment } from '@/lib/dss/paid-enrolment';
import { reserveStarterCredit } from '@/lib/dss/starter-credit';
import { reserveScholarship, scholarshipPriceFor } from '@/lib/dss/scholarship';
import { createTuitionPlan } from '@/lib/dss/tuition-plan';
import { sendClaimWelcomeEmail } from '@/lib/dss/emails';
import { createBachsCheckoutSession } from '@/lib/payments/bachs';
import { resolveDssOrganizationId } from '@/lib/dss/home-org';
import {
  DSS_BACHS_INVOICE_TYPE, DSS_ENTITY, dssBachsReference,
  formatUSD, scholarshipPriceUSDFor, type DssBachsMetadata,
} from '@/lib/dss/bachs-tuition';
import { releaseScholarship } from '@/lib/dss/scholarship';
import { releaseStarterCredit } from '@/lib/dss/starter-credit';
import { paymentTagMetadata } from '@/lib/payments/payment-tags';

/**
 * DSS tuition on Bachs (11 Dec 2026): diaspora USD + naira, so DSS
 * money separates from EduVistar's Paystack rail. Creates the tagged
 * learner-scoped invoice, then the hosted checkout session.
 * Enrolment happens only on the verified webhook.
 */
async function startBachsTuitionCheckout(input: {
  currency: 'USD' | 'NGN';
  amount: number;
  reference: string;
  cleanEmail: string;
  learnerName?: string;
  metadata: DssBachsMetadata;
}): Promise<{ checkoutUrl: string; invoiceId: string }> {
  const organizationId = await resolveDssOrganizationId(db as any, null);
  if (!organizationId) throw new Error('DSS organisation not configured');
  const invoice = await (db as any).bachsInvoice.create({
    data: {
      organizationId,
      invoiceNumber: input.reference,
      type: DSS_BACHS_INVOICE_TYPE,
      amount: input.amount,
      currency: input.currency,
      status: 'APPROVED',
      customerEmail: input.cleanEmail,
      customerName: input.learnerName || null,
      metadata: JSON.stringify(input.metadata),
    },
  });
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://www.closecrafthq.com';
  try {
    const session = await createBachsCheckoutSession({
      organizationId,
      invoiceId: invoice.id,
      type: DSS_BACHS_INVOICE_TYPE as any,
      customerEmail: input.cleanEmail,
      customerName: input.learnerName || undefined,
      successUrl: `${baseUrl}/dss/dashboard?order=${input.reference}&status=processing`,
      cancelUrl: `${baseUrl}/dss?checkout=cancelled`,
      metadata: input.metadata as unknown as Record<string, any>,
    });
    return { checkoutUrl: session.checkoutUrl, invoiceId: invoice.id };
  } catch (err) {
    await (db as any).bachsInvoice.update({
      where: { id: invoice.id }, data: { status: 'CANCELLED' },
    }).catch(() => {});
    throw err;
  }
}

export async function POST(req: Request) {
  const ip = clientIp(req);
  const limiter = await rateLimit(`dss-checkout:${ip}`, 15, 5 * 60 * 1000);
  if (!limiter.allowed) {
    return NextResponse.json(
      { error: 'Too many checkout attempts. Please wait a few moments before trying again.' },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const {
      productSlug,
      learnerEmail,
      learnerName,
      currency = 'NGN',
      paymentPlan,
      instalmentCount,
      provider,
    } = body;

    // Validate email
    const cleanEmail = typeof learnerEmail === 'string' ? learnerEmail.trim().toLowerCase() : '';
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json({ error: 'Please provide a valid learner email address.' }, { status: 400 });
    }

    // Validate product — hardcoded programmes first, then any
    // published course created in the admin course builder.
    const product = await resolveDssProduct(db as any, productSlug);
    if (!product) {
      return NextResponse.json({ error: 'Selected programme not found in catalogue.' }, { status: 404 });
    }

    if (currency === 'USD') {
      // Diaspora USD on Bachs (11 Dec 2026). Full payment only for
      // now; scholarship award halves the USD list price.
      if (!(product.priceUSD > 0)) {
        return NextResponse.json(
          { error: 'This programme has no US dollar price yet. Please pay in naira, or contact admissions.' },
          { status: 400 },
        );
      }
      const reference = dssBachsReference('USD');
      const usdPrice = scholarshipPriceUSDFor(productSlug);
      let scholarshipAwardId: string | null = null;
      let payableUSD = product.priceUSD;
      try {
        const award = await reserveScholarship(db as any, {
          learnerEmail: cleanEmail, productSlug, orderReference: reference,
        });
        if (award && usdPrice) {
          scholarshipAwardId = award.id;
          payableUSD = usdPrice.scholarshipPayableUSD;
        }
      } catch (awardErr) {
        console.error('[DSS USD Scholarship Reserve Failed]', awardErr);
      }
      const savedUSD = Math.round((product.priceUSD - payableUSD) * 100) / 100;
      const metadata: DssBachsMetadata = {
        product: 'DSS', entity: DSS_ENTITY,
        purpose: 'DSS tuition (diaspora USD)', currency: 'USD',
        reference, orderReference: reference, productSlug,
        programmeName: product.title, learnerEmail: cleanEmail,
        learnerName: learnerName || '', scholarshipAwardId,
        paymentPlan: 'FULL',
        fullTuitionUSD: product.priceUSD, payableUSD, savedUSD,
      };
      try {
        const { checkoutUrl } = await startBachsTuitionCheckout({
          currency: 'USD', amount: payableUSD, reference,
          cleanEmail, learnerName, metadata,
        });
        return NextResponse.json({
          success: true, provider: 'bachs', currency: 'USD',
          orderReference: reference, paymentReference: reference, checkoutUrl,
          orderSummary: {
            programmeTitle: product.title, currency: 'USD',
            fullTuitionUSD: product.priceUSD, payableUSD, savedUSD,
            scholarshipApplied: Boolean(scholarshipAwardId),
            scholarshipLine: scholarshipAwardId ? usdPrice?.line ?? null : null,
            totalPayable: formatUSD(payableUSD),
            feesNote: 'Card/payment fees, if any, are shown by the payment provider before you confirm.',
          },
        });
      } catch (bachsErr) {
        console.error('[DSS USD Bachs Checkout Failed]', bachsErr);
        if (scholarshipAwardId) {
          await releaseScholarship(db as any, { orderReference: reference }).catch(() => {});
        }
        return NextResponse.json(
          { error: 'US dollar checkout could not start just now. Please try again in a few minutes, or contact admissions.' },
          { status: 502 },
        );
      }
    }
    if (currency !== 'NGN') {
      return NextResponse.json({ error: 'Please choose naira or US dollars.' }, { status: 400 });
    }

    const originalFeeNGN = product.priceNGN;
    // DSS naira on Bachs by default (11 Dec 2026) so DSS money
    // separates from EduVistar's Paystack rail; Paystack stays a
    // plain fallback choice.
    const useBachs = provider !== 'paystack';
    const orderReference = useBachs
      ? dssBachsReference('NGN')
      : `DSS-ORD-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;

    // Published pricing (11 Dec 2026): founding-cohort price where it
    // applies, no discount codes. A paid Starter fee is credited in
    // full toward Sprint/Flagship — reserved against this order so it
    // cannot be spent twice, applied when payment verifies (webhook).
    const foundingApplied = payableNGNForProduct(product) < originalFeeNGN;
    let payableNGN = payableNGNForProduct(product);
    let starterCreditNGN = 0;
    let starterCreditId: string | null = null;
    // First-cohort 50% scholarship (11 Dec 2026): an ACCEPTED award
    // for this learner+programme halves LIST tuition (bundle
    // ₦150,000 → ₦75,000, superseding founding ₦130,000). Reserved
    // against this order; redeemed on verified payment. Starter
    // credit does NOT stack — it stays available for a later
    // non-scholarship upgrade.
    let scholarshipAwardId: string | null = null;
    let scholarshipSavedNGN = 0;
    try {
      const award = await reserveScholarship(db as any, {
        learnerEmail: cleanEmail, productSlug, orderReference,
      });
      if (award) {
        const price = scholarshipPriceFor(productSlug);
        scholarshipAwardId = award.id;
        payableNGN = award.payableNGN;
        scholarshipSavedNGN = (price?.fullTuitionNGN ?? originalFeeNGN) - payableNGN;
      }
    } catch (awardErr) {
      console.error('[DSS Scholarship Reserve Failed]', awardErr);
    }
    if (!scholarshipAwardId && productSlug !== DSS_STARTER_SLUG) {
      try {
        const credit = await reserveStarterCredit(db as any, {
          learnerEmail: cleanEmail,
          productSlug,
          orderReference,
        });
        if (credit) {
          starterCreditNGN = Math.min(credit.amountKobo / 100, payableNGN);
          starterCreditId = credit.id;
          payableNGN -= starterCreditNGN;
        }
      } catch (creditErr) {
        // Credit lookup must never block a purchase at full price.
        console.error('[DSS Starter Credit Reserve Failed]', creditErr);
      }
    }
    const discountNGN = originalFeeNGN - payableNGN;
    const payableKobo = payableNGN * 100;

    // Instalments: 2 for every programme; the bundle may also split
    // into 3, computed from the actual payable (founding ₦130,000 →
    // ₦43,334/₦43,333/₦43,333). Instalment 1 is charged now; the rest
    // is the recorded balance on the learner's tuition plan.
    const wantsInstalments =
      typeof paymentPlan === 'string' && paymentPlan.trim().toLowerCase() === 'instalments';
    const requestedCount = instalmentCount === 3 ? 3 : 2;
    const splitCount: 2 | 3 =
      requestedCount === 3 && product.instalmentOptions.includes(3) ? 3 : 2;
    const instalmentsKobo = wantsInstalments
      ? splitIntoInstalments(payableKobo, splitCount)
      : null;
    const chargeKobo = instalmentsKobo ? instalmentsKobo[0] : payableKobo;

    if (instalmentsKobo) {
      // The plan record is created BEFORE payment is initialized: a
      // learner must never be charged a first instalment the platform
      // cannot account for.
      try {
        await createTuitionPlan(db as any, {
          learnerEmail: cleanEmail,
          learnerName: learnerName || null,
          productSlug,
          programmeTitle: product.title,
          orderReference,
          totalPayableKobo: payableKobo,
          instalment1Kobo: instalmentsKobo[0],
          instalment2Kobo: instalmentsKobo[1],
          instalment3Kobo: instalmentsKobo[2] ?? null,
        });
      } catch (planErr) {
        console.error('[DSS Tuition Plan Creation Failed]', planErr);
        return NextResponse.json(
          { error: 'We couldn’t set up the instalment plan just now. Please try again, or choose Pay in full.' },
          { status: 500 }
        );
      }
    }

    // Free builder course: no payment to take — activate enrolment
    // directly (account must exist; otherwise plain next step).
    if (payableNGN === 0) {
      const activation = await activatePaidEnrolment(db as any, {
        email: cleanEmail,
        productSlug,
        reference: orderReference,
        amountKobo: 0,
        metadata: { productSlug, payableNGN: 0 },
      });
      if (!activation.activated) {
        return NextResponse.json(
          { error: 'We could not open your place just now. Please try again in a few minutes.' },
          { status: 400 },
        );
      }
      if (activation.accountCreated && activation.claimToken) {
        await sendClaimWelcomeEmail({
          email: cleanEmail, name: learnerName || '',
          programmeName: product.title,
          claimToken: activation.claimToken, reference: orderReference,
        });
      }
      return NextResponse.json({
        success: true,
        orderReference,
        checkoutUrl: `${process.env.NEXT_PUBLIC_APP_URL || 'https://www.closecrafthq.com'}/dss/dashboard?order=${orderReference}&status=success`,
        orderSummary: { programmeTitle: product.title, programmeFee: 'Free', originalFeeNGN: 0, discountApplied: false, foundingApplied: false, starterCreditNGN: 0 },
      });
    }

    if (useBachs) {
      const metadata: DssBachsMetadata = {
        product: 'DSS', entity: DSS_ENTITY,
        purpose: 'DSS tuition (naira)', currency: 'NGN',
        reference: orderReference, orderReference, productSlug,
        programmeName: product.title, learnerEmail: cleanEmail,
        learnerName: learnerName || '', scholarshipAwardId, starterCreditId,
        paymentPlan: instalmentsKobo ? `INSTALMENTS_${splitCount}` : 'FULL',
        originalFeeNGN, payableNGN, discountNGN,
        ...(instalmentsKobo
          ? {
              instalmentNumber: 1, instalmentCount: splitCount,
              instalmentAmountKobo: instalmentsKobo[0],
              balanceAmountKobo: payableKobo - instalmentsKobo[0],
              totalPayableKobo: payableKobo,
            }
          : {}),
      };
      try {
        const { checkoutUrl } = await startBachsTuitionCheckout({
          currency: 'NGN', amount: chargeKobo / 100, reference: orderReference,
          cleanEmail, learnerName, metadata,
        });
        return NextResponse.json({
          success: true, provider: 'bachs', currency: 'NGN',
          orderReference, paymentReference: orderReference, checkoutUrl,
          orderSummary: {
            programmeTitle: product.title, currency: 'NGN',
            originalFeeNGN, payableNGN, discountNGN,
            scholarshipApplied: Boolean(scholarshipAwardId),
            scholarshipSavedNGN,
            scholarshipLine: scholarshipAwardId ? scholarshipPriceFor(productSlug)?.line ?? null : null,
            starterCreditNGN,
            totalPayable: `₦${payableNGN.toLocaleString()}`,
            dueTodayNGN: chargeKobo / 100,
            paymentPlan: metadata.paymentPlan,
            feesNote: 'Card/payment fees, if any, are shown by the payment provider before you confirm.',
          },
        });
      } catch (bachsErr) {
        console.error('[DSS NGN Bachs Checkout Failed]', bachsErr);
        if (scholarshipAwardId) {
          await releaseScholarship(db as any, { orderReference }).catch(() => {});
        }
        if (starterCreditId) {
          await releaseStarterCredit(db as any, { orderReference }).catch(() => {});
        }
        return NextResponse.json(
          { error: 'Checkout could not start just now. Please try again, or choose the Paystack option.' },
          { status: 502 },
        );
      }
    }

    // Calculate affiliate commission on discounted or final payable amount
    // Rule: Do not calculate commissions against an inflated undiscounted price unless an explicit approved agreement requires it.
    const affiliateRate = 0.35; // 35% standard approved affiliate policy
    const affiliateCommissionNGN = Math.round(payableNGN * affiliateRate);

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://www.closecrafthq.com';
    const callbackUrl = `${baseUrl}/dss/dashboard?order=${orderReference}`;

    let checkoutUrl = `${baseUrl}/dss/dashboard?order=${orderReference}&status=success`;
    let paymentReference = `PAY-${orderReference}`;

    // If Paystack is configured, initialize real Paystack transaction
    if (process.env.PAYSTACK_SECRET_KEY) {
      try {
        const paystackRes = await fetch('https://api.paystack.co/transaction/initialize', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: cleanEmail,
            amount: chargeKobo, // Paystack requires integer kobo; instalment 1 when splitting
            currency: 'NGN',
            reference: orderReference,
            callback_url: callbackUrl,
            metadata: {
              ...paymentTagMetadata('DSS', 'DSS tuition (naira, Paystack fallback)'),
              reference: orderReference,
              currency: 'NGN',
              orderReference,
              starterCreditId,
              starterCreditNGN,
              foundingApplied,
              scholarshipAwardId,
              scholarshipSavedNGN,
              productSlug,
              programmeName: product.title,
              originalFeeNGN,
              discountNGN,
              payableNGN,
              learnerName: learnerName || '',
              learnerEmail: cleanEmail,
              affiliateCommissionNGN,
              paymentPlan: instalmentsKobo ? `INSTALMENTS_${splitCount}` : 'FULL',
              ...(instalmentsKobo
                ? {
                    instalmentNumber: 1,
                    instalmentCount: splitCount,
                    instalmentAmountKobo: instalmentsKobo[0],
                    balanceAmountKobo: payableKobo - instalmentsKobo[0],
                    totalPayableKobo: payableKobo,
                  }
                : {}),
            },
          }),
        });

        const paystackData = await paystackRes.json();
        if (paystackData.status && paystackData.data?.authorization_url) {
          checkoutUrl = paystackData.data.authorization_url;
          paymentReference = paystackData.data.reference || orderReference;
        } else {
          console.warn('[Paystack Initialize Warning]', paystackData.message);
        }
      } catch (paystackErr) {
        console.error('[Paystack Initialization Failed]', paystackErr);
      }
    }

    return NextResponse.json({
      success: true,
      orderReference,
      paymentReference,
      checkoutUrl,
      orderSummary: {
        programmeTitle: product.title,
        programmeFee: `₦${originalFeeNGN.toLocaleString()}`,
        originalFeeNGN,
        discountApplied: discountNGN > 0,
        foundingApplied,
        scholarshipApplied: Boolean(scholarshipAwardId),
        scholarshipSavedNGN,
        scholarshipLine: scholarshipAwardId ? scholarshipPriceFor(productSlug)?.line ?? null : null,
        starterCreditNGN,
        discountLabel: scholarshipAwardId
          ? `First-cohort scholarship (locked rate) — full tuition ₦${originalFeeNGN.toLocaleString()}, you pay ₦${payableNGN.toLocaleString()}, you save ₦${scholarshipSavedNGN.toLocaleString()}`
          : foundingApplied
          ? 'Founding-cohort price (January 2027)'
          : starterCreditNGN > 0
            ? 'Starter credit applied'
            : null,
        discountAmount: discountNGN > 0 ? `₦${discountNGN.toLocaleString()}` : null,
        discountNGN,
        applicableTaxesOrFees: null, // No unapproved fees
        totalPayable: `₦${payableNGN.toLocaleString()}`,
        payableNGN,
        payableKobo,
        starterCreditId,
        paymentPlan: instalmentsKobo ? `INSTALMENTS_${splitCount}` : 'FULL',
        ...(instalmentsKobo
          ? {
              instalmentNumber: 1,
              instalmentCount: splitCount,
              instalmentsNGN: instalmentsKobo.map((k) => k / 100),
              dueTodayNGN: instalmentsKobo[0] / 100,
              dueTodayKobo: instalmentsKobo[0],
              dueToday: `₦${(instalmentsKobo[0] / 100).toLocaleString()}`,
              balanceNGN: (payableKobo - instalmentsKobo[0]) / 100,
              balanceKobo: payableKobo - instalmentsKobo[0],
              balance: `₦${((payableKobo - instalmentsKobo[0]) / 100).toLocaleString()}`,
            }
          : {}),
      },
    });
  } catch (err: any) {
    logApiError('[DSS Checkout API Error]', err);
    return NextResponse.json({ error: 'Failed to initialize checkout session' }, { status: 500 });
  }
}
