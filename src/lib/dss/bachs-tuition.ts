/**
 * DSS tuition on Bachs.io (Emmanuel, 11 Dec 2026): diaspora USD
 * checkout first ("wire DSS diaspora USD checkout on Bachs"), then
 * naira too ("Can you wire DSS naira checkout there too?") so DSS
 * money separates from EduVistar's Paystack rail entirely. Paystack
 * remains a plain fallback choice at checkout; Bachs is the default.
 *
 * Prices (published catalogue, adjustable by Emmanuel):
 * - Sprint diaspora ticket $149; 50% scholarship → $74.50.
 * - Flagship routes $100 each → $50 scholarship.
 * - Bundle $150 list (recommendation: keep the catalogue USD price,
 *   $50 saving vs routes) → $75 scholarship.
 * - NGN: Sprint/routes ₦100,000 → ₦50,000; bundle ₦150,000 →
 *   ₦75,000; starter ₦20,000. Instalments split the actual payable.
 *
 * Every invoice is tagged product DSS, entity Zeerocodes Automation
 * Limited, currency, reference DSS-USD-/DSS-NGN-. Enrolment happens
 * only on the signature-verified Bachs webhook (collection.succeeded)
 * after amount/currency verification — never on redirect.
 * Bachs fees/settlement timing are unverified: no fee figures are
 * shown anywhere until a live test payment measures them.
 */

import { getDSSProduct } from './products';
import { scholarshipEligible, SCHOLARSHIP_PERCENT } from './scholarship';
import { starterCreditDueForPayment } from './starter-credit';

/** First-cohort USD scholarship payable locked at the advertised rate (15 Dec 2026 grandfathering). */
export const SCHOLARSHIP_LOCKED_PAYABLE_USD: Record<string, number> = {
  'dss-career-sprint': 74.5,
  'dss-setters-route': 50,
  'dss-closers-route': 50,
  'dss-both-routes': 75,
};

export const DSS_BACHS_INVOICE_TYPE = 'DSS_TUITION';
export const DSS_ENTITY = 'Zeerocodes Automation Limited';

export const formatUSD = (n: number) =>
  `$${n.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;

export interface ScholarshipPriceUSD {
  productSlug: string;
  title: string;
  fullTuitionUSD: number;
  scholarshipPayableUSD: number;
  savedUSD: number;
  percent: number;
  line: string;
}

/** Full/scholarship/saved in USD, or null when ineligible/unpriced. */
export function scholarshipPriceUSDFor(productSlug: string): ScholarshipPriceUSD | null {
  if (!scholarshipEligible(productSlug)) return null;
  const product = getDSSProduct(productSlug);
  if (!product || !(product.priceUSD > 0)) return null;
  const full = product.priceUSD;
  const payable = SCHOLARSHIP_LOCKED_PAYABLE_USD[productSlug] ?? Math.round(full * (1 - SCHOLARSHIP_PERCENT / 100) * 100) / 100;
  const saved = Math.round((full - payable) * 100) / 100;
  return {
    productSlug,
    title: product.title,
    fullTuitionUSD: full,
    scholarshipPayableUSD: payable,
    savedUSD: saved,
    percent: Math.round((saved / full) * 100),
    line: `Full tuition ${formatUSD(full)} · First-cohort scholarship (locked rate): you pay ${formatUSD(payable)} · You save ${formatUSD(saved)}`,
  };
}

export function dssBachsReference(currency: 'USD' | 'NGN'): string {
  return `DSS-${currency}-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
}

export interface DssBachsMetadata {
  product: 'DSS';
  entity: string;
  purpose: string;
  currency: 'USD' | 'NGN';
  reference: string;
  orderReference: string;
  productSlug: string;
  programmeName: string;
  learnerEmail: string;
  learnerName: string;
  scholarshipAwardId: string | null;
  starterCreditId?: string | null;
  paymentPlan: string;
  // USD figures
  fullTuitionUSD?: number;
  payableUSD?: number;
  savedUSD?: number;
  // NGN figures (kobo fields mirror Paystack metadata so paid
  // enrolment amount verification works unchanged)
  originalFeeNGN?: number;
  payableNGN?: number;
  discountNGN?: number;
  instalmentNumber?: number;
  instalmentCount?: number;
  instalmentAmountKobo?: number;
  balanceAmountKobo?: number;
  totalPayableKobo?: number;
  [key: string]: unknown;
}

export function parseDssBachsMetadata(invoice: any): DssBachsMetadata | null {
  try {
    const meta = typeof invoice?.metadata === 'string'
      ? JSON.parse(invoice.metadata)
      : invoice?.metadata;
    if (!meta || meta.product !== 'DSS' || !meta.productSlug) return null;
    return meta as DssBachsMetadata;
  } catch {
    return null;
  }
}

export type DssBachsFulfilResult =
  | { fulfilled: true; created: boolean; enrollmentId: string; accountCreated?: boolean }
  | { fulfilled: false; reason: string };

export interface DssBachsDeps {
  activate: (input: any) => Promise<any>;
  confirmScholarship: (input: { orderReference: string }) => Promise<any>;
  confirmStarterCredit: (input: { orderReference: string }) => Promise<any>;
  grantStarterCredit: (input: { learnerEmail: string; sourceOrderReference: string }) => Promise<any>;
  markTuitionPlanFirstPaid: (orderReference: string) => Promise<any>;
  sendClaim: (input: any) => Promise<any>;
  sendPlacement: (input: any) => Promise<any>;
}

/**
 * Fulfil a PAID DSS Bachs invoice. Called only from the verified
 * webhook after its amount/currency checks; re-verifies here against
 * the tagged metadata so a mismatched invoice can never enrol.
 * Idempotent via activatePaidEnrolment + conditional confirms.
 */
export async function fulfilDssBachsInvoice(
  invoice: any,
  deps: DssBachsDeps,
): Promise<DssBachsFulfilResult> {
  if (invoice?.type !== DSS_BACHS_INVOICE_TYPE) {
    return { fulfilled: false, reason: 'NOT_DSS_TUITION' };
  }
  const meta = parseDssBachsMetadata(invoice);
  if (!meta) return { fulfilled: false, reason: 'MISSING_TAGS' };
  const currency = String(invoice.currency || '').toUpperCase();
  if (currency !== meta.currency) return { fulfilled: false, reason: 'CURRENCY_MISMATCH' };

  const expected = meta.currency === 'USD'
    ? meta.payableUSD
    : typeof meta.instalmentAmountKobo === 'number'
      ? meta.instalmentAmountKobo / 100
      : meta.payableNGN;
  if (typeof expected !== 'number' || Math.abs(Number(invoice.amount) - expected) > 0.01) {
    return { fulfilled: false, reason: 'AMOUNT_MISMATCH' };
  }

  const email = (meta.learnerEmail || invoice.customerEmail || '').trim().toLowerCase();
  // amountKobo carries minor units of the invoice currency (kobo NGN,
  // cents USD) for the audit/funnel record; metadata carries the
  // explicit currency + payable figures.
  const activation = await deps.activate({
    email,
    productSlug: meta.productSlug,
    reference: meta.reference,
    amountKobo: Math.round(Number(invoice.amount) * 100),
    metadata: meta.currency === 'NGN' ? meta : { ...meta, payableNGN: undefined },
  });
  if (!activation?.activated) {
    return { fulfilled: false, reason: activation?.reason || 'ACTIVATION_REFUSED' };
  }

  // Best-effort side effects; the enrolment + paid invoice are the record.
  try {
    if (meta.productSlug === 'dss-starter') {
      // Instalment 1 enrols; the ₦20,000 credit is due only once the
      // Starter fee is fully paid (final instalment / full payment).
      const due = starterCreditDueForPayment(meta as any, meta.orderReference);
      if (due.due && due.sourceOrderReference) {
        await deps.grantStarterCredit({ learnerEmail: email, sourceOrderReference: due.sourceOrderReference });
      }
    } else {
      await deps.confirmStarterCredit({ orderReference: meta.orderReference });
    }
  } catch (err) { console.error('[DSS Bachs Starter Credit]', err); }
  try {
    if (meta.scholarshipAwardId) {
      await deps.confirmScholarship({ orderReference: meta.orderReference });
    }
  } catch (err) { console.error('[DSS Bachs Scholarship Confirm]', err); }
  try {
    if (meta.currency === 'NGN' && meta.instalmentAmountKobo) {
      await deps.markTuitionPlanFirstPaid(meta.orderReference);
    }
  } catch (err) { console.error('[DSS Bachs Tuition Plan]', err); }
  try {
    if (activation.accountCreated && activation.claimToken && email) {
      await deps.sendClaim({
        email, name: meta.learnerName || '',
        programmeName: meta.programmeName || 'Digital Sales School',
        claimToken: activation.claimToken, reference: meta.reference,
      });
    }
    if (email) {
      await deps.sendPlacement({
        email, name: meta.learnerName || '',
        programmeName: meta.programmeName || 'Digital Sales School',
        placement: activation.placement, reference: meta.reference,
      });
    }
  } catch (err) { console.error('[DSS Bachs Emails]', err); }

  return {
    fulfilled: true,
    created: Boolean(activation.created),
    enrollmentId: activation.enrollmentId,
    accountCreated: activation.accountCreated,
  };
}
