/**
 * DSS tuition instalment plans (approved schedule: Emmanuel, 4 Dec 2026 —
 * every DSS programme fee may be split into 2 equal instalments).
 *
 * This is DSS enrolment-layer state, in the same family as the early-bird
 * DiscountReservation: the DSS checkout creates a plan when a learner
 * chooses instalments, and this service reconciles the plan against
 * Paystack's own transaction records via server-side verification
 * (GET /transaction/verify/:reference with the platform secret key).
 *
 * Billing boundary — what this service NEVER does:
 * - it does not modify the Paystack webhook or the Inngest billing
 *   function; those remain the only writers of billing truth (discount
 *   redemption, receipts, PAID Enrollment rows, subscription state);
 * - it never writes Enrollment rows of any source, and never records an
 *   amount as paid on the strength of a client-side claim — a plan only
 *   advances when Paystack itself reports a successful charge of the
 *   exact expected instalment amount for the recorded reference;
 * - it sets no due date and applies no access gating for an outstanding
 *   balance (no such policy has been approved); the balance is recorded,
 *   shown to the student, and payable from the student dashboard.
 *
 * Status lifecycle:
 * - AWAITING_FIRST_PAYMENT: plan created at checkout; instalment 1 not
 *   yet provider-verified.
 * - ACTIVE_BALANCE_OUTSTANDING: instalment 1 verified — the enrolment is
 *   active and the instalment 2 balance is outstanding.
 * - SETTLED: instalment 2 verified — the fee is paid in full.
 * - SUPERSEDED: a newer checkout for the same learner + programme
 *   replaced this still-unpaid plan before any payment landed.
 */

export class TuitionPlanError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'TuitionPlanError';
    this.code = code;
  }
}

export type TuitionPlanDb = {
  dssTuitionPlan: {
    findMany: (args: any) => Promise<any[]>;
    findUnique: (args: any) => Promise<any>;
    create: (args: any) => Promise<any>;
    update: (args: any) => Promise<any>;
    updateMany: (args: any) => Promise<any>;
  };
};

export type PaystackVerification = {
  /** Paystack transaction status, e.g. 'success', 'failed', 'abandoned'. */
  status: string;
  /** Charged amount in integer kobo, as reported by Paystack. */
  amountKobo: number;
};

export type PaystackVerifier = (
  reference: string,
) => Promise<PaystackVerification | null>;

/**
 * Production verifier: asks Paystack directly, server-side. Returns null
 * when verification is unavailable (no secret configured, network error,
 * malformed response) — callers must treat null as "not confirmed",
 * never as "paid".
 */
export const verifyPaystackTransaction: PaystackVerifier = async (reference) => {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret || !reference) return null;
  try {
    const res = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      { headers: { Authorization: `Bearer ${secret}` } },
    );
    const data: any = await res.json();
    if (!data?.status || !data?.data) return null;
    return { status: data.data.status, amountKobo: data.data.amount };
  } catch {
    return null;
  }
};

export function normalizeLearnerEmail(email: string): string {
  return (email || '').trim().toLowerCase();
}

/**
 * Creates the plan for a new instalment checkout. Any earlier plan for
 * the same learner + programme that never received a payment is marked
 * SUPERSEDED so the learner's dashboard shows exactly one live plan per
 * programme.
 */
export async function createTuitionPlan(
  db: TuitionPlanDb,
  input: {
    learnerEmail: string;
    learnerName?: string | null;
    productSlug: string;
    programmeTitle: string;
    orderReference: string;
    totalPayableKobo: number;
    instalment1Kobo: number;
    instalment2Kobo: number;
    discountCode?: string | null;
  },
) {
  const learnerEmail = normalizeLearnerEmail(input.learnerEmail);
  if (!learnerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(learnerEmail)) {
    throw new TuitionPlanError('VALIDATION', 'A valid learner email is required for an instalment plan.');
  }
  if (!input.orderReference) {
    throw new TuitionPlanError('VALIDATION', 'An order reference is required for an instalment plan.');
  }
  const { totalPayableKobo, instalment1Kobo, instalment2Kobo } = input;
  if (
    !Number.isInteger(totalPayableKobo) ||
    !Number.isInteger(instalment1Kobo) ||
    !Number.isInteger(instalment2Kobo) ||
    totalPayableKobo <= 0 ||
    instalment1Kobo <= 0 ||
    instalment2Kobo <= 0 ||
    instalment1Kobo + instalment2Kobo !== totalPayableKobo
  ) {
    throw new TuitionPlanError(
      'VALIDATION',
      'Instalment amounts must be positive integer kobo summing exactly to the total payable.',
    );
  }

  await db.dssTuitionPlan.updateMany({
    where: {
      learnerEmail,
      productSlug: input.productSlug,
      status: 'AWAITING_FIRST_PAYMENT',
    },
    data: { status: 'SUPERSEDED' },
  });

  return db.dssTuitionPlan.create({
    data: {
      learnerEmail,
      learnerName: input.learnerName || null,
      productSlug: input.productSlug,
      programmeTitle: input.programmeTitle,
      orderReference: input.orderReference,
      totalPayableKobo,
      instalment1Kobo,
      instalment2Kobo,
      discountCode: input.discountCode || null,
      status: 'AWAITING_FIRST_PAYMENT',
    },
  });
}

/**
 * Advances a plan's status from provider-verified payments. Idempotent:
 * terminal states (SETTLED, SUPERSEDED) never move, and a plan only
 * advances when Paystack reports success for the recorded reference at
 * the exact expected instalment amount. A payment of any other amount
 * leaves the plan untouched for manual review — it is never partially
 * credited.
 */
export async function reconcileTuitionPlan(
  db: TuitionPlanDb,
  plan: any,
  verifier: PaystackVerifier,
  now: Date = new Date(),
) {
  let current = plan;
  if (!current || current.status === 'SETTLED' || current.status === 'SUPERSEDED') {
    return current;
  }

  if (current.status === 'AWAITING_FIRST_PAYMENT') {
    const verification = await verifier(current.orderReference);
    if (
      verification &&
      verification.status === 'success' &&
      verification.amountKobo === current.instalment1Kobo
    ) {
      current = await db.dssTuitionPlan.update({
        where: { id: current.id },
        data: { status: 'ACTIVE_BALANCE_OUTSTANDING', firstPaidAt: now },
      });
    }
  }

  if (current.status === 'ACTIVE_BALANCE_OUTSTANDING' && current.balanceReference) {
    const verification = await verifier(current.balanceReference);
    if (
      verification &&
      verification.status === 'success' &&
      verification.amountKobo === current.instalment2Kobo
    ) {
      current = await db.dssTuitionPlan.update({
        where: { id: current.id },
        data: { status: 'SETTLED', settledAt: now },
      });
    }
  }

  return current;
}

/**
 * Lists a learner's plans (newest first), reconciling each non-terminal
 * plan against Paystack first so what the student sees is never staler
 * than the provider's own record.
 */
export async function listTuitionPlansForLearner(
  db: TuitionPlanDb,
  learnerEmail: string,
  verifier: PaystackVerifier,
) {
  const email = normalizeLearnerEmail(learnerEmail);
  if (!email) return [];
  const plans = await db.dssTuitionPlan.findMany({
    where: { learnerEmail: email },
    orderBy: { createdAt: 'desc' },
  });
  const reconciled = [];
  for (const plan of plans) {
    reconciled.push(await reconcileTuitionPlan(db, plan, verifier));
  }
  return reconciled;
}

/**
 * Records the order reference of an initialized balance (instalment 2)
 * payment so reconciliation can verify it. Only a plan whose first
 * instalment is verified may take a balance payment.
 */
export async function attachBalanceReference(
  db: TuitionPlanDb,
  planId: string,
  balanceReference: string,
) {
  const plan = await db.dssTuitionPlan.findUnique({ where: { id: planId } });
  if (!plan) {
    throw new TuitionPlanError('PLAN_NOT_FOUND', 'That tuition plan could not be found.');
  }
  if (plan.status !== 'ACTIVE_BALANCE_OUTSTANDING') {
    throw new TuitionPlanError(
      'PLAN_NOT_PAYABLE',
      'This plan has no outstanding balance ready to pay.',
    );
  }
  return db.dssTuitionPlan.update({
    where: { id: planId },
    data: { balanceReference },
  });
}

/** Amount the learner has verifiably paid so far, in kobo. */
export function paidKoboForPlan(plan: any): number {
  if (!plan) return 0;
  if (plan.status === 'SETTLED') return plan.totalPayableKobo;
  if (plan.status === 'ACTIVE_BALANCE_OUTSTANDING') return plan.instalment1Kobo;
  return 0;
}

/** Amount still outstanding, in kobo. */
export function outstandingKoboForPlan(plan: any): number {
  if (!plan) return 0;
  return Math.max(0, plan.totalPayableKobo - paidKoboForPlan(plan));
}
