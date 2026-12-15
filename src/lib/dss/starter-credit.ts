/**
 * DSS starter credit (pricing ladder, Emmanuel 11 Dec 2026).
 *
 * Paying the ₦20,000 DSS Starter fee earns the learner a full ₦20,000
 * credit toward the Career Sprint or Flagship. Lifecycle:
 * - AVAILABLE: granted by the Paystack webhook on verified starter
 *   payment (never on a client-side claim);
 * - RESERVED: an upgrade checkout deducted it from the payable and is
 *   awaiting payment — reserved against that order reference so it
 *   cannot be spent twice;
 * - APPLIED: the upgrade payment verified (webhook);
 * - back to AVAILABLE if the upgrade payment terminally fails.
 *
 * One credit per starter purchase (source order reference is unique),
 * one reservation per upgrade order.
 */

import { DSS_CREDIT_ELIGIBLE_SLUGS, DSS_STARTER_CREDIT_NGN } from './products';
import { normalizeLearnerEmail } from './tuition-plan';

export type StarterCreditDb = {
  dssStarterCredit: {
    findFirst: (args: any) => Promise<any>;
    findUnique: (args: any) => Promise<any>;
    create: (args: any) => Promise<any>;
    update: (args: any) => Promise<any>;
    updateMany: (args: any) => Promise<any>;
  };
};

export const STARTER_CREDIT_KOBO = DSS_STARTER_CREDIT_NGN * 100;

export type StarterCreditDue = {
  /** True only when this verified payment completes the Starter fee. */
  due: boolean;
  /** Idempotency key: the original purchase order reference. */
  sourceOrderReference: string | null;
};

/**
 * Decides, from verified-payment metadata, whether the ₦20,000 credit
 * is due. Checkout metadata (Paystack + Bachs NGN mirror each other):
 * - Full payment: paymentPlan 'FULL', no instalment fields → due.
 * - Instalment 1 of N: instalmentNumber < instalmentCount → NOT due
 *   (access enrols; credit waits for the balance).
 * - Final instalment (pay-balance): instalmentNumber >= instalmentCount
 *   → due, keyed on firstOrderReference so the credit is granted
 *   exactly once per purchase however often webhooks retry.
 * - Instalment plan with missing numbers → not due (conservative:
 *   credit is never granted on ambiguous metadata).
 */
export function starterCreditDueForPayment(
  metadata: Record<string, any> | null | undefined,
  fallbackReference?: string | null,
): StarterCreditDue {
  const meta = metadata || {};
  const sourceOrderReference =
    (typeof meta.firstOrderReference === 'string' && meta.firstOrderReference) ||
    (typeof meta.orderReference === 'string' && meta.orderReference) ||
    fallbackReference ||
    null;
  const instalmentNumber =
    typeof meta.instalmentNumber === 'number' ? meta.instalmentNumber : null;
  const instalmentCount =
    typeof meta.instalmentCount === 'number' ? meta.instalmentCount : null;
  if (instalmentNumber !== null && instalmentCount !== null) {
    return { due: instalmentNumber >= instalmentCount, sourceOrderReference };
  }
  const plan = typeof meta.paymentPlan === 'string' ? meta.paymentPlan.toUpperCase() : '';
  if (plan.startsWith('INSTALMENTS')) {
    return { due: false, sourceOrderReference };
  }
  return { due: true, sourceOrderReference };
}

/** Grants the credit for a verified starter payment. Idempotent. */
export async function grantStarterCredit(
  db: StarterCreditDb,
  input: { learnerEmail: string; sourceOrderReference: string },
) {
  const learnerEmail = normalizeLearnerEmail(input.learnerEmail);
  if (!learnerEmail || !input.sourceOrderReference) return null;
  const existing = await db.dssStarterCredit.findUnique({
    where: { sourceOrderReference: input.sourceOrderReference },
  });
  if (existing) return existing;
  try {
    return await db.dssStarterCredit.create({
      data: {
        learnerEmail,
        amountKobo: STARTER_CREDIT_KOBO,
        status: 'AVAILABLE',
        sourceOrderReference: input.sourceOrderReference,
      },
    });
  } catch (err: any) {
    // Unique sourceOrderReference: a concurrent grant won the race.
    if (String(err?.code || '') === 'P2002') {
      return db.dssStarterCredit.findUnique({
        where: { sourceOrderReference: input.sourceOrderReference },
      });
    }
    throw err;
  }
}

/** The learner's spendable credit, if any (oldest first). */
export async function availableStarterCredit(db: StarterCreditDb, learnerEmail: string) {
  const email = normalizeLearnerEmail(learnerEmail);
  if (!email) return null;
  return db.dssStarterCredit.findFirst({
    where: { learnerEmail: email, status: 'AVAILABLE' },
    orderBy: { createdAt: 'asc' },
  });
}

/**
 * Reserves the learner's available credit against an upgrade checkout.
 * Returns the reserved credit, or null when none applies (ineligible
 * product or no credit). The conditional update is the concurrency
 * guard: only a still-AVAILABLE row can be reserved.
 */
export async function reserveStarterCredit(
  db: StarterCreditDb,
  input: { learnerEmail: string; productSlug: string; orderReference: string },
) {
  if (!DSS_CREDIT_ELIGIBLE_SLUGS.includes(input.productSlug)) return null;
  const credit = await availableStarterCredit(db, input.learnerEmail);
  if (!credit) return null;
  const updated = await db.dssStarterCredit.updateMany({
    where: { id: credit.id, status: 'AVAILABLE' },
    data: {
      status: 'RESERVED',
      reservedOrderReference: input.orderReference,
      appliedProductSlug: input.productSlug,
    },
  });
  if (!updated || updated.count !== 1) return null;
  return { ...credit, status: 'RESERVED', reservedOrderReference: input.orderReference };
}

/** Marks a reserved credit applied after verified upgrade payment. */
export async function confirmStarterCredit(
  db: StarterCreditDb,
  input: { orderReference: string },
) {
  const credit = await db.dssStarterCredit.findUnique({
    where: { reservedOrderReference: input.orderReference },
  });
  if (!credit || credit.status === 'APPLIED') return credit;
  if (credit.status !== 'RESERVED') return credit;
  return db.dssStarterCredit.update({
    where: { id: credit.id },
    data: { status: 'APPLIED', appliedAt: new Date() },
  });
}

/** Releases a reservation after terminal payment failure. */
export async function releaseStarterCredit(
  db: StarterCreditDb,
  input: { orderReference: string },
) {
  const credit = await db.dssStarterCredit.findUnique({
    where: { reservedOrderReference: input.orderReference },
  });
  if (!credit || credit.status !== 'RESERVED') return credit;
  return db.dssStarterCredit.update({
    where: { id: credit.id },
    data: { status: 'AVAILABLE', reservedOrderReference: null, appliedProductSlug: null },
  });
}
