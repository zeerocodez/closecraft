/**
 * DSS admin bird's-eye overview (11 Dec 2026).
 *
 * Emmanuel's commission: "Upgrade the admin dashboard cards... Birds eye
 * view like Eduvistar". One overview surface: people, money and activity
 * totals read from stored records, one dominant next action, and every
 * card tapping through to the page where the work happens.
 *
 * Honesty rules: real data only, zero shows zero, every number traces to
 * a stored record. Where a fact is not stored (e.g. instalment due
 * dates), the card says what IS known instead of inventing a label.
 *
 * The database client is injected (structural type) so the aggregate
 * logic is unit-testable with an in-memory fake, matching the other DSS
 * services.
 */

import { SPRINT_COURSE_SLUG } from './sprint-content';
import { FLAGSHIP_COURSE_SLUG } from './flagship-content';
import { listDssApplications, type WaitingPerson } from './admin-applications';
import {
  funnelSteps,
  scoreBuckets,
  weeklyTrend,
  type FunnelStep,
  type ScoreBucket,
  type WeeklyTrendPoint,
} from './admin-charts';

/* ------------------------------------------------------------------ */
/* Africa/Lagos periods (UTC+1, no daylight saving)                    */
/* ------------------------------------------------------------------ */

const LAGOS_OFFSET_MS = 60 * 60 * 1000;

export type LagosPeriods = {
  todayStart: Date;
  weekStart: Date; // Monday 00:00 Lagos
  monthStart: Date;
};

/** Start-of-today / week (Mon) / month in Africa/Lagos, as UTC instants. */
export function lagosPeriods(now: Date = new Date()): LagosPeriods {
  const lagos = new Date(now.getTime() + LAGOS_OFFSET_MS);
  const y = lagos.getUTCFullYear();
  const m = lagos.getUTCMonth();
  const d = lagos.getUTCDate();
  const todayStart = new Date(Date.UTC(y, m, d) - LAGOS_OFFSET_MS);
  const dow = lagos.getUTCDay(); // 0 Sun .. 6 Sat, in Lagos wall time
  const daysSinceMonday = (dow + 6) % 7;
  const weekStart = new Date(todayStart.getTime() - daysSinceMonday * 24 * 60 * 60 * 1000);
  const monthStart = new Date(Date.UTC(y, m, 1) - LAGOS_OFFSET_MS);
  return { todayStart, weekStart, monthStart };
}

/* ------------------------------------------------------------------ */
/* Money                                                               */
/* ------------------------------------------------------------------ */

export function formatNairaKobo(kobo: number): string {
  const naira = Math.round(kobo / 100);
  return `₦${naira.toLocaleString('en-NG')}`;
}

export type TuitionPlanRow = {
  status: string;
  totalPayableKobo: number;
  instalment1Kobo: number;
  instalment2Kobo: number;
  instalmentCount: number;
  instalment3Kobo: number | null;
  firstPaidAt: Date | null;
  secondPaidAt: Date | null;
  settledAt: Date | null;
};

/** Kobo actually collected on one plan, from its recorded payment stamps. */
export function planCollectedKobo(plan: TuitionPlanRow): number {
  if (plan.status === 'SETTLED' || plan.settledAt) return plan.totalPayableKobo;
  let collected = 0;
  if (plan.firstPaidAt) collected += plan.instalment1Kobo;
  if (plan.secondPaidAt) collected += plan.instalment2Kobo;
  return Math.min(collected, plan.totalPayableKobo);
}

export function planOutstandingKobo(plan: TuitionPlanRow): number {
  if (plan.status !== 'ACTIVE_BALANCE_OUTSTANDING') return 0;
  return Math.max(0, plan.totalPayableKobo - planCollectedKobo(plan));
}

/* ------------------------------------------------------------------ */
/* Dominant next action                                                */
/* ------------------------------------------------------------------ */

export type OverviewSignals = {
  newEnquiries: number;
  newMasterclass: number;
  pendingApplications: number;
  staleBalances: number; // balance outstanding, first payment >14 days ago
  outstandingKobo: number;
  certifiedReadyForPlacement: number;
  activeEmployers: number;
  sprintPublished: boolean;
  flagshipPublished: boolean;
  totalStudents: number;
  helpRoomReports?: number; // open help-room reports awaiting moderation
};

export type DominantAction = {
  headline: string;
  detail: string;
  href: string;
  cta: string;
};

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/**
 * One dominant next action, derived from real state, in priority order:
 * people waiting on us first, then money waiting, then graduates waiting,
 * then setup gaps, then an honest all-clear.
 */
export function pickDominantAction(s: OverviewSignals): DominantAction {
  if (!s.sprintPublished || !s.flagshipPublished) {
    const missing = !s.sprintPublished && !s.flagshipPublished
      ? 'Sprint and Flagship curricula are'
      : !s.sprintPublished
        ? 'The Sprint curriculum is'
        : 'The Flagship curriculum is';
    return {
      headline: `${missing} not published yet`,
      detail: 'Students cannot start lessons until the curriculum is published. Publish it below, then check the student view.',
      href: '#curriculum',
      cta: 'Publish curriculum',
    };
  }
  if (s.newMasterclass > 0) {
    return {
      headline: `${s.newMasterclass} masterclass ${plural(s.newMasterclass, 'registration awaits', 'registrations await')} confirmation`,
      detail: 'Your move: confirm their session details by email. Speed here is what turns a free seat into an enrolment.',
      href: '/dss/admin/applications',
      cta: 'Review registrations',
    };
  }
  if (s.newEnquiries > 0) {
    return {
      headline: `${s.newEnquiries} new ${plural(s.newEnquiries, 'enquiry awaits', 'enquiries await')} follow-up`,
      detail: 'Your move: reply while the interest is fresh. Each enquiry is already in the admissions queue.',
      href: '/dss/admin/applications',
      cta: 'Follow up enquiries',
    };
  }
  if (s.pendingApplications > 0) {
    return {
      headline: `${s.pendingApplications} ${plural(s.pendingApplications, 'application is', 'applications are')} waiting for a decision`,
      detail: 'Your move: approve or decline, so nobody is left wondering.',
      href: '/dss/admin/applications',
      cta: 'Review applications',
    };
  }
  if ((s.helpRoomReports ?? 0) > 0) {
    return {
      headline: `${s.helpRoomReports} help-room ${plural(s.helpRoomReports!, 'report awaits', 'reports await')} your decision`,
      detail: 'Your move: review the reported post or reply — hide it if it breaks the room rules, or dismiss the report.',
      href: '/dss/admin/help-room',
      cta: 'Review help-room reports',
    };
  }
  if (s.staleBalances > 0) {
    return {
      headline: `${s.staleBalances} instalment ${plural(s.staleBalances, 'balance has', 'balances have')} been outstanding over two weeks`,
      detail: `${formatNairaKobo(s.outstandingKobo)} is still to collect in total. Your move: send a friendly reminder with the payment link.`,
      href: '/dss/admin/campaigns',
      cta: 'See pricing & payments',
    };
  }
  if (s.certifiedReadyForPlacement > 0) {
    return {
      headline: `${s.certifiedReadyForPlacement} certified ${plural(s.certifiedReadyForPlacement, 'graduate is', 'graduates are')} ready for placement`,
      detail: s.activeEmployers > 0
        ? 'Your move: match them with an employer for 2–4 weeks of paid live practice.'
        : 'Your move: add an employer first, then match them for 2–4 weeks of paid live practice.',
      href: '/dss/admin/placement',
      cta: 'Open placement board',
    };
  }
  if (s.totalStudents === 0) {
    return {
      headline: 'No students yet — the school is ready when they are',
      detail: 'Curriculum is published. Next: share the free masterclass link; registrations will appear here the moment they land.',
      href: '/dss/masterclass',
      cta: 'View masterclass page',
    };
  }
  return {
    headline: 'All clear — nothing is waiting on you',
    detail: 'No new enquiries, no stale balances, no graduates waiting. Check learning activity below, or share the masterclass to fill the next cohort.',
    href: '/dss/masterclass',
    cta: 'View masterclass page',
  };
}

/* ------------------------------------------------------------------ */
/* Aggregate query                                                     */
/* ------------------------------------------------------------------ */

export type DssAdminOverviewDb = {
  studentProfile: { count: (a: any) => Promise<number>; findMany: (a: any) => Promise<any[]> };
  enrollment: { findMany: (a: any) => Promise<any[]> };
  lead: { count: (a: any) => Promise<number>; findMany?: (a: any) => Promise<any[]> };
  application: { count: (a: any) => Promise<number> };
  dssTuitionPlan: { findMany: (a: any) => Promise<any[]> };
  dssStarterCredit: { groupBy: (a: any) => Promise<any[]> };
  lessonProgress: { count: (a: any) => Promise<number>; findMany: (a: any) => Promise<any[]> };
  practiceSession: { count: (a: any) => Promise<number>; findMany: (a: any) => Promise<any[]> };
  practiceEvaluation: { aggregate: (a: any) => Promise<any>; count: (a: any) => Promise<number>; findMany?: (a: any) => Promise<any[]> };
  cohort?: { findMany: (a: any) => Promise<any[]> };
  practiceCriterionScore: { groupBy: (a: any) => Promise<any[]> };
  verifiableCredential: { count: (a: any) => Promise<number>; findMany: (a: any) => Promise<any[]> };
  certificationAttempt: { count: (a: any) => Promise<number>; findMany: (a: any) => Promise<any[]> };
  placement: { groupBy: (a: any) => Promise<any[]>; findMany: (a: any) => Promise<any[]> };
  placementEmployer: { count: (a: any) => Promise<number> };
  course: { findMany: (a: any) => Promise<any[]> };
};

export type DssAdminOverview = {
  periods: LagosPeriods;
  students: {
    total: number;
    sprint: number;
    flagship: number;
    both: number;
    paid: number;
    comp: number;
    newThisWeek: number;
  };
  admissions: { newEnquiries: number; newMasterclass: number; pendingApplications: number; enquiriesThisMonth: number; newApplications: number; waitingPeople: WaitingPerson[] };
  money: {
    collectedKobo: number;
    collectedThisMonthKobo: number;
    outstandingKobo: number;
    outstandingPlans: number;
    staleBalances: number;
    starterCreditsAvailable: number;
    starterCreditsApplied: number;
    starterCreditAvailableKobo: number;
    /** DSS tuition collected on Bachs, split by currency (11 Dec 2026). */
    bachsCollectedUSD: number;
    bachsCollectedNGN: number;
    bachsPaidCount: number;
  };
  learning: { lessonsCompleted: number; lessonsThisWeek: number; activeStudentsThisWeek: number };
  // Completion funnel vs Emmanuel's 80% target (11 Dec 2026): enrolled
  // students by real lesson progress, plus reminder triggers prepared
  // for admin follow-up (inactive 3+ days, never started).
  completion: {
    enrolled: number;
    started: number;
    reached25: number;
    reached50: number;
    reached75: number;
    finishedLessons: number;
    certified: number;
    completionRatePercent: number | null;
    targetPercent: 80;
    inactive3Days: number;
    neverStarted: number;
  };
  drills: {
    attempted: number;
    completed: number;
    passed: number;
    averagePercent: number | null;
    weakSpots: { label: string; averageScore: number; samples: number }[];
  };
  outcomes: {
    certifications: number;
    talentPoolReady: number;
    placementsProposed: number;
    placementsActive: number;
    placementsCompleted: number;
    activeEmployers: number;
  };
  curriculum: {
    sprint: { published: boolean; modules: number; lessons: number };
    flagship: { published: boolean; modules: number; lessons: number };
  };
  helpRoom: { openReports: number; postsThisWeek: number };
  // Graphical home (11 Dec 2026): real-data chart series, each
  // failure-isolated like every other aggregate.
  charts: {
    funnel: FunnelStep[];
    weekly: WeeklyTrendPoint[];
    programmeMix: { sprint: number; flagship: number; starter: number };
    drillScores: ScoreBucket[];
    cohorts: { name: string; active: number; cap: number; startsAt: string }[];
  };
  dominantAction: DominantAction;
  // Sections whose aggregate query failed (e.g. a table/column whose
  // migration has not been applied to production yet). Those cards
  // degrade to an honest "not available yet" — one failed aggregate
  // must never crash the whole admin page (11 Dec 2026 incident:
  // pricing-ladder tables unapplied took /dss/admin down).
  unavailable: string[];
};

const STALE_BALANCE_MS = 14 * 24 * 60 * 60 * 1000;

export async function getDssAdminOverview(
  db: DssAdminOverviewDb,
  organizationId: string,
  now: Date = new Date(),
): Promise<DssAdminOverview> {
  const periods = lagosPeriods(now);
  const { weekStart, monthStart } = periods;

  // Failure isolation: every aggregate is individually guarded. A
  // missing table/column (unapplied migration) or any query error
  // degrades only its section, recorded in `unavailable`.
  const unavailableSet = new Set<string>();
  async function safe<T>(section: string, fallback: T, run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (err) {
      unavailableSet.add(section);
      console.error(`[dss-admin-overview] ${section} aggregate unavailable:`, err);
      return fallback;
    }
  }

  const students = await safe('people', [] as any[], () =>
    db.studentProfile.findMany({
      where: { organizationId },
      select: { id: true, userId: true, createdAt: true },
    }),
  );
  const studentIds = students.map((s: any) => s.id);
  const userIdToStudentId = new Map(students.map((s: any) => [s.userId, s.id]));

  const [
    enrollments,
    newEnquiries,
    newMasterclass,
    enquiriesThisMonth,
    pendingApplications,
    applicationsWaiting,
    plans,
    creditGroups,
    bachsTuitionGroups,
    lessonsCompleted,
    lessonsThisWeekRows,
    drillAttempted,
    drillCompleted,
    evalAgg,
    evalPassed,
    criterionGroups,
    credentialCount,
    credentials,
    attemptPassedCount,
    passedAttempts,
    placementGroups,
    activePlacements,
    activeEmployers,
    courses,
    sessionsThisWeek,
    allCompletedProgress,
    appliedTotal,
    recentApplicationDates,
    drillScoreRows,
    cohortRows,
  ] = await Promise.all([
    safe('people', [] as any[], () => db.enrollment.findMany({
      where: { studentId: { in: studentIds }, status: 'ACTIVE' },
      select: { studentId: true, source: true, enrolledAt: true, course: { select: { slug: true } } },
    })),
    safe('admissions', 0, () => db.lead.count({
      where: { status: 'NEW', source: { startsWith: 'DSS' } }, // DSS namespace, not org stamp (see dssLeadScope)
    })),
    safe('admissions', 0, () => db.lead.count({
      where: {
        status: 'NEW',
        source: { startsWith: 'DSS' },
        message: { contains: 'Free Masterclass' },
      },
    })),
    safe('admissions', 0, () => db.lead.count({
      where: { source: { startsWith: 'DSS' }, createdAt: { gte: monthStart } },
    })),
    safe('admissions', 0, async () => {
      // Application-form leads (status NEW) are applications waiting for a
      // decision too — counting only the Application model hid real
      // applicants (e.g. 11 Dec 2026) from "what needs you now".
      const [pendingApps, applicationLeads] = await Promise.all([
        db.application.count({ where: { studentId: { in: studentIds }, status: 'PENDING' } }),
        db.lead.count({
          where: {
            status: 'NEW',
            source: { startsWith: 'DSS' },
            OR: [
              { source: { contains: 'Application' } },
              { message: { contains: 'DSS Application' } },
              { message: { contains: 'Sprint Application' } },
            ],
          },
        }),
      ]);
      return pendingApps + applicationLeads;
    }),
    // New DSS applicants waiting (11 Dec 2026): Lead rows from the apply
    // flow, deduped by person — the same store the Applications page reads.
    safe('admissions', { newCount: 0, waitingPeople: [] as WaitingPerson[] }, async () => {
      const result = await listDssApplications(db as any, organizationId);
      return {
        newCount: result.newCount,
        waitingPeople: result.applications
          .filter((a) => a.needsAction)
          .slice(0, 5)
          .map((a) => ({
            name: a.name,
            email: a.email,
            phone: a.phone,
            kindLabel: a.kindLabel,
            programme: a.programme,
            appliedAt: a.appliedAt,
            readinessLabel: a.readiness ? a.readiness.resultLabel : null,
          })),
      };
    }),
    safe('money', [] as any[], () => db.dssTuitionPlan.findMany({})),
    safe('money', [] as any[], () => db.dssStarterCredit.groupBy({ by: ['status'], _count: { _all: true }, _sum: { amountKobo: true } })),
    safe('money', [] as any[], () => (db as any).bachsInvoice.groupBy({
      by: ['currency'], where: { type: 'DSS_TUITION', status: 'PAID' },
      _count: { _all: true }, _sum: { amount: true },
    })),
    safe('learning', 0, () => db.lessonProgress.count({ where: { studentId: { in: studentIds }, status: 'COMPLETED' } })),
    safe('learning', [] as any[], () => db.lessonProgress.findMany({
      where: { studentId: { in: studentIds }, status: 'COMPLETED', completedAt: { gte: weekStart } },
      select: { studentId: true },
    })),
    safe('drills', 0, () => db.practiceSession.count({ where: { organizationId } })),
    safe('drills', 0, () => db.practiceSession.count({ where: { organizationId, status: 'COMPLETED' } })),
    safe('drills', { _avg: { percentage: null }, _count: { _all: 0 } } as any, () => db.practiceEvaluation.aggregate({
      where: { state: 'COMPLETED', session: { organizationId } },
      _avg: { percentage: true },
      _count: { _all: true },
    })),
    safe('drills', 0, () => db.practiceEvaluation.count({
      where: { state: 'COMPLETED', passedThreshold: true, session: { organizationId } },
    })),
    safe('drills', [] as any[], () => db.practiceCriterionScore.groupBy({
      by: ['criterionLabel'],
      where: { assessmentStatus: 'SCORED', score: { not: null }, evaluation: { session: { organizationId } } },
      _avg: { score: true },
      _count: { _all: true },
    })),
    safe('outcomes', 0, () => db.verifiableCredential.count({ where: { status: 'ACTIVE', organizationId } })),
    safe('outcomes', [] as any[], () => db.verifiableCredential.findMany({
      where: { status: 'ACTIVE', organizationId },
      select: { userId: true },
    })),
    safe('outcomes', 0, () => db.certificationAttempt.count({ where: { studentId: { in: studentIds }, status: 'PASSED' } })),
    safe('outcomes', [] as any[], () => db.certificationAttempt.findMany({
      where: { studentId: { in: studentIds }, status: 'PASSED' },
      select: { studentId: true },
    })),
    safe('outcomes', [] as any[], () => db.placement.groupBy({ by: ['status'], where: { organizationId }, _count: { _all: true } })),
    safe('outcomes', [] as any[], () => db.placement.findMany({
      where: { organizationId, status: { in: ['PROPOSED', 'ACTIVE'] } },
      select: { studentId: true },
    })),
    safe('outcomes', 0, () => db.placementEmployer.count({ where: { organizationId, status: 'ACTIVE' } })),
    safe('curriculum', [] as any[], () => db.course.findMany({
      where: { organizationId, slug: { in: [SPRINT_COURSE_SLUG, FLAGSHIP_COURSE_SLUG] } },
      select: {
        slug: true,
        modules: { select: { id: true, lessons: { select: { id: true } } } },
      },
    })),
    safe('learning', [] as any[], () => db.practiceSession.findMany({
      where: { organizationId, createdAt: { gte: weekStart } },
      select: { userId: true },
    })),
    safe('learning', [] as any[], () => db.lessonProgress.findMany({
      where: { studentId: { in: studentIds }, status: 'COMPLETED' },
      select: { studentId: true, lessonId: true, completedAt: true },
    })),
    // Chart series (11 Dec 2026), each guarded like the rest.
    safe('charts', 0, () =>
      db.lead.count({
        where: {
          source: { startsWith: 'DSS' },
          NOT: { source: { contains: 'Affiliate Partner' } },
        },
      }),
    ),
    safe('charts', [] as any[], () =>
      db.lead.findMany
        ? db.lead.findMany({
            where: {
              source: { startsWith: 'DSS' },
              NOT: { source: { contains: 'Affiliate Partner' } },
              createdAt: { gte: new Date(now.getTime() - 8 * 7 * 24 * 60 * 60 * 1000) },
            },
            select: { createdAt: true },
            take: 1000,
          })
        : Promise.resolve([]),
    ),
    safe('charts', [] as any[], () =>
      db.practiceEvaluation.findMany
        ? db.practiceEvaluation.findMany({
            where: { state: 'COMPLETED', percentage: { not: null }, session: { organizationId } },
            select: { percentage: true },
            take: 500,
          })
        : Promise.resolve([]),
    ),
    safe('charts', [] as any[], () =>
      db.cohort
        ? db.cohort.findMany({
            where: { organizationId },
            orderBy: { startDate: 'asc' },
            take: 6,
            select: {
              name: true,
              cap: true,
              startDate: true,
              enrollments: { where: { status: 'ACTIVE' }, select: { id: true } },
            },
          })
        : Promise.resolve([]),
    ),
  ]);

  // Students by programme (distinct students, active enrolments).
  const sprintStudents = new Set<string>();
  const flagshipStudents = new Set<string>();
  const starterStudents = new Set<string>();
  const paidStudents = new Set<string>();
  const compStudents = new Set<string>();
  for (const e of enrollments as any[]) {
    if (e.course?.slug === SPRINT_COURSE_SLUG) sprintStudents.add(e.studentId);
    if (e.course?.slug === FLAGSHIP_COURSE_SLUG) flagshipStudents.add(e.studentId);
    if (typeof e.course?.slug === 'string' && e.course.slug.includes('starter')) starterStudents.add(e.studentId);
    if (e.source === 'COMP') compStudents.add(e.studentId);
    else paidStudents.add(e.studentId);
  }
  const both = [...sprintStudents].filter((id) => flagshipStudents.has(id)).length;

  // Money from tuition plans (the stored payment record).
  let collectedKobo = 0;
  let collectedThisMonthKobo = 0;
  let outstandingKobo = 0;
  let outstandingPlans = 0;
  let staleBalances = 0;
  for (const plan of plans as TuitionPlanRow[]) {
    collectedKobo += planCollectedKobo(plan);
    const stamps: [Date | null, number][] = [
      [plan.firstPaidAt, plan.instalment1Kobo],
      [plan.secondPaidAt, plan.instalment2Kobo],
    ];
    if (plan.instalmentCount >= 3 && plan.settledAt && plan.instalment3Kobo) {
      stamps.push([plan.settledAt, plan.instalment3Kobo]);
    } else if (plan.settledAt && !plan.secondPaidAt) {
      // Settled without a second stamp: the remainder landed at settlement.
      stamps.push([plan.settledAt, plan.totalPayableKobo - plan.instalment1Kobo]);
    }
    for (const [at, amount] of stamps) {
      if (at && new Date(at) >= monthStart) collectedThisMonthKobo += amount;
    }
    const outstanding = planOutstandingKobo(plan);
    if (outstanding > 0) {
      outstandingKobo += outstanding;
      outstandingPlans += 1;
      if (plan.firstPaidAt && now.getTime() - new Date(plan.firstPaidAt).getTime() > STALE_BALANCE_MS) {
        staleBalances += 1;
      }
    }
  }

  const creditByStatus = new Map<string, { count: number; kobo: number }>();
  for (const g of creditGroups as any[]) {
    creditByStatus.set(g.status, { count: g._count?._all ?? 0, kobo: g._sum?.amountKobo ?? 0 });
  }

  // Learning activity this week (Lagos week).
  const activeThisWeek = new Set<string>();
  for (const row of lessonsThisWeekRows as any[]) activeThisWeek.add(row.studentId);
  for (const s of sessionsThisWeek as any[]) {
    const sid = userIdToStudentId.get(s.userId);
    if (sid) activeThisWeek.add(sid);
  }

  // Weak spots: lowest average criterion scores (0–2 scale), real samples only.
  const weakSpots = (criterionGroups as any[])
    .filter((g) => (g._count?._all ?? 0) > 0 && g._avg?.score != null)
    .map((g) => ({
      label: g.criterionLabel as string,
      averageScore: Math.round(g._avg.score * 10) / 10,
      samples: g._count._all as number,
    }))
    .sort((a, b) => a.averageScore - b.averageScore)
    .slice(0, 3);

  // Certified graduates and who is still waiting for a placement.
  const certifiedStudentIds = new Set<string>();
  for (const c of credentials as any[]) {
    const sid = userIdToStudentId.get(c.userId);
    if (sid) certifiedStudentIds.add(sid);
  }
  for (const a of passedAttempts as any[]) certifiedStudentIds.add(a.studentId);
  const placedStudentIds = new Set((activePlacements as any[]).map((p) => p.studentId));
  const talentPoolReady = [...certifiedStudentIds].filter((id) => !placedStudentIds.has(id)).length;

  const placementCount = (status: string) =>
    (placementGroups as any[]).find((g) => g.status === status)?._count?._all ?? 0;

  const curriculumFor = (slug: string) => {
    const course = (courses as any[]).find((c) => c.slug === slug);
    const modules = course?.modules?.length ?? 0;
    const lessons = (course?.modules ?? []).reduce(
      (sum: number, m: any) => sum + (m.lessons?.length ?? 0),
      0,
    );
    return { published: modules > 0, modules, lessons };
  };
  const sprint = curriculumFor(SPRINT_COURSE_SLUG);
  const flagship = curriculumFor(FLAGSHIP_COURSE_SLUG);

  // Help Room (11 Dec 2026): guarded so the overview never breaks
  // before the help-room migration has been applied.
  let helpRoomReports = 0;
  let helpRoomPostsThisWeek = 0;
  try {
    helpRoomReports = await (db as any).helpRoomReport.count({ where: { status: 'OPEN' } });
    helpRoomPostsThisWeek = await (db as any).helpRoomPost.count({
      where: { organizationId, kind: 'QUESTION', createdAt: { gte: weekStart } },
    });
  } catch { /* tables not migrated yet — honest zeros */ }
  // Completion funnel: per enrolled student, share of their course's
  // lessons completed (Sprint 28 / Flagship 32 from published courses).
  const sprintLessonTotal = curriculumFor(SPRINT_COURSE_SLUG).lessons || 28;
  const flagshipLessonTotal = curriculumFor(FLAGSHIP_COURSE_SLUG).lessons || 32;
  const completedByStudent = new Map<string, number>();
  const lastActivityByStudent = new Map<string, number>();
  for (const row of allCompletedProgress as any[]) {
    completedByStudent.set(row.studentId, (completedByStudent.get(row.studentId) ?? 0) + 1);
    const at = row.completedAt ? new Date(row.completedAt).getTime() : 0;
    if (at > (lastActivityByStudent.get(row.studentId) ?? 0)) lastActivityByStudent.set(row.studentId, at);
  }
  const enrolledIds = new Set<string>([...sprintStudents, ...flagshipStudents]);
  let started = 0, reached25 = 0, reached50 = 0, reached75 = 0, finishedLessons = 0;
  let inactive3Days = 0, neverStarted = 0;
  const threeDaysAgo = now.getTime() - 3 * 24 * 60 * 60 * 1000;
  for (const id of enrolledIds) {
    const total =
      (sprintStudents.has(id) ? sprintLessonTotal : 0) +
      (flagshipStudents.has(id) ? flagshipLessonTotal : 0);
    const done = completedByStudent.get(id) ?? 0;
    const pct = total > 0 ? (done / total) * 100 : 0;
    if (done > 0) started += 1; else neverStarted += 1;
    if (pct >= 25) reached25 += 1;
    if (pct >= 50) reached50 += 1;
    if (pct >= 75) reached75 += 1;
    if (total > 0 && done >= total) finishedLessons += 1;
    const student = students.find((st: any) => st.id === id);
    const last = lastActivityByStudent.get(id) ?? (student ? new Date(student.createdAt).getTime() : 0);
    if (done < total && last < threeDaysAgo) inactive3Days += 1;
  }

  const overview: DssAdminOverview = {
    periods,
    students: {
      total: students.length,
      sprint: sprintStudents.size,
      flagship: flagshipStudents.size,
      both,
      paid: paidStudents.size,
      comp: compStudents.size,
      newThisWeek: students.filter((s: any) => new Date(s.createdAt) >= weekStart).length,
    },
    admissions: {
      newEnquiries: Math.max(0, newEnquiries - newMasterclass),
      newMasterclass,
      pendingApplications,
      enquiriesThisMonth,
      newApplications: applicationsWaiting.newCount,
      waitingPeople: applicationsWaiting.waitingPeople,
    },
    money: {
      collectedKobo,
      collectedThisMonthKobo,
      outstandingKobo,
      outstandingPlans,
      staleBalances,
      starterCreditsAvailable: creditByStatus.get('AVAILABLE')?.count ?? 0,
      starterCreditsApplied: creditByStatus.get('APPLIED')?.count ?? 0,
      starterCreditAvailableKobo: creditByStatus.get('AVAILABLE')?.kobo ?? 0,
      bachsCollectedUSD: (bachsTuitionGroups as any[]).find((g) => g.currency === 'USD')?._sum?.amount ?? 0,
      bachsCollectedNGN: (bachsTuitionGroups as any[]).find((g) => g.currency === 'NGN')?._sum?.amount ?? 0,
      bachsPaidCount: (bachsTuitionGroups as any[]).reduce((n, g) => n + (g._count?._all ?? 0), 0),
    },
    learning: {
      lessonsCompleted,
      lessonsThisWeek: lessonsThisWeekRows.length,
      activeStudentsThisWeek: activeThisWeek.size,
    },
    drills: {
      attempted: drillAttempted,
      completed: drillCompleted,
      passed: evalPassed,
      averagePercent:
        evalAgg?._count?._all > 0 && evalAgg?._avg?.percentage != null
          ? Math.round(evalAgg._avg.percentage)
          : null,
      weakSpots,
    },
    outcomes: {
      certifications: Math.max(credentialCount, attemptPassedCount),
      talentPoolReady,
      placementsProposed: placementCount('PROPOSED'),
      placementsActive: placementCount('ACTIVE'),
      placementsCompleted: placementCount('COMPLETED'),
      activeEmployers,
    },
    curriculum: { sprint, flagship },
    helpRoom: { openReports: helpRoomReports, postsThisWeek: helpRoomPostsThisWeek },
    charts: {
      funnel: funnelSteps({
        applied: appliedTotal,
        enrolled: enrolledIds.size,
        started,
        finished: finishedLessons,
        certified: certifiedStudentIds.size,
        placed: placementCount('ACTIVE') + placementCount('COMPLETED'),
      }),
      weekly: weeklyTrend(
        (recentApplicationDates as any[]).map((r) => new Date(r.createdAt)),
        (enrollments as any[])
          .map((e) => (e.enrolledAt ? new Date(e.enrolledAt) : null))
          .filter((d): d is Date => d !== null),
        now,
      ),
      programmeMix: {
        sprint: sprintStudents.size,
        flagship: flagshipStudents.size,
        starter: starterStudents.size,
      },
      drillScores: scoreBuckets(
        (drillScoreRows as any[]).map((r) => r.percentage).filter((n) => typeof n === 'number'),
      ),
      cohorts: (cohortRows as any[]).map((c) => ({
        name: c.name,
        active: c.enrollments?.length ?? 0,
        cap: c.cap ?? 45,
        startsAt: new Date(c.startDate).toISOString(),
      })),
    },
    completion: {
      enrolled: enrolledIds.size,
      started,
      reached25,
      reached50,
      reached75,
      finishedLessons,
      certified: certifiedStudentIds.size,
      completionRatePercent:
        enrolledIds.size > 0 ? Math.round((finishedLessons / enrolledIds.size) * 100) : null,
      targetPercent: 80,
      inactive3Days,
      neverStarted,
    },
    dominantAction: pickDominantAction({
      newEnquiries: Math.max(0, newEnquiries - newMasterclass),
      newMasterclass,
      pendingApplications,
      staleBalances,
      outstandingKobo,
      certifiedReadyForPlacement: talentPoolReady,
      activeEmployers,
      sprintPublished: sprint.published || unavailableSet.has('curriculum'),
      flagshipPublished: flagship.published || unavailableSet.has('curriculum'),
      totalStudents: students.length,
      helpRoomReports,
    }),
    unavailable: [...unavailableSet],
  };
  return overview;
}
