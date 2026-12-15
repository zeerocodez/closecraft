/**
 * External purchase claims (Emmanuel, 15 Dec 2026).
 *
 * DSS is also sold on Nestuge (free plan — no webhooks) and Selar.
 * Those checkouts cannot enrol anyone by themselves, so the buyer is
 * sent to /dss/claim to register the purchase: provider + email +
 * order reference + programme. The claim sits PENDING until an admin
 * matches it against the Nestuge/Selar sale record and approves it.
 * Approval enrols exactly once (activatePaidEnrolment is idempotent)
 * and emails a one-time set-password / magic sign-in link.
 *
 * Duplicate prevention is layered:
 * - @@unique([provider, orderReference]) — one claim per external order.
 * - Re-submitting the same order returns the existing claim, never a
 *   second one. A rejected claim can be re-opened by re-submitting
 *   with the same email/programme (typo correction path).
 * - Approval is a conditional status transition (PENDING/REJECTED →
 *   PROCESSING), so two admins cannot approve the same claim twice.
 * - If the student is already enrolled in that course (e.g. they also
 *   paid on our own checkout), approval records duplicateEnrolment so
 *   the admin can refund the second purchase instead of double-charging.
 */
import crypto from 'crypto';
import { getDSSProduct } from './products';
import { createClaimToken } from './account-claim';
import { grantStarterCredit } from './starter-credit';

export const EXTERNAL_CLAIM_PROVIDERS = ['NESTUGE', 'SELAR'] as const;
export type ExternalClaimProvider = (typeof EXTERNAL_CLAIM_PROVIDERS)[number];

export const EXTERNAL_CLAIM_PROGRAMMES = [
  'dss-starter',
  'dss-career-sprint',
  'dss-setters-route',
  'dss-closers-route',
  'dss-live-roleplay-internship',
  'dss-both-routes',
] as const;

export function providerLabel(provider: string): string {
  return provider === 'SELAR' ? 'Selar' : 'Nestuge';
}

export function normalizeClaimEmail(email: string): string {
  return (email || '').trim().toLowerCase();
}

/** Order references are matched case/space-insensitively. */
export function normalizeOrderReference(ref: string): string {
  return (ref || '').trim().toUpperCase().replace(/[\s#]+/g, '');
}

export type ExternalClaimInput = {
  provider: string;
  email: string;
  name?: string | null;
  orderReference: string;
  programmeSlug: string;
};

export type ExternalClaimValidation =
  | { ok: true; value: Required<Omit<ExternalClaimInput, 'name'>> & { name: string | null } }
  | { ok: false; error: string };

export function validateExternalClaimInput(input: ExternalClaimInput): ExternalClaimValidation {
  const provider = (input.provider || '').trim().toUpperCase();
  if (!EXTERNAL_CLAIM_PROVIDERS.includes(provider as ExternalClaimProvider)) {
    return { ok: false, error: 'Choose where you bought: Nestuge or Selar.' };
  }
  const email = normalizeClaimEmail(input.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return { ok: false, error: 'Enter the email address you paid with — your DSS account will use it.' };
  }
  const orderReference = normalizeOrderReference(input.orderReference);
  if (orderReference.length < 4 || orderReference.length > 80) {
    return { ok: false, error: 'Enter your order reference exactly as it appears on your Nestuge/Selar receipt.' };
  }
  const programmeSlug = (input.programmeSlug || '').trim();
  if (!EXTERNAL_CLAIM_PROGRAMMES.includes(programmeSlug as any) || !getDSSProduct(programmeSlug)) {
    return { ok: false, error: 'Choose the programme you bought.' };
  }
  const name = typeof input.name === 'string' && input.name.trim() ? input.name.trim().slice(0, 120) : null;
  return { ok: true, value: { provider, email, name, orderReference, programmeSlug } };
}

export type SubmitClaimResult =
  | { ok: true; claim: any; duplicate: boolean; reopened: boolean }
  | { ok: false; reason: 'INVALID' | 'CONFLICT' | 'UNAVAILABLE'; error: string };

/**
 * Create (or return) the pending claim for an external order.
 * Never reveals another buyer's details: a reference already claimed
 * under a different email/programme is a generic conflict.
 */
export async function submitExternalClaim(db: any, input: ExternalClaimInput): Promise<SubmitClaimResult> {
  const validation = validateExternalClaimInput(input);
  if (!validation.ok) return { ok: false, reason: 'INVALID', error: validation.error };
  const value = validation.value;
  if (!db?.dssExternalPurchaseClaim?.findUnique) {
    return { ok: false, reason: 'UNAVAILABLE', error: 'Claim registration is not available yet. Please contact us with your receipt and we will enrol you manually.' };
  }

  const where = {
    provider_orderReference: { provider: value.provider, orderReference: value.orderReference },
  };
  let existing: any = null;
  try {
    existing = await db.dssExternalPurchaseClaim.findUnique({ where });
  } catch {
    return { ok: false, reason: 'UNAVAILABLE', error: 'Claim registration is not available yet. Please contact us with your receipt and we will enrol you manually.' };
  }

  if (existing) {
    const sameBuyer = existing.email === value.email && existing.programmeSlug === value.programmeSlug;
    if (!sameBuyer) {
      return {
        ok: false,
        reason: 'CONFLICT',
        error: 'That order reference has already been submitted with different details. If it is your purchase, contact us with your receipt and we will sort it out — do not pay again.',
      };
    }
    if (existing.status === 'REJECTED') {
      const reopened = await db.dssExternalPurchaseClaim.update({
        where: { id: existing.id },
        data: { status: 'PENDING', name: value.name ?? existing.name, rejectionReason: null, reviewedById: null, reviewedAt: null },
      });
      return { ok: true, claim: reopened, duplicate: false, reopened: true };
    }
    return { ok: true, claim: existing, duplicate: true, reopened: false };
  }

  try {
    const claim = await db.dssExternalPurchaseClaim.create({ data: { ...value, status: 'PENDING' } });
    return { ok: true, claim, duplicate: false, reopened: false };
  } catch (err: any) {
    // Unique-constraint race: another submit won. Return that claim.
    if (String(err?.code || '') === 'P2002') {
      const winner = await db.dssExternalPurchaseClaim.findUnique({ where }).catch(() => null);
      if (winner && winner.email === value.email && winner.programmeSlug === value.programmeSlug) {
        return { ok: true, claim: winner, duplicate: true, reopened: false };
      }
      return { ok: false, reason: 'CONFLICT', error: 'That order reference has already been submitted. If it is your purchase, contact us with your receipt — do not pay again.' };
    }
    throw err;
  }
}

export type ApproveClaimDeps = {
  /** activatePaidEnrolment, injected for tests. */
  activate: (input: any) => Promise<any>;
  grantCredit?: typeof grantStarterCredit;
  issueClaimToken?: typeof createClaimToken;
};

export type ApproveClaimResult =
  | {
      ok: true;
      claim: any;
      alreadyApproved: boolean;
      alreadyEnrolled: boolean;
      claimToken: string | null;
      userId: string | null;
      enrollmentId: string | null;
    }
  | { ok: false; reason: 'NOT_FOUND' | 'IN_PROGRESS' | 'ACTIVATION_FAILED'; error: string };

/**
 * Approve a claim after the admin has matched it to the provider's
 * sale record. Enrols once; a second approval is a no-op that simply
 * reports the existing state (and issues no new token).
 */
export async function approveExternalClaim(
  db: any,
  input: { claimId: string; adminId: string },
  deps: ApproveClaimDeps,
): Promise<ApproveClaimResult> {
  const claim = await db.dssExternalPurchaseClaim.findUnique({ where: { id: input.claimId } });
  if (!claim) return { ok: false, reason: 'NOT_FOUND', error: 'Claim not found.' };
  if (claim.status === 'APPROVED') {
    return {
      ok: true, claim, alreadyApproved: true,
      alreadyEnrolled: Boolean(claim.duplicateEnrolment),
      claimToken: null, userId: claim.userId ?? null, enrollmentId: claim.enrollmentId ?? null,
    };
  }

  // Conditional transition = the lock. Only one approver wins.
  const locked = await db.dssExternalPurchaseClaim.updateMany({
    where: { id: claim.id, status: { in: ['PENDING', 'REJECTED'] } },
    data: { status: 'PROCESSING', reviewedById: input.adminId },
  });
  if (!locked || locked.count !== 1) {
    return { ok: false, reason: 'IN_PROGRESS', error: 'This claim is already being processed. Refresh in a moment.' };
  }

  const reference = `${claim.provider}-${claim.orderReference}`;
  try {
    let enrollmentId: string | null = null;
    let alreadyEnrolled = false;
    let userId: string | null = null;

    if (claim.programmeSlug === 'dss-starter') {
      // Starter has no LMS course of its own: approval creates/finds
      // the account and grants the ₦20,000 upgrade credit exactly once
      // (grantStarterCredit is keyed on the source reference).
      let user = await db.user.findUnique({ where: { email: claim.email } });
      if (!user) {
        user = await db.user.create({
          data: {
            email: claim.email,
            name: claim.name || claim.email.split('@')[0],
            passwordHash: `claim-pending:${crypto.randomBytes(24).toString('hex')}`,
            emailVerified: null,
          },
        });
      }
      userId = user.id;
      await (deps.grantCredit || grantStarterCredit)(db as any, {
        learnerEmail: claim.email,
        sourceOrderReference: reference,
      });
    } else {
      const activation = await deps.activate({
        email: claim.email,
        productSlug: claim.programmeSlug,
        reference,
        // The admin verified the amount against the provider record;
        // no checkout metadata exists to re-check against.
        amountKobo: 0,
        metadata: { learnerName: claim.name || '', externalProvider: claim.provider },
        paymentProviderLabel: providerLabel(claim.provider),
      });
      if (!activation?.activated) {
        throw new Error(`activation refused: ${activation?.reason || 'unknown'}`);
      }
      enrollmentId = activation.enrollmentId ?? null;
      alreadyEnrolled = activation.created === false;
      const user = await db.user.findUnique({ where: { email: claim.email } });
      userId = user?.id ?? null;
    }

    // Magic sign-in: a fresh one-time set-password link for new and
    // existing accounts alike (inbox ownership is the proof).
    const issue = deps.issueClaimToken || createClaimToken;
    const claimToken = userId ? await issue(db as any, userId).catch(() => null) : null;

    const approved = await db.dssExternalPurchaseClaim.update({
      where: { id: claim.id },
      data: {
        status: 'APPROVED',
        userId,
        enrollmentId,
        duplicateEnrolment: alreadyEnrolled,
        reviewedById: input.adminId,
        reviewedAt: new Date(),
        rejectionReason: null,
      },
    });
    return {
      ok: true, claim: approved, alreadyApproved: false, alreadyEnrolled,
      claimToken, userId, enrollmentId,
    };
  } catch (err) {
    // Roll back to PENDING so the claim is never lost in PROCESSING.
    await db.dssExternalPurchaseClaim.updateMany({
      where: { id: claim.id, status: 'PROCESSING' },
      data: { status: 'PENDING' },
    }).catch(() => null);
    console.error('[DSS external claim approval failed]', err);
    return {
      ok: false, reason: 'ACTIVATION_FAILED',
      error: 'Enrolment could not be completed just now. The claim is back in the pending queue — try again, or enrol manually from Students.',
    };
  }
}

export async function rejectExternalClaim(
  db: any,
  input: { claimId: string; adminId: string; reason?: string | null },
): Promise<{ ok: true; claim: any } | { ok: false; reason: string; error: string }> {
  const claim = await db.dssExternalPurchaseClaim.findUnique({ where: { id: input.claimId } });
  if (!claim) return { ok: false, reason: 'NOT_FOUND', error: 'Claim not found.' };
  if (claim.status === 'APPROVED') {
    return { ok: false, reason: 'ALREADY_APPROVED', error: 'This claim is already approved and enrolled. It cannot be rejected.' };
  }
  const updated = await db.dssExternalPurchaseClaim.updateMany({
    where: { id: claim.id, status: { in: ['PENDING', 'REJECTED'] } },
    data: {
      status: 'REJECTED',
      rejectionReason: (input.reason || '').trim().slice(0, 500) || 'We could not match this order reference to a sale. Check the reference and email on your receipt, then submit again.',
      reviewedById: input.adminId,
      reviewedAt: new Date(),
    },
  });
  if (!updated || updated.count !== 1) {
    return { ok: false, reason: 'IN_PROGRESS', error: 'This claim is being processed. Refresh in a moment.' };
  }
  const fresh = await db.dssExternalPurchaseClaim.findUnique({ where: { id: claim.id } });
  return { ok: true, claim: fresh };
}

export async function listExternalClaims(db: any, take = 100): Promise<any[]> {
  if (!db?.dssExternalPurchaseClaim?.findMany) return [];
  try {
    return await db.dssExternalPurchaseClaim.findMany({
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      take,
    });
  } catch {
    return [];
  }
}

export async function countPendingExternalClaims(db: any): Promise<number | null> {
  if (!db?.dssExternalPurchaseClaim?.count) return null;
  try {
    return await db.dssExternalPurchaseClaim.count({ where: { status: 'PENDING' } });
  } catch {
    return null;
  }
}
