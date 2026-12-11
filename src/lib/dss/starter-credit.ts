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
  return db.dssStarterCredit.create({
    data: {
      learnerEmail,
      amountKobo: STARTER_CREDIT_KOBO,
      status: 'AVAILABLE',
      sourceOrderReference: input.sourceOrderReference,
    },
  });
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
