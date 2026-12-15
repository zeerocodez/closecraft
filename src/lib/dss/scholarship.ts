/**
 * DSS first-cohort 50% scholarship drive (Emmanuel, 11 Dec 2026:
 * "We would like to lead the first cohort with a 50 percent
 * scholarship. Create the ads and email flow for this drive" +
 * "Let them know the full amount and amount they are paying...").
 *
 * Pricing shape (recommendation under his delegation, adjustable):
 * - 50% scholarship on first-cohort tuition, off LIST price:
 *   Sprint ₦100,000 → ₦50,000; Flagship route ₦100,000 → ₦50,000;
 *   bundle ₦150,000 → ₦75,000 (supersedes the ₦130,000 founding
 *   price for scholarship seats — the scholarship is the bigger,
 *   clearer benefit; never stack the two).
 * - Instalments halve with the payable (split of actual payable);
 *   the 30-day Sprint money-back guarantee is intact.
 * - Starter ₦20,000 credit does NOT stack on top of a scholarship:
 *   the scholarship is the larger benefit, the credit stays
 *   AVAILABLE for a later non-scholarship upgrade. Maths stays
 *   honest and explainable in one line.
 * - Scholarship = application + readiness + acceptance. An award is
 *   created/accepted by admin (accept-with-scholarship), recorded
 *   as funding; the balance is payable via checkout/instalments.
 * - Limited seats tied to the cohort cap, config in admin
 *   (Cohort.scholarshipSeats + scholarshipOpen). Real count shown;
 *   zero/closed = closed, never fake scarcity.
 * - Everywhere it appears: full tuition AND scholarship price AND
 *   amount saved, side by side. Never the discounted price alone.
 */

import { getDSSProduct, splitIntoInstalments } from './products';
import { normalizeLearnerEmail } from './tuition-plan';

export const SCHOLARSHIP_PERCENT = 50;
/**
 * First-cohort scholarship payable, LOCKED at the rate advertised
 * when the drive opened (11 Dec 2026), even though full tuition rose
 * on 15 Dec 2026 when mentors/projects/career/interview prep were
 * built in (Emmanuel: grandfather current scholarship/applicants).
 * Sprint/routes pay ₦50,000; Both Routes pay ₦75,000. Copy must show
 * full tuition / locked payable / amount saved — never claim this
 * is 50% of the new tuition.
 */
export const SCHOLARSHIP_LOCKED_PAYABLE_NGN: Record<string, number> = {
  'dss-career-sprint': 50000,
  'dss-setters-route': 50000,
  'dss-closers-route': 50000,
  'dss-both-routes': 75000,
};
/** Programmes the first-cohort scholarship covers. */
export const SCHOLARSHIP_ELIGIBLE_SLUGS = [
  'dss-career-sprint',
  'dss-setters-route',
  'dss-closers-route',
  'dss-both-routes',
];

export function scholarshipEligible(productSlug: string): boolean {
  return SCHOLARSHIP_ELIGIBLE_SLUGS.includes(productSlug);
}

export interface ScholarshipPrice {
  productSlug: string;
  title: string;
  fullTuitionNGN: number;
  scholarshipPayableNGN: number;
  savedNGN: number;
  percent: number;
  /** e.g. "Full tuition ₦100,000 · With 50% scholarship you pay ₦50,000 · You save ₦50,000" */
  line: string;
  instalments2NGN: number[];
  instalments3NGN: number[] | null;
}

const ngn = (n: number) => `₦${n.toLocaleString('en-NG')}`;

/** Full/scholarship/saved for a programme, or null when ineligible. */
export function scholarshipPriceFor(productSlug: string): ScholarshipPrice | null {
  if (!scholarshipEligible(productSlug)) return null;
  const product = getDSSProduct(productSlug);
  if (!product) return null;
  const full = product.priceNGN;
  const payable = SCHOLARSHIP_LOCKED_PAYABLE_NGN[productSlug] ?? Math.round(full * (1 - SCHOLARSHIP_PERCENT / 100));
  const saved = full - payable;
  return {
    productSlug,
    title: product.title,
    fullTuitionNGN: full,
    scholarshipPayableNGN: payable,
    savedNGN: saved,
    percent: Math.round((saved / full) * 100),
    line: `Full tuition ${ngn(full)} · First-cohort scholarship (locked rate): you pay ${ngn(payable)} · You save ${ngn(saved)}`,
    instalments2NGN: splitIntoInstalments(payable * 100, 2).map((k) => k / 100),
    instalments3NGN: product.instalmentOptions.includes(3)
      ? splitIntoInstalments(payable * 100, 3).map((k) => k / 100)
      : null,
  };
}

export function allScholarshipPrices(): ScholarshipPrice[] {
  return SCHOLARSHIP_ELIGIBLE_SLUGS
    .map((s) => scholarshipPriceFor(s))
    .filter((p): p is ScholarshipPrice => Boolean(p));
}

/* ---------------- Seat state (honest, config-driven) ---------------- */

export interface ScholarshipSeatState {
  open: boolean;
  totalSeats: number;
  awarded: number;
  remaining: number;
  state: 'OPEN' | 'FULL' | 'CLOSED';
  message: string;
}

export function scholarshipSeatState(input: {
  open: boolean;
  totalSeats: number;
  awarded: number;
}): ScholarshipSeatState {
  const totalSeats = Math.max(0, Math.floor(input.totalSeats || 0));
  const awarded = Math.max(0, Math.floor(input.awarded || 0));
  const remaining = Math.max(0, totalSeats - awarded);
  if (!input.open || totalSeats === 0) {
    return {
      open: false, totalSeats, awarded, remaining: 0, state: 'CLOSED',
      message: 'Scholarship applications for this cohort are closed. You can still apply for the cohort at the published tuition, or join the free masterclass to start.',
    };
  }
  if (remaining === 0) {
    return {
      open: false, totalSeats, awarded, remaining: 0, state: 'FULL',
      message: `All ${totalSeats} scholarship seats for the first cohort have been awarded. You can still apply for the cohort at the published tuition.`,
    };
  }
  return {
    open: true, totalSeats, awarded, remaining, state: 'OPEN',
    message: `${remaining} of ${totalSeats} scholarship seats remain for the first cohort. Applying is free — scholarship is awarded on application, readiness and acceptance.`,
  };
}

/* ---------------- Award lifecycle (DB) ----------------
 * OFFERED → ACCEPTED (admin accept-with-scholarship; seat consumed)
 * ACCEPTED → RESERVED (checkout deducted it, awaiting payment)
 * RESERVED → REDEEMED (webhook verified payment) / back to ACCEPTED
 * on terminal payment failure. One live award per learner+programme.
 */

export type ScholarshipDb = {
  dssScholarshipAward: {
    findFirst: (args: any) => Promise<any>;
    findUnique: (args: any) => Promise<any>;
    create: (args: any) => Promise<any>;
    update: (args: any) => Promise<any>;
    updateMany: (args: any) => Promise<any>;
    count: (args: any) => Promise<number>;
  };
  cohort: { findFirst: (args: any) => Promise<any> };
};

const LIVE_STATUSES = ['OFFERED', 'ACCEPTED', 'RESERVED', 'REDEEMED'];
const SEAT_CONSUMING = ['ACCEPTED', 'RESERVED', 'REDEEMED'];

/** Current drive config + honest seat state. Failure-isolated. */
export async function getScholarshipDriveState(db: ScholarshipDb & any): Promise<{
  cohort: any | null;
  seats: ScholarshipSeatState;
}> {
  try {
    const cohort = await db.cohort.findFirst({
      where: { status: { in: ['OPEN', 'RUNNING'] } },
      orderBy: { startDate: 'asc' },
    });
    if (!cohort) {
      return { cohort: null, seats: scholarshipSeatState({ open: false, totalSeats: 0, awarded: 0 }) };
    }
    const awarded = await db.dssScholarshipAward.count({
      where: { cohortId: cohort.id, status: { in: SEAT_CONSUMING } },
    }).catch(() => 0);
    return {
      cohort,
      seats: scholarshipSeatState({
        open: Boolean(cohort.scholarshipOpen),
        totalSeats: cohort.scholarshipSeats ?? 0,
        awarded,
      }),
    };
  } catch {
    // Pre-migration / DB hiccup: closed and honest, never a crash.
    return { cohort: null, seats: scholarshipSeatState({ open: false, totalSeats: 0, awarded: 0 }) };
  }
}

/**
 * Admin accepts an applicant with a 50% scholarship. Refuses when
 * the drive is closed/full or the programme is ineligible — plain
 * reason returned, never a silent over-award. Idempotent per
 * learner+programme: re-accepting returns the existing award.
 */
export async function awardScholarship(
  db: ScholarshipDb & any,
  input: { learnerEmail: string; learnerName?: string | null; productSlug: string; decidedBy?: string | null },
): Promise<{ ok: true; award: any; alreadyExisted: boolean } | { ok: false; error: string }> {
  const email = normalizeLearnerEmail(input.learnerEmail);
  if (!email) return { ok: false, error: 'A valid learner email is needed to award a scholarship.' };
  const price = scholarshipPriceFor(input.productSlug);
  if (!price) return { ok: false, error: 'The 50% scholarship covers the Career Sprint and Flagship routes, not this programme.' };

  const existing = await db.dssScholarshipAward.findFirst({
    where: { learnerEmail: email, productSlug: input.productSlug, status: { in: LIVE_STATUSES } },
    orderBy: { createdAt: 'asc' },
  }).catch(() => null);
  if (existing) {
    if (existing.status === 'OFFERED') {
      const accepted = await db.dssScholarshipAward.update({
        where: { id: existing.id },
        data: { status: 'ACCEPTED', decidedBy: input.decidedBy || existing.decidedBy || null },
      });
      return { ok: true, award: accepted, alreadyExisted: true };
    }
    return { ok: true, award: existing, alreadyExisted: true };
  }

  const { cohort, seats } = await getScholarshipDriveState(db);
  if (!seats.open) return { ok: false, error: seats.message };

  const award = await db.dssScholarshipAward.create({
    data: {
      organizationId: cohort?.organizationId || null,
      cohortId: cohort?.id || null,
      learnerEmail: email,
      learnerName: input.learnerName || null,
      productSlug: input.productSlug,
      percent: SCHOLARSHIP_PERCENT,
      fullTuitionNGN: price.fullTuitionNGN,
      payableNGN: price.scholarshipPayableNGN,
      status: 'ACCEPTED',
      decidedBy: input.decidedBy || null,
    },
  });
  return { ok: true, award, alreadyExisted: false };
}

/** The learner's accepted award for a programme, if any. */
export async function acceptedScholarship(db: ScholarshipDb, email: string, productSlug: string) {
  const clean = normalizeLearnerEmail(email);
  if (!clean || !scholarshipEligible(productSlug)) return null;
  return db.dssScholarshipAward.findFirst({
    where: { learnerEmail: clean, productSlug, status: 'ACCEPTED' },
    orderBy: { createdAt: 'asc' },
  }).catch(() => null);
}

/**
 * Reserves an accepted award against a checkout order so it cannot
 * be spent twice. Conditional update is the concurrency guard.
 */
export async function reserveScholarship(
  db: ScholarshipDb,
  input: { learnerEmail: string; productSlug: string; orderReference: string },
) {
  const award = await acceptedScholarship(db, input.learnerEmail, input.productSlug);
  if (!award) return null;
  const updated = await db.dssScholarshipAward.updateMany({
    where: { id: award.id, status: 'ACCEPTED' },
    data: { status: 'RESERVED', orderReference: input.orderReference },
  });
  if (!updated || updated.count !== 1) return null;
  return { ...award, status: 'RESERVED', orderReference: input.orderReference };
}

/** Marks a reserved award redeemed after verified payment. Idempotent. */
export async function confirmScholarship(db: ScholarshipDb, input: { orderReference: string }) {
  const award = await db.dssScholarshipAward.findUnique({
    where: { orderReference: input.orderReference },
  }).catch(() => null);
  if (!award || award.status !== 'RESERVED') return award;
  return db.dssScholarshipAward.update({
    where: { id: award.id },
    data: { status: 'REDEEMED', redeemedAt: new Date() },
  });
}

/** Releases a reservation after terminal payment failure. */
export async function releaseScholarship(db: ScholarshipDb, input: { orderReference: string }) {
  const award = await db.dssScholarshipAward.findUnique({
    where: { orderReference: input.orderReference },
  }).catch(() => null);
  if (!award || award.status !== 'RESERVED') return award;
  return db.dssScholarshipAward.update({
    where: { id: award.id },
    data: { status: 'ACCEPTED', orderReference: null },
  });
}

/* ---------------- Drive email sequence ----------------
 * For enquiries/signups/masterclass list who have not enrolled.
 * Steps by days since first enquiry; dedupe key per learner+step;
 * stops on enrolment or opt-out (checked by the runner). The
 * "last call" step only fires when a real application deadline
 * exists on the cohort and is within 3 days — never fake urgency.
 */

export type ScholarshipEmailStep = 'ANNOUNCE' | 'VALUE' | 'OBJECTION' | 'SEATS' | 'LAST_CALL';

export const SCHOLARSHIP_EMAIL_STEPS: Array<{
  step: ScholarshipEmailStep; templateId: string; afterDays: number;
}> = [
  { step: 'ANNOUNCE', templateId: 'DSS-22', afterDays: 0 },
  { step: 'VALUE', templateId: 'DSS-23', afterDays: 2 },
  { step: 'OBJECTION', templateId: 'DSS-24', afterDays: 5 },
  { step: 'SEATS', templateId: 'DSS-25', afterDays: 9 },
];

/** Which step is due for an enquiry of this age (latest due, one per run). */
export function scholarshipStepDue(enquiryCreatedAt: Date, now = new Date()): ScholarshipEmailStep | null {
  const ageDays = (now.getTime() - enquiryCreatedAt.getTime()) / 86400000;
  let due: ScholarshipEmailStep | null = null;
  for (const s of SCHOLARSHIP_EMAIL_STEPS) {
    if (ageDays >= s.afterDays) due = s.step;
  }
  return due;
}

export function scholarshipTemplateFor(step: ScholarshipEmailStep): string {
  if (step === 'LAST_CALL') return 'DSS-25';
  return SCHOLARSHIP_EMAIL_STEPS.find((s) => s.step === step)!.templateId;
}
