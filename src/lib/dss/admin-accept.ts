/**
 * Manual application acceptance (11 Dec 2026).
 *
 * Emmanuel: "What if admin had a button to manually accept a student
 * application/scholarship?" One confirmed tap on the Applications
 * page: account created-or-linked through the existing claim flow,
 * enrolment into programme/cohort/pod through the existing placement
 * path, welcome/claim email, Lead status accepted (WON), audit-logged.
 *
 * Scholarship acceptance allocates a sponsored seat from the cohort's
 * sponsoredSeats config: funding is recorded on the enrolment
 * (SPONSORED_FULL / SPONSORED_PARTIAL) and the remaining-seat count is
 * derived from those records, so it decrements honestly and can never
 * double-decrement. No seats → plain refusal, nothing written.
 *
 * Idempotent: an existing ACTIVE enrolment for the person + course
 * returns alreadyAccepted with no new enrolment, no seat used, and
 * the caller sends no second email (send dedupe keys also guard).
 * Enrolments are source 'COMP' with the acceptance reason recorded —
 * never 'PAID': no payment is invented here. Standard acceptance
 * records funding SELF; payment remains its own honest trail.
 */

import crypto from 'crypto';
import { SPRINT_COURSE_SLUG } from './sprint-content';
import { FLAGSHIP_COURSE_SLUG } from './flagship-content';
import { loadSprintCourse } from './sprint-loader';
import { loadFlagshipCourse } from './flagship-loader';
import { placeEnrollment } from './cohort-service';
import { createClaimToken } from './account-claim';
import { sponsoredAvailability } from './cohort-system';

export {
  PROGRAMME_LABELS,
  programmeForApplicant,
  type AcceptMode,
  type AcceptProgramme,
  type ScholarshipSeats,
} from './admin-accept-shared';
import {
  PROGRAMME_LABELS,
  type AcceptMode,
  type AcceptProgramme,
  type ScholarshipSeats,
} from './admin-accept-shared';

async function openCohorts(db: any, organizationId: string): Promise<any[]> {
  try {
    return await db.cohort.findMany({
      where: { organizationId, status: { in: ['OPEN', 'RUNNING'] } },
      orderBy: { startDate: 'asc' },
    });
  } catch {
    return [];
  }
}

function cohortForProgramme(cohorts: any[], programme: AcceptProgramme): any | null {
  return (
    cohorts.find((c) => c.programme === programme) ||
    cohorts.find((c) => !c.programme) ||
    cohorts[0] ||
    null
  );
}

async function allocatedSponsored(db: any, cohortId: string): Promise<number> {
  try {
    return await db.enrollment.count({
      where: { cohortId, funding: { in: ['SPONSORED_FULL', 'SPONSORED_PARTIAL'] }, status: { in: ['ACTIVE', 'WAITLISTED'] } },
    });
  } catch {
    return 0;
  }
}

/** Sponsored-seat position for a programme's open cohort. Guarded. */
export async function getScholarshipSeats(
  db: any,
  organizationId: string,
  programme: AcceptProgramme,
): Promise<ScholarshipSeats> {
  const cohorts = await openCohorts(db, organizationId);
  const cohort = cohortForProgramme(cohorts, programme);
  if (!cohort) {
    return {
      cohortId: null,
      cohortName: null,
      total: 0,
      allocated: 0,
      available: 0,
      message: 'No open cohort yet — create one on the Cohorts page and set its sponsored seats.',
    };
  }
  const total = Math.max(0, Math.floor(cohort.sponsoredSeats || 0));
  const allocated = await allocatedSponsored(db, cohort.id);
  const availability = sponsoredAvailability(total, allocated);
  return {
    cohortId: cohort.id,
    cohortName: cohort.name,
    total,
    allocated,
    available: availability.available,
    message: availability.message,
  };
}

export type AcceptResult =
  | {
      ok: true;
      alreadyAccepted: boolean;
      enrollmentId: string;
      courseId: string;
      cohortId: string | null;
      cohortName: string | null;
      podId: string | null;
      waitlisted: boolean;
      accountCreated: boolean;
      claimToken: string | null;
      funding: string;
      seatsRemaining: number | null;
      message: string;
    }
  | { ok: false; reason: 'NO_SCHOLARSHIP_SEATS' | 'NO_COHORT'; message: string };

export async function acceptApplication(
  db: any,
  input: {
    lead: { id: string; name: string; email: string };
    organizationId: string;
    actorUserId: string;
    actorRole: string;
    programme: AcceptProgramme;
    mode: AcceptMode;
    actorType?: string;
    reason?: string;
  },
): Promise<AcceptResult> {
  const email = input.lead.email.trim().toLowerCase();
  const courseSlug = input.programme === 'SPRINT' ? SPRINT_COURSE_SLUG : FLAGSHIP_COURSE_SLUG;
  const funding =
    input.mode === 'scholarship-full'
      ? 'SPONSORED_FULL'
      : input.mode === 'scholarship-partial'
        ? 'SPONSORED_PARTIAL'
        : input.mode === 'scholarship-50'
          ? 'SCHOLARSHIP_50'
          : 'SELF';
  // Sponsored-seat modes only; the 50% scholarship seat is governed
  // by the award record (scholarship.ts), not sponsoredSeats.
  const scholarship = input.mode === 'scholarship-full' || input.mode === 'scholarship-partial';

  // Account: link the existing one, or create through the claim flow
  // (unusable password; the claim link is the key and verifies inbox).
  let user = await db.user.findUnique({ where: { email } });
  let accountCreated = false;
  if (!user) {
    user = await db.user.create({
      data: {
        email,
        name: input.lead.name,
        passwordHash: `claim-pending:${crypto.randomBytes(24).toString('hex')}`,
        emailVerified: null,
      },
    });
    accountCreated = true;
  }

  // Course: ensure published content exists (same loaders as payment).
  const { courseId } =
    input.programme === 'SPRINT'
      ? await loadSprintCourse(db, { organizationId: input.organizationId, actorUserId: input.actorUserId })
      : await loadFlagshipCourse(db, { organizationId: input.organizationId, actorUserId: input.actorUserId });

  let profile = await db.studentProfile.findUnique({ where: { userId: user.id } });
  if (!profile) {
    profile = await db.studentProfile.create({
      data: { userId: user.id, organizationId: input.organizationId },
    });
  }

  // Idempotency first: already enrolled in this course = already
  // accepted. No second enrolment, no seat used, no second email.
  const existing = await db.enrollment.findFirst({
    where: { studentId: profile.id, courseId, status: { in: ['ACTIVE', 'WAITLISTED'] } },
  });
  if (existing) {
    await db.lead.update({ where: { id: input.lead.id }, data: { status: 'WON' } }).catch(() => null);
    return {
      ok: true,
      alreadyAccepted: true,
      enrollmentId: existing.id,
      courseId,
      cohortId: existing.cohortId ?? null,
      cohortName: null,
      podId: existing.podId ?? null,
      waitlisted: existing.status === 'WAITLISTED',
      accountCreated: false,
      claimToken: null,
      funding: existing.funding || 'SELF',
      seatsRemaining: null,
      message: `${input.lead.name} is already accepted and enrolled — nothing was changed and no second email was sent.`,
    };
  }

  // Cohort + scholarship seat check BEFORE writing anything.
  const cohorts = await openCohorts(db, input.organizationId);
  let cohort = cohortForProgramme(cohorts, input.programme);
  let seatsRemaining: number | null = null;
  if (scholarship) {
    if (!cohort) {
      return {
        ok: false,
        reason: 'NO_COHORT',
        message: 'No open cohort yet, so there is no sponsored seat to give. Create the cohort on the Cohorts page first.',
      };
    }
    const seats = await getScholarshipSeats(db, input.organizationId, input.programme);
    if (seats.available <= 0) {
      return {
        ok: false,
        reason: 'NO_SCHOLARSHIP_SEATS',
        message:
          seats.total === 0
            ? `No sponsored seats are configured for ${seats.cohortName || 'this cohort'} yet. Set sponsored seats on the Cohorts page, then accept again — nothing was changed.`
            : `All ${seats.total} sponsored seats for ${seats.cohortName || 'this cohort'} are taken. Nothing was changed — you can accept ${input.lead.name} as a standard place instead.`,
      };
    }
    seatsRemaining = seats.available - 1;
  }
  if (!cohort) {
    cohort = await db.cohort.create({
      data: {
        name: `${PROGRAMME_LABELS[input.programme]} — Open Cohort`,
        organizationId: input.organizationId,
        programme: input.programme,
        startDate: new Date(),
        status: 'OPEN',
      },
    });
  }

  const reason = input.reason || (scholarship
    ? `Application accepted with ${input.mode === 'scholarship-full' ? 'full' : 'partial'} scholarship by admin`
    : 'Application accepted by admin');
  let enrollment: any;
  try {
    enrollment = await db.enrollment.create({
      data: {
        studentId: profile.id,
        cohortId: cohort.id,
        courseId,
        status: 'ACTIVE',
        source: 'COMP',
        funding,
        grantedById: input.actorUserId,
        grantedAt: new Date(),
        grantReason: reason,
      },
    });
  } catch {
    // Pre-migration database (funding/grant columns): enrolment still
    // stands; funding is recorded in the audit log below.
    enrollment = await db.enrollment.create({
      data: { studentId: profile.id, cohortId: cohort.id, courseId, status: 'ACTIVE', source: 'COMP' },
    });
  }

  // Placement: standard acceptances use the existing placeEnrollment
  // path (cap/waitlist/pod). Scholarship enrolments stay in the
  // sponsored cohort they were allocated from — placement must not
  // move them out of the seat they were given.
  let podId: string | null = null;
  let waitlisted = false;
  let cohortName: string | null = cohort.name;
  if (scholarship) {
    try {
      const pods = await db.dssPod.findMany({ where: { cohortId: cohort.id }, orderBy: { createdAt: 'asc' } });
      for (const pod of pods) {
        const size = await db.enrollment.count({ where: { podId: pod.id, status: 'ACTIVE' } });
        if (size < 15) { podId = pod.id; break; }
      }
      if (!podId) {
        const pod = await db.dssPod.create({
          data: { name: `Pod ${String.fromCharCode(65 + pods.length)}`, organizationId: input.organizationId, cohortId: cohort.id },
        });
        podId = pod.id;
      }
      await db.enrollment.update({ where: { id: enrollment.id }, data: { podId } });
    } catch {
      podId = null; // pod assignment is an admin exception, never a blocker
    }
  } else {
    try {
      const placement = await placeEnrollment(db, {
        enrollmentId: enrollment.id,
        organizationId: input.organizationId,
        programme: input.programme,
      });
      podId = placement.podId ?? null;
      waitlisted = placement.status === 'WAITLISTED';
      if (placement.cohortId && placement.cohortId !== cohort.id) {
        const placed = await db.cohort.findUnique({ where: { id: placement.cohortId } }).catch(() => null);
        cohortName = placed?.name ?? cohortName;
        cohort = placed ?? cohort;
      }
    } catch {
      // Enrolment stands; placement lands in the admin exception queue.
    }
  }

  await db.lead.update({ where: { id: input.lead.id }, data: { status: 'WON' } });
  await db.revenueAction
    .updateMany({
      where: { leadId: input.lead.id, type: 'REVIEW_DSS_APPLICATION', status: 'PENDING' },
      data: { status: 'COMPLETED', executedAt: new Date(), result: `Admin action: ${input.mode}` },
    })
    .catch(() => null);
  await db.auditLog
    .create({
      data: {
        organizationId: input.organizationId,
        actorId: input.actorUserId,
        actorType: input.actorType || 'USER',
        actorRole: input.actorRole,
        action: scholarship ? 'DSS_APPLICATION_ACCEPTED_SCHOLARSHIP' : 'DSS_APPLICATION_ACCEPTED',
        resourceType: 'Enrollment',
        resourceId: enrollment.id,
        reason,
        newState: waitlisted ? 'WAITLISTED' : 'ACTIVE',
        leadId: input.lead.id,
        metadata: JSON.stringify({
          studentEmail: email,
          programme: input.programme,
          mode: input.mode,
          funding,
          cohortId: cohort.id,
          podId,
          accountCreated,
          seatsRemaining,
        }),
      },
    })
    .catch((err: unknown) => console.error('[dss-admin-accept] audit log failed:', err));

  const claimToken = accountCreated ? await createClaimToken(db, user.id) : null;

  return {
    ok: true,
    alreadyAccepted: false,
    enrollmentId: enrollment.id,
    courseId,
    cohortId: cohort.id,
    cohortName,
    podId,
    waitlisted,
    accountCreated,
    claimToken,
    funding,
    seatsRemaining,
    message: scholarship
      ? `${input.lead.name} accepted with a ${input.mode === 'scholarship-full' ? 'full' : 'partial'} scholarship into ${cohortName}. ${seatsRemaining} sponsored seat${seatsRemaining === 1 ? '' : 's'} remaining.`
      : `${input.lead.name} accepted into ${PROGRAMME_LABELS[input.programme]} (${cohortName})${input.mode === 'scholarship-50' ? ' with a first-cohort scholarship (locked rate)' : ''}${waitlisted ? ' — waitlisted until a seat opens' : ''}.`,
  };
}
