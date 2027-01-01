import { NextResponse } from 'next/server';
import { safePublicError, logApiError } from '@/lib/apiGuard';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { assertWorkspacePermission } from '@/lib/permissions/matrix';
import { createBachsCheckoutSession } from '@/lib/payments/bachs';
import { rateLimit } from '@/lib/rateLimit';
import { resolveServerPlanPrice, USAGE_CREDIT_PACKS } from '@/lib/billing/catalog';
import { validatePromotionalCode } from '@/lib/billing/documents';
import { paymentTagMetadata, classifyBachsInvoice } from '@/lib/payments/payment-tags';
import { resolveBundleCheckoutQuote, evaluateBundleFit } from '@/lib/billing/bundle-checkout';
import { resolveDigitalProduct } from '@/lib/billing/digital-products';
import { greyTransferDetails } from '@/lib/payments/grey';

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }

    const limiter = await rateLimit(`billing-checkout:${session.user.id}`, 10, 5 * 60 * 1000);
    if (!limiter.allowed) {
      return NextResponse.json({ error: 'Too many checkout requests. Please wait a moment before trying again.' }, { status: 429 });
    }

    let body: any = {};
    try {
      body = await req.json();
    } catch {
      // Body can be empty for default workspace invoice checkout
    }

    const organizationId = body.organizationId || (session as any).organizationId;
    if (!organizationId) {
      return NextResponse.json({ error: 'Missing organization context' }, { status: 400 });
    }

    try {
      await assertWorkspacePermission(organizationId, session.user.id, 'billing:manage');
    } catch {
      return NextResponse.json(
        { error: 'Forbidden: You do not have permission to manage billing for this workspace' },
        { status: 403 }
      );
    }

    let invoice: any = null;
    let checkoutType: any = 'WORKSPACE_INVOICE';
    let targetPlan: any = 'STARTER';
    let billingInterval: 'MONTHLY' | 'ANNUAL' = 'MONTHLY';
    let marketRegion = body.marketRegion || 'NG';

    if (body.invoiceId) {
      invoice = await db.bachsInvoice.findUnique({ where: { id: body.invoiceId } });
      if (!invoice || invoice.organizationId !== organizationId) {
        return NextResponse.json({ error: 'Invoice not found or unauthorized' }, { status: 404 });
      }
      if (['PAID', 'CONFIRMED', 'FUNDS_AVAILABLE'].includes(invoice.status)) {
        return NextResponse.json({ error: 'Invoice already paid' }, { status: 400 });
      }
      if (invoice.status !== 'APPROVED' && invoice.status !== 'ISSUED') {
        return NextResponse.json({ error: 'Invoice is not approved for payment' }, { status: 400 });
      }
      checkoutType = invoice.type || 'WORKSPACE_INVOICE';
    } else if (body.creditPackId) {
      const pack = USAGE_CREDIT_PACKS.find((p) => p.id === body.creditPackId);
      if (!pack) {
        return NextResponse.json({ error: 'Invalid usage credit pack selected' }, { status: 400 });
      }
      if (!body.consentConfirmed) {
        return NextResponse.json({ error: 'Explicit customer consent is required before purchasing additional usage credits.' }, { status: 400 });
      }
      const currency = (body.currency || 'NGN').toUpperCase() === 'USD' ? 'USD' : 'NGN';
      const amount = currency === 'USD' ? pack.priceUsd : pack.priceNgn;
      const invoiceNumber = `CC-INV-CR-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
      checkoutType = 'USAGE_CREDIT';

      invoice = await db.bachsInvoice.create({
        data: {
          organizationId,
          invoiceNumber,
          type: 'USAGE_CREDIT',
          subtotalAmount: amount,
          amount,
          currency,
          status: 'APPROVED',
          customerEmail: session.user.email || null,
          customerName: session.user.name || null,
          lineItemsJson: JSON.stringify([
            { description: pack.name, quantity: 1, unitPrice: amount, total: amount },
          ]),
          metadata: JSON.stringify({
            ...paymentTagMetadata('CLOSECRAFT_SAAS', 'CloseCraft usage credits'),
            description: pack.name,
            creditPackId: pack.id,
            creditType: pack.creditType,
            units: pack.units,
          }),
        },
      });
    } else if (body.recoveryCampaignId) {
      const campaign = await db.reactivationCampaign.findFirst({
        where: { id: body.recoveryCampaignId, organizationId },
      });
      if (!campaign) {
        return NextResponse.json({ error: 'Lead recovery campaign not found' }, { status: 404 });
      }
      if (campaign.paymentVerified) {
        return NextResponse.json({ error: 'Campaign service fee has already been paid' }, { status: 400 });
      }
      const amount = Number(campaign.serviceFee || 0) + Number(campaign.dataCleaningFee || 0);
      if (amount <= 0) {
        return NextResponse.json({ error: 'This Lead Recovery campaign requires a custom quotation fee before checkout.' }, { status: 400 });
      }
      const currency = campaign.currency || 'NGN';
      const invoiceNumber = `CC-INV-RC-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
      checkoutType = 'LEAD_RECOVERY';

      invoice = await db.bachsInvoice.create({
        data: {
          organizationId,
          invoiceNumber,
          type: 'LEAD_RECOVERY',
          subtotalAmount: amount,
          amount,
          currency,
          status: 'APPROVED',
          customerEmail: session.user.email || null,
          customerName: session.user.name || null,
          lineItemsJson: JSON.stringify([
            { description: `Lead Recovery Campaign: ${campaign.name} (${campaign.packageTier || 'STANDARD'})`, quantity: 1, unitPrice: campaign.serviceFee, total: campaign.serviceFee },
            ...(campaign.dataCleaningFee > 0 ? [{ description: 'Additional Data Cleaning & Formatting', quantity: 1, unitPrice: campaign.dataCleaningFee, total: campaign.dataCleaningFee }] : []),
          ]),
          metadata: JSON.stringify({
            ...paymentTagMetadata('CLOSECRAFT_SAAS', 'CloseCraft lead recovery service'),
            description: `Lead Recovery Service: ${campaign.name}`,
            recoveryCampaignId: campaign.id,
            packageTier: campaign.packageTier,
          }),
        },
      });
    } else if (body.productCode || body.product) {
      // Digital products (Kit $79 / Toolkit $49, Emmanuel 1 Jan 2027):
      // Bachs card checkout primary; Grey USD transfer secondary,
      // details returned only here, to the authenticated buyer, after
      // the invoice exists. Price is server-side only.
      if (!body.consentConfirmed) {
        return NextResponse.json({ error: 'Please confirm the digital product terms before checkout.' }, { status: 400 });
      }
      const product = resolveDigitalProduct(body.productCode || body.product);
      if (!product) {
        return NextResponse.json({ error: 'Unknown digital product selected' }, { status: 400 });
      }
      checkoutType = 'DIGITAL_PRODUCT';
      marketRegion = 'US';
      const paidInvoices = await db.bachsInvoice.findMany({
        where: { organizationId, type: 'DIGITAL_PRODUCT', status: { in: ['PAID', 'CONFIRMED', 'FUNDS_AVAILABLE'] } },
        orderBy: { createdAt: 'desc' }, take: 20,
      });
      const owned = paidInvoices.find((inv: any) => {
        try {
          const meta = JSON.parse(inv.metadata || '{}');
          return meta.productCode === product.code || (product.code === 'toolkit' && meta.productCode === 'kit');
        } catch { return false; }
      });
      if (owned) {
        return NextResponse.json({
          already_owned: true,
          product: product.code,
          invoice_id: owned.id,
          invoice_number: owned.invoiceNumber,
          download_url: `/api/digital-products/${product.code}/download`,
        }, { status: 200 });
      }
      const openInvoices = await db.bachsInvoice.findMany({
        where: {
          organizationId, type: 'DIGITAL_PRODUCT', status: 'APPROVED',
          amount: product.amount, currency: product.currency,
          createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
        },
        orderBy: { createdAt: 'desc' }, take: 10,
      });
      invoice = openInvoices.find((inv: any) => {
        try { return JSON.parse(inv.metadata || '{}').productCode === product.code; } catch { return false; }
      }) || null;
      if (!invoice) {
        const invoiceNumber = `CC-INV-DIG-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
        invoice = await db.bachsInvoice.create({
          data: {
            organizationId,
            invoiceNumber,
            type: 'DIGITAL_PRODUCT',
            subtotalAmount: product.amount,
            amount: product.amount,
            currency: product.currency,
            status: 'APPROVED',
            customerEmail: session.user.email || null,
            customerName: session.user.name || null,
            lineItemsJson: JSON.stringify([
              { description: product.description, quantity: 1, unitPrice: product.amount, total: product.amount },
            ]),
            metadata: JSON.stringify({
              ...paymentTagMetadata('CLOSECRAFT_SAAS', `CloseCraft ${product.name}`),
              type: 'DIGITAL_PRODUCT',
              description: product.description,
              productCode: product.code,
              productName: product.name,
              attribution: body.attribution || undefined,
            }),
          },
        });
      }
      if (body.paymentMethod === 'grey') {
        const grey = greyTransferDetails();
        if (!grey.configured) {
          return NextResponse.json({
            error: 'Grey USD transfer is not configured yet. Pay by card, or contact us and we will send transfer details.',
            missing_env: grey.missing,
            invoice_id: invoice.id,
            invoice_number: invoice.invoiceNumber,
            amount: invoice.amount,
            currency: invoice.currency,
          }, { status: 503 });
        }
        return NextResponse.json({
          payment_method: 'grey',
          product: product.code,
          invoice_id: invoice.id,
          invoice_number: invoice.invoiceNumber,
          amount: invoice.amount,
          currency: invoice.currency,
          reference: invoice.invoiceNumber,
          grey_transfer: {
            accountName: grey.accountName,
            accountNumber: grey.accountNumber,
            routingNumber: grey.routingNumber,
            bankName: grey.bankName,
          },
          note: 'Use the invoice number as your transfer reference. Delivery unlocks after we confirm receipt.',
        }, { status: 200 });
      }
    } else if (body.bundleCode) {
      // Done-for-you bundle checkout (Emmanuel, 30 Dec 2026): "Get
      // Offer" goes to checkout, not WhatsApp. Amount is resolved
      // server-side from the central pricing config; Launch/Growth
      // collect 50% to start with the balance recorded for ads-live,
      // Scale collects the first month (or annual 10-month price).
      if (!body.consentConfirmed) {
        return NextResponse.json({ error: 'Please confirm the bundle terms before checkout.' }, { status: 400 });
      }
      const quote = resolveBundleCheckoutQuote({
        bundleCode: body.bundleCode,
        market: body.market || body.marketRegion,
        billingInterval: body.billingInterval,
      });
      if (!quote) {
        return NextResponse.json({ error: 'Unknown bundle selected' }, { status: 400 });
      }
      // Fit before money: the published fit conditions must be
      // attested; anyone who cannot tick them belongs in the free
      // teardown, not in a paid guarantee.
      const fit = evaluateBundleFit(quote.bundleCode, body.fitAnswers);
      if (!fit.ok) {
        return NextResponse.json(
          {
            error:
              'This bundle needs the fit conditions confirmed first. If any line is not true yet, start with the free Lead Leak Teardown — we will tell you plainly what to fix before you pay.',
            fitMissing: fit.missing,
          },
          { status: 422 },
        );
      }
      // Scale is continuation after Sprint proof, not a cold purchase.
      if (quote.bundleCode === 'SCALE') {
        const proof = await db.clientService.findFirst({
          where: {
            organizationId,
            category: 'DONE_FOR_YOU_BUNDLE',
            status: { in: ['COMPLETED', 'ACTIVE'] },
            name: { contains: 'Growth' },
          },
        });
        if (!proof) {
          return NextResponse.json(
            {
              error:
                'Scale is the continuation after a Growth Sprint proof review. Start with the Growth Sprint (or the free teardown) and Scale opens once the proof is reviewed.',
            },
            { status: 422 },
          );
        }
      }
      targetPlan = quote.workspacePlan;
      billingInterval = quote.billingInterval;
      marketRegion = quote.market;
      checkoutType = 'DFY_BUNDLE';
      // Idempotency: repeated clicks/retries reuse the open invoice
      // for the same bundle intent instead of stacking payable copies.
      const openBundleInvoices = await db.bachsInvoice.findMany({
        where: {
          organizationId,
          type: 'DFY_BUNDLE',
          status: 'APPROVED',
          amount: quote.dueToday,
          currency: quote.currency,
          createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
        },
        orderBy: { createdAt: 'desc' },
        take: 10,
      });
      invoice =
        openBundleInvoices.find((inv: any) => {
          try {
            const meta = JSON.parse(inv.metadata || '{}');
            return meta.bundleCode === quote.bundleCode && meta.marketRegion === quote.market && meta.billingInterval === quote.billingInterval;
          } catch {
            return false;
          }
        }) || null;
      if (!invoice) {
      const invoiceNumber = `CC-INV-BND-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
      invoice = await db.bachsInvoice.create({
        data: {
          organizationId,
          invoiceNumber,
          type: 'DFY_BUNDLE',
          subtotalAmount: quote.totalAmount,
          amount: quote.dueToday,
          currency: quote.currency,
          status: 'APPROVED',
          billingInterval: quote.billingInterval,
          customerEmail: session.user.email || null,
          customerName: session.user.name || null,
          lineItemsJson: JSON.stringify([
            { description: quote.description, quantity: 1, unitPrice: quote.dueToday, total: quote.dueToday },
            ...(quote.balanceDue > 0
              ? [{ description: `${quote.balanceDueLabel} (not collected today)`, quantity: 1, unitPrice: quote.balanceDue, total: quote.balanceDue }]
              : []),
          ]),
          metadata: JSON.stringify({
            ...paymentTagMetadata('CLOSECRAFT_SAAS', `CloseCraft ${quote.bundleName} bundle`),
            type: 'DFY_BUNDLE',
            description: quote.description,
            bundleCode: quote.bundleCode,
            bundleName: quote.bundleName,
            plan: quote.workspacePlan,
            billingInterval: quote.billingInterval,
            marketRegion: quote.market,
            totalAmount: quote.totalAmount,
            dueToday: quote.dueToday,
            balanceDue: quote.balanceDue,
            termDays: quote.termDays,
            fitAnswers: body.fitAnswers,
            attribution: body.attribution || undefined,
          }),
        },
      });
      }
    } else if (body.planCode || body.plan) {
      const resolved = await resolveServerPlanPrice({
        planCode: body.planCode || body.plan,
        marketRegion: body.marketRegion || 'NG',
        currency: body.currency,
        billingInterval: body.billingInterval || 'MONTHLY',
      });

      targetPlan = resolved.plan.code;
      billingInterval = resolved.billingInterval;
      marketRegion = resolved.marketRegion;
      checkoutType = 'SOFTWARE_SUBSCRIPTION';

      let finalAmount = resolved.unitAmount;
      let discountAmount = 0;
      let appliedPromoCode: string | null = null;

      if (body.promoCode && typeof body.promoCode === 'string') {
        const promoResult = await validatePromotionalCode({
          code: body.promoCode,
          planCode: resolved.plan.code,
          currency: resolved.currency,
          subtotalAmount: resolved.unitAmount,
        });
        if (!promoResult.valid) {
          return NextResponse.json({ error: promoResult.reason || 'Invalid promotional code' }, { status: 400 });
        }
        discountAmount = promoResult.discountAmount;
        finalAmount = promoResult.finalAmount;
        appliedPromoCode = promoResult.code || null;
      }

      const desc = `CloseCraft HQ ${resolved.plan.name} Plan (${billingInterval === 'ANNUAL' ? 'Annual · 12 Months' : 'Monthly'})`;

      if (!appliedPromoCode) {
        const openSubs = await db.bachsInvoice.findMany({
          where: {
            organizationId,
            type: 'SOFTWARE_SUBSCRIPTION',
            status: 'APPROVED',
            amount: finalAmount,
            currency: resolved.currency,
            createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
          },
          orderBy: { createdAt: 'desc' },
          take: 10,
        });
        invoice =
          openSubs.find((inv: any) => {
            try {
              const meta = JSON.parse(inv.metadata || '{}');
              return meta.plan === resolved.plan.code && meta.marketRegion === resolved.marketRegion && meta.billingInterval === billingInterval;
            } catch {
              return false;
            }
          }) || null;
      }
      if (!invoice) {
      const invoiceNumber = `CC-INV-SUB-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
      invoice = await db.bachsInvoice.create({
        data: {
          organizationId,
          invoiceNumber,
          type: 'SOFTWARE_SUBSCRIPTION',
          subtotalAmount: resolved.unitAmount,
          discountAmount,
          amount: finalAmount,
          currency: resolved.currency,
          status: 'APPROVED',
          billingInterval,
          promotionalCode: appliedPromoCode,
          customerEmail: session.user.email || null,
          customerName: session.user.name || null,
          lineItemsJson: JSON.stringify([
            { description: desc, quantity: 1, unitPrice: resolved.unitAmount, total: resolved.unitAmount },
          ]),
          metadata: JSON.stringify({
            ...paymentTagMetadata('CLOSECRAFT_SAAS', 'CloseCraft SaaS subscription'),
            description: desc,
            plan: resolved.plan.code,
            billingInterval,
            marketRegion: resolved.marketRegion,
            promotionalCode: appliedPromoCode,
            attribution: body.attribution || undefined,
          }),
        },
      });
      }
    } else {
      invoice = await db.bachsInvoice.findFirst({
        where: {
          organizationId,
          type: { in: ['WORKSPACE_INVOICE', 'SOFTWARE_SUBSCRIPTION'] },
          status: { in: ['APPROVED', 'ISSUED'] },
        },
        orderBy: { createdAt: 'desc' },
      });

      if (!invoice) {
        const resolved = await resolveServerPlanPrice({
          planCode: 'STARTER',
          marketRegion: 'NG',
          currency: 'NGN',
          billingInterval: 'MONTHLY',
        });
        const invoiceNumber = `CC-INV-SUB-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
        invoice = await db.bachsInvoice.create({
          data: {
            organizationId,
            invoiceNumber,
            type: 'SOFTWARE_SUBSCRIPTION',
            subtotalAmount: resolved.unitAmount,
            amount: resolved.unitAmount,
            currency: resolved.currency,
            status: 'APPROVED',
            billingInterval: 'MONTHLY',
            customerEmail: session.user.email || null,
            customerName: session.user.name || null,
            lineItemsJson: JSON.stringify([
              { description: 'CloseCraft HQ Starter Plan (Monthly)', quantity: 1, unitPrice: resolved.unitAmount, total: resolved.unitAmount },
            ]),
            metadata: JSON.stringify({
              ...paymentTagMetadata('CLOSECRAFT_SAAS', 'CloseCraft SaaS subscription'),
              description: 'CloseCraft HQ Starter Plan (Monthly)',
              plan: 'STARTER',
              billingInterval: 'MONTHLY',
              marketRegion: 'NG',
            }),
          },
        });
      }
    }

    let origin = process.env.NEXT_PUBLIC_APP_URL || process.env.PUBLIC_APP_URL;
    const forwardedHost = req.headers.get('x-forwarded-host');
    const forwardedProto = req.headers.get('x-forwarded-proto') || 'https';
    const headerOrigin = req.headers.get('origin') || req.headers.get('referer');

    if (forwardedHost && !forwardedHost.includes('localhost') && !forwardedHost.includes('127.0.0.1')) {
      origin = `${forwardedProto}://${forwardedHost}`;
    } else if (headerOrigin && !headerOrigin.includes('localhost') && !headerOrigin.includes('127.0.0.1')) {
      try {
        origin = new URL(headerOrigin).origin;
      } catch {}
    }

    if (!origin || origin.includes('localhost') || origin.includes('127.0.0.1')) {
      origin = 'https://www.closecrafthq.com';
    }

    const digitalProduct = checkoutType === 'DIGITAL_PRODUCT'
      ? resolveDigitalProduct(body.productCode || body.product)
      : null;
    const successUrl = digitalProduct
      ? `${origin}/billing/return?product=${digitalProduct.code}`
      : `${origin}/billing/return`;
    const cancelUrl = digitalProduct
      ? `${origin}/checkout?product=${digitalProduct.code}`
      : `${origin}/billing`;

    let parsedMeta: any = {};
    try {
      parsedMeta = typeof invoice.metadata === 'string' ? JSON.parse(invoice.metadata) : (invoice.metadata || {});
    } catch {}

    const result = await createBachsCheckoutSession({
      organizationId,
      invoiceId: invoice.id,
      amount: invoice.amount,
      currency: invoice.currency,
      customerEmail: session.user.email || invoice.customerEmail || undefined,
      customerName: session.user.name || invoice.customerName || undefined,
      type: checkoutType,
      plan: parsedMeta.plan || targetPlan,
      billingInterval: parsedMeta.billingInterval || billingInterval,
      marketRegion: parsedMeta.marketRegion || marketRegion,
      successUrl,
      cancelUrl,
      metadata: {
        ...parsedMeta,
        ...(() => { const tag = classifyBachsInvoice(invoice); return tag.product === 'UNCLASSIFIED' ? {} : paymentTagMetadata(tag.product, tag.purpose); })(),
        invoiceId: invoice.id,
        organizationId,
        invoiceNumber: invoice.invoiceNumber,
      },
    });

    return NextResponse.json({
      checkout_url: result.checkoutUrl,
      checkout_id: result.checkoutId,
      invoice_id: invoice.id,
      invoice_number: invoice.invoiceNumber,
      amount: invoice.amount,
      currency: invoice.currency,
      status: result.status,
    }, { status: 200 });
  } catch (error: any) {
    logApiError('[API /api/billing/checkout] Error creating checkout:', error);
    return NextResponse.json({ error: safePublicError(error, 'Internal server error', 500) }, { status: 500 });
  }
}
