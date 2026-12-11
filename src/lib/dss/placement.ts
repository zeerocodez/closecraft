/**
 * DSS Stage 5 — Live Practice & Placement (11 Dec 2026).
 *
 * Stage 5 is included for certified Flagship graduates; certified
 * Sprint graduates are eligible for the talent pool. A placement is a
 * 2–4 week paid externship with a placement employer. The employer
 * pays the student directly — CloseCraft never holds or routes that
 * money; this service only records the placement and its terms.
 *
 * Eligibility is hard-gated here, in the service layer, never in the
 * UI alone: only a student with proof of certification may enter the
 * talent pool or be placed. Proof is either an ACTIVE
 * VerifiableCredential with verifiedScore >= 12 (of 16), or a PASSED
 * CertificationAttempt. An uncertified student cannot be placed even
 * through the API.
 *
 * Plain-language rule (Emmanuel, 11 Dec 2026): users are complete
 * newbies. Every state this service returns for a student says the
 * next step, what to expect, and whose move it is — no jargon.
 */

export class PlacementError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'PlacementError';
    this.code = code;
  }
}

export const CERTIFICATION_PASS_MARK = 12; // of 16, 8-criterion rubric
export const PLACEMENT_ROLES = ['SETTER', 'CLOSER'] as const;
export const EMPLOYER_TYPES = ['CLOSECRAFT_CLIENT', 'EXTERNAL'] as const;
export const EMPLOYER_STATUSES = ['ACTIVE', 'PAUSED', 'ARCHIVED'] as const;
export const PLACEMENT_STATUSES = ['PROPOSED', 'ACTIVE', 'COMPLETED', 'ENDED_EARLY'] as const;

/** Allowed placement status moves. Terminal states never move again. */
export const PLACEMENT_TRANSITIONS: Record<string, string[]> = {
  PROPOSED: ['ACTIVE', 'ENDED_EARLY'],
  ACTIVE: ['COMPLETED', 'ENDED_EARLY'],
  COMPLETED: [],
  ENDED_EARLY: [],
};

export type PlacementDb = {
  studentProfile: {
    findUnique: (args: any) => Promise<any>;
    findMany: (args: any) => Promise<any[]>;
    findFirst: (args: any) => Promise<any>;
  };
  verifiableCredential: { findMany: (args: any) => Promise<any[]> };
  certificationAttempt: { findMany: (args: any) => Promise<any[]> };
  placementEmployer: {
    findUnique: (args: any) => Promise<any>;
    findMany: (args: any) => Promise<any[]>;
    create: (args: any) => Promise<any>;
    update: (args: any) => Promise<any>;
  };
  placement: {
    findUnique: (args: any) => Promise<any>;
    findMany: (args: any) => Promise<any[]>;
    findFirst: (args: any) => Promise<any>;
    create: (args: any) => Promise<any>;
    update: (args: any) => Promise<any>;
  };
  auditLog?: { create: (args: any) => Promise<any> };
};

export interface CertificationState {
  certified: boolean;
  /** Rubric score of 16 when known (from the credential), else null. */
  score: number | null;
  source: 'credential' | 'attempt' | null;
}

/**
 * Proof of certification for one student profile. Either proof counts:
 * an ACTIVE verifiable credential at/above the pass mark, or a PASSED
 * certification attempt. The score comes from the credential.
 */
export async function getCertificationState(
  db: PlacementDb,
  student: { id: string; userId: string },
): Promise<CertificationState> {
  const credentials = await db.verifiableCredential.findMany({
    where: { userId: student.userId, status: 'ACTIVE' },
  });
  const passing = (credentials || [])
    .filter((c: any) => typeof c.verifiedScore === 'number' && c.verifiedScore >= CERTIFICATION_PASS_MARK)
    .sort((a: any, b: any) => b.verifiedScore - a.verifiedScore)[0];
  if (passing) {
    return { certified: true, score: passing.verifiedScore, source: 'credential' };
  }
  const attempts = await db.certificationAttempt.findMany({
    where: { studentId: student.id, status: 'PASSED' },
  });
  if ((attempts || []).length > 0) {
    return { certified: true, score: null, source: 'attempt' };
  }
  return { certified: false, score: null, source: null };
}

async function audit(
  db: PlacementDb,
  actorId: string | null,
  action: string,
  resourceId: string,
  metadata: Record<string, unknown>,
) {
  if (!db.auditLog) return;
  try {
    await db.auditLog.create({
      data: {
        actorId,
        actorType: 'USER',
        action,
        resourceType: 'Placement',
        resourceId,
        metadata: JSON.stringify(metadata),
      },
    });
  } catch {
    // Audit must never block the placement itself.
  }
}

function clean(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export interface EmployerInput {
  name?: unknown;
  contactName?: unknown;
  contactEmail?: unknown;
  contactPhone?: unknown;
  type?: unknown;
  rolesNeeded?: unknown;
  status?: unknown;
  notes?: unknown;
}

function validateEmployer(input: EmployerInput, partial: boolean) {
  const data: Record<string, unknown> = {};
  const name = clean(input.name);
  if (!partial && !name) {
    throw new PlacementError('EMPLOYER_NAME_REQUIRED', 'Give the employer a name — the business name students will see.');
  }
  if (name) data.name = name;
  for (const field of ['contactName', 'contactEmail', 'contactPhone', 'notes'] as const) {
    if (input[field] !== undefined) data[field] = clean(input[field]);
  }
  if (input.type !== undefined) {
    if (!EMPLOYER_TYPES.includes(input.type as any)) {
      throw new PlacementError('EMPLOYER_TYPE_INVALID', 'Employer type must be a CloseCraft client or an external business.');
    }
    data.type = input.type;
  }
  if (input.rolesNeeded !== undefined) {
    if (!['SETTER', 'CLOSER', 'BOTH'].includes(input.rolesNeeded as string)) {
      throw new PlacementError('EMPLOYER_ROLES_INVALID', 'Roles needed must be setter, closer, or both.');
    }
    data.rolesNeeded = input.rolesNeeded;
  }
  if (input.status !== undefined) {
    if (!EMPLOYER_STATUSES.includes(input.status as any)) {
      throw new PlacementError('EMPLOYER_STATUS_INVALID', 'Employer status must be active, paused, or archived.');
    }
    data.status = input.status;
  }
  return data;
}

export async function createEmployer(
  db: PlacementDb,
  input: { organizationId: string; actorUserId?: string | null } & EmployerInput,
) {
  const data = validateEmployer(input, false);
  const employer = await db.placementEmployer.create({
    data: { ...data, organizationId: input.organizationId },
  });
  await audit(db, input.actorUserId ?? null, 'DSS_PLACEMENT_EMPLOYER_CREATED', employer.id, {
    name: employer.name,
  });
  return employer;
}

export async function updateEmployer(
  db: PlacementDb,
  input: { organizationId: string; employerId: string; actorUserId?: string | null } & EmployerInput,
) {
  const existing = await db.placementEmployer.findUnique({ where: { id: input.employerId } });
  if (!existing || existing.organizationId !== input.organizationId) {
    throw new PlacementError('EMPLOYER_NOT_FOUND', 'That employer was not found in your organisation.');
  }
  const data = validateEmployer(input, true);
  const employer = await db.placementEmployer.update({
    where: { id: input.employerId },
    data,
  });
  await audit(db, input.actorUserId ?? null, 'DSS_PLACEMENT_EMPLOYER_UPDATED', employer.id, { ...data });
  return employer;
}

/**
 * The talent pool: certified students in the organisation, and only
 * certified students. Each entry carries what an employer match needs:
 * name, track (setter/closer), rubric score when known, portfolio
 * count, and whether they already have a live placement.
 */
export async function listTalentPool(db: PlacementDb, organizationId: string) {
  const students = await db.studentProfile.findMany({
    where: { organizationId },
    include: {
      user: { select: { id: true, name: true, email: true } },
      portfolio: { select: { id: true, title: true, url: true } },
      placements: {
        where: { status: { in: ['PROPOSED', 'ACTIVE'] } },
        orderBy: { createdAt: 'desc' },
      },
    },
  });
  const pool = [];
  for (const student of students || []) {
    const certification = await getCertificationState(db, student);
    if (!certification.certified) continue;
    const live = (student.placements || [])[0] || null;
    pool.push({
      studentId: student.id,
      name: student.user?.name || 'Unnamed student',
      email: student.user?.email || null,
      track: student.track || null,
      score: certification.score,
      portfolioCount: (student.portfolio || []).length,
      livePlacement: live
        ? { id: live.id, status: live.status, role: live.role, employerId: live.employerId }
        : null,
    });
  }
  return pool;
}

export interface CreatePlacementInput {
  organizationId: string;
  actorUserId?: string | null;
  studentId: string;
  employerId: string;
  role: unknown;
  startDate?: unknown;
  endDate?: unknown;
  payAmount?: unknown;
  payCurrency?: unknown;
  payNote?: unknown;
  notes?: unknown;
}

function parseDate(value: unknown, field: string): Date | null {
  if (value === undefined || value === null || value === '') return null;
  const date = value instanceof Date ? value : new Date(value as string);
  if (Number.isNaN(date.getTime())) {
    throw new PlacementError('PLACEMENT_DATE_INVALID', `The ${field} date does not look like a real date.`);
  }
  return date;
}

export async function createPlacement(db: PlacementDb, input: CreatePlacementInput) {
  if (!PLACEMENT_ROLES.includes(input.role as any)) {
    throw new PlacementError('PLACEMENT_ROLE_INVALID', 'Choose the role: setter (books appointments) or closer (runs sales calls).');
  }
  const employer = await db.placementEmployer.findUnique({ where: { id: input.employerId } });
  if (!employer || employer.organizationId !== input.organizationId) {
    throw new PlacementError('EMPLOYER_NOT_FOUND', 'That employer was not found in your organisation.');
  }
  if (employer.status !== 'ACTIVE') {
    throw new PlacementError('EMPLOYER_NOT_ACTIVE', `${employer.name} is not active for placements right now. Set the employer to active first.`);
  }
  const student = await db.studentProfile.findUnique({ where: { id: input.studentId } });
  if (!student || student.organizationId !== input.organizationId) {
    throw new PlacementError('STUDENT_NOT_FOUND', 'That student was not found in your organisation.');
  }
  // The hard gate: certification first, always.
  const certification = await getCertificationState(db, student);
  if (!certification.certified) {
    throw new PlacementError(
      'STUDENT_NOT_CERTIFIED',
      'This student has not passed certification yet (pass mark 12 of 16), so they cannot be placed. Certification comes first — that is what makes the placement mean something to the employer.',
    );
  }
  const live = await db.placement.findFirst({
    where: { studentId: student.id, status: { in: ['PROPOSED', 'ACTIVE'] } },
  });
  if (live) {
    throw new PlacementError(
      'STUDENT_ALREADY_PLACED',
      'This student already has a placement proposed or running. Finish or end that one before creating another.',
    );
  }
  const startDate = parseDate(input.startDate, 'start');
  const endDate = parseDate(input.endDate, 'end');
  if (startDate && endDate && endDate < startDate) {
    throw new PlacementError('PLACEMENT_DATES_INVALID', 'The end date is before the start date. A placement usually runs 2 to 4 weeks.');
  }
  let payAmount: number | null = null;
  if (input.payAmount !== undefined && input.payAmount !== null && input.payAmount !== '') {
    payAmount = Number(input.payAmount);
    if (!Number.isFinite(payAmount) || payAmount < 0) {
      throw new PlacementError('PLACEMENT_PAY_INVALID', 'Pay amount must be a number, or left blank if not agreed yet.');
    }
  }
  const placement = await db.placement.create({
    data: {
      organizationId: input.organizationId,
      studentId: student.id,
      employerId: employer.id,
      role: input.role,
      status: 'PROPOSED',
      startDate,
      endDate,
      payAmount,
      payCurrency: clean(input.payCurrency) || 'NGN',
      payNote: clean(input.payNote),
      notes: clean(input.notes),
      createdById: input.actorUserId ?? null,
    },
  });
  await audit(db, input.actorUserId ?? null, 'DSS_PLACEMENT_CREATED', placement.id, {
    studentId: student.id,
    employerId: employer.id,
    role: input.role,
    score: certification.score,
  });
  return placement;
}

export async function updatePlacementStatus(
  db: PlacementDb,
  input: {
    organizationId: string;
    placementId: string;
    status: unknown;
    actorUserId?: string | null;
    startDate?: unknown;
    endDate?: unknown;
  },
) {
  if (!PLACEMENT_STATUSES.includes(input.status as any)) {
    throw new PlacementError('PLACEMENT_STATUS_INVALID', 'Placement status must be proposed, active, completed, or ended early.');
  }
  const existing = await db.placement.findUnique({ where: { id: input.placementId } });
  if (!existing || existing.organizationId !== input.organizationId) {
    throw new PlacementError('PLACEMENT_NOT_FOUND', 'That placement was not found in your organisation.');
  }
  const allowed = PLACEMENT_TRANSITIONS[existing.status] || [];
  if (existing.status !== input.status && !allowed.includes(input.status as string)) {
    throw new PlacementError(
      'PLACEMENT_TRANSITION_INVALID',
      `A placement that is ${String(existing.status).toLowerCase().replace('_', ' ')} cannot move to ${String(input.status).toLowerCase().replace('_', ' ')}.`,
    );
  }
  const data: Record<string, unknown> = { status: input.status };
  const startDate = parseDate(input.startDate, 'start');
  const endDate = parseDate(input.endDate, 'end');
  if (startDate) data.startDate = startDate;
  if (endDate) data.endDate = endDate;
  if (input.status === 'ACTIVE' && !existing.startDate && !data.startDate) {
    data.startDate = new Date();
  }
  if (
    (input.status === 'COMPLETED' || input.status === 'ENDED_EARLY') &&
    !existing.endDate &&
    !data.endDate
  ) {
    data.endDate = new Date();
  }
  const placement = await db.placement.update({ where: { id: input.placementId }, data });
  await audit(db, input.actorUserId ?? null, 'DSS_PLACEMENT_STATUS_CHANGED', placement.id, {
    from: existing.status,
    to: input.status,
  });
  return placement;
}

/** Everything the admin placement board shows, in one read. */
export async function getPlacementBoard(db: PlacementDb, organizationId: string) {
  const [employers, placements, pool] = await Promise.all([
    db.placementEmployer.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
    }),
    db.placement.findMany({
      where: { organizationId },
      include: {
        student: { include: { user: { select: { name: true, email: true } } } },
        employer: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    listTalentPool(db, organizationId),
  ]);
  return { employers: employers || [], placements: placements || [], pool };
}

export type StudentPlacementStage =
  | 'NOT_CERTIFIED'
  | 'IN_POOL'
  | 'PROPOSED'
  | 'ACTIVE'
  | 'COMPLETED'
  | 'ENDED_EARLY';

/**
 * What a student sees on their placement page: where they stand, the
 * one next step, what to expect, and whose move it is. Written for a
 * complete newbie — every term explained, no dead ends.
 */
export async function getStudentPlacementView(db: PlacementDb, userId: string) {
  const student = await db.studentProfile.findFirst({
    where: { userId },
    include: { user: { select: { name: true, email: true } } },
  });
  if (!student) {
    return {
      stage: 'NOT_CERTIFIED' as StudentPlacementStage,
      certified: false,
      score: null,
      placement: null,
      headline: 'Your work placement comes after certification',
      nextStep: 'Start your lessons',
      nextStepHref: '/dss/courses',
      whatToExpect:
        'Stage 5 is live practice with a real business for 2 to 4 weeks, and the business pays you directly. It opens after you pass certification. First, work through your lessons.',
      whoseMove: 'Your move: start learning.',
    };
  }
  const certification = await getCertificationState(db, student);
  // Resilient until the Stage 5 migration is applied in production:
  // a missing Placement table reads as "no placements yet", never a
  // crashed student page.
  let placements: any[] = [];
  try {
    placements = await db.placement.findMany({
      where: { studentId: student.id },
      include: { employer: { select: { id: true, name: true, contactName: true } } },
      orderBy: { createdAt: 'desc' },
    });
  } catch {
    placements = [];
  }
  const latest = (placements || [])[0] || null;
  const live = (placements || []).find((p: any) => p.status === 'PROPOSED' || p.status === 'ACTIVE') || null;
  const placement = live || latest;

  if (!certification.certified) {
    return {
      stage: 'NOT_CERTIFIED' as StudentPlacementStage,
      certified: false,
      score: null,
      placement: null,
      headline: 'One gate left before work placement: certification',
      nextStep: 'Keep learning, then take your final assessment',
      nextStepHref: '/dss/examinations',
      whatToExpect:
        'Certification is a scored practice sales call. You need 12 of 16 to pass. Passing puts you in the talent pool — the list of certified graduates businesses choose from for paid live practice (2 to 4 weeks, paid by the business directly).',
      whoseMove: 'Your move: finish your lessons and pass the assessment.',
    };
  }

  if (!placement) {
    return {
      stage: 'IN_POOL' as StudentPlacementStage,
      certified: true,
      score: certification.score,
      placement: null,
      headline: 'You are certified and in the talent pool',
      nextStep: 'Keep practising while we match you',
      nextStepHref: '/dss/roleplay',
      whatToExpect:
        'The DSS team matches certified graduates with businesses that need a setter (books appointments) or a closer (runs sales calls). When a business is ready for you, your placement will appear here with the business name, dates, and pay. Placement depends on a business being available — it is not guaranteed, and there is nothing you need to pay.',
      whoseMove: 'Our move: we match you. Your move: stay sharp in the Practice Studio.',
    };
  }

  const employerName = placement.employer?.name || 'a business';
  const roleWord = placement.role === 'CLOSER' ? 'closer (running sales calls)' : 'setter (booking appointments)';
  const payLine =
    placement.payAmount != null
      ? ` Agreed pay: ${placement.payCurrency} ${Number(placement.payAmount).toLocaleString()}, paid to you directly by ${employerName}.`
      : ` Pay is agreed with ${employerName} and paid to you directly by them.`;

  if (placement.status === 'PROPOSED') {
    return {
      stage: 'PROPOSED' as StudentPlacementStage,
      certified: true,
      score: certification.score,
      placement,
      headline: `A placement is being arranged for you at ${employerName}`,
      nextStep: 'Watch this page — we confirm the start date with the business',
      nextStepHref: '/dss/placement',
      whatToExpect: `Role: ${roleWord}, for 2 to 4 weeks of live practice.${payLine} Nothing is final until the status here changes to active.`,
      whoseMove: 'Our move: confirm dates with the business. You do not need to do anything yet.',
    };
  }
  if (placement.status === 'ACTIVE') {
    return {
      stage: 'ACTIVE' as StudentPlacementStage,
      certified: true,
      score: certification.score,
      placement,
      headline: `You are on live practice at ${employerName}`,
      nextStep: 'Show up, do the work, keep your records clean',
      nextStepHref: '/dss/placement',
      whatToExpect: `Role: ${roleWord}.${payLine} When the placement ends, it is marked completed here and becomes proof of real work for your next application.`,
      whoseMove: 'Your move: deliver. Our move: check in on how it is going.',
    };
  }
  if (placement.status === 'COMPLETED') {
    return {
      stage: 'COMPLETED' as StudentPlacementStage,
      certified: true,
      score: certification.score,
      placement,
      headline: `Placement completed at ${employerName} — well done`,
      nextStep: 'Use this as proof when you apply for remote sales roles',
      nextStepHref: '/dss/certificates',
      whatToExpect:
        'You now have certification plus real work with a real business. That combination is what employers ask for. Keep your certificate link ready to share.',
      whoseMove: 'Your move: apply with confidence.',
    };
  }
  return {
    stage: 'ENDED_EARLY' as StudentPlacementStage,
    certified: true,
    score: certification.score,
    placement,
    headline: `Your placement at ${employerName} ended early`,
    nextStep: 'Keep practising — you stay in the talent pool',
    nextStepHref: '/dss/roleplay',
    whatToExpect:
      'Placements sometimes end early for business reasons. You are still certified and still in the talent pool for the next match.',
    whoseMove: 'Our move: match you again when a business is ready.',
  };
}
