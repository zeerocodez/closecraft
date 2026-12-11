import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  BookOpen,
  Briefcase,
  CalendarCheck,
  Coins,
  GraduationCap,
  Inbox,
  Target,
  Users,
  Wallet,
} from 'lucide-react';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import SprintLoaderPanel from './SprintLoaderPanel';
import FlagshipLoaderPanel from './FlagshipLoaderPanel';
import {
  getDssAdminOverview,
  formatNairaKobo,
  type DssAdminOverviewDb,
} from '@/lib/dss/admin-overview';

/**
 * DSS admin bird's-eye overview (11 Dec 2026, Emmanuel: "Upgrade the
 * admin dashboard cards... Birds eye view like Eduvistar").
 *
 * One screen answers: what needs me now (dominant next action), then
 * people, money, learning and outcomes — every number from stored
 * records, zero shows zero, each card taps through to the working page.
 * The curriculum builder lives below, unchanged in function.
 */

function formatCoursePrice(price: number, currency: string | null | undefined) {
  const value = price || 0;
  try {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: currency || 'NGN',
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return `${currency || 'NGN'} ${value.toLocaleString('en-NG')}`;
  }
}

function Card({
  href,
  icon,
  label,
  value,
  meaning,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
  value: string;
  meaning: string;
}) {
  return (
    <Link
      href={href}
      className="block min-h-[44px] rounded-2xl border border-student-navy/10 bg-white p-4 shadow-sm transition hover:border-student-blue/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-student-blue sm:p-5"
    >
      <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-student-navy/60">
        <span className="text-student-blue">{icon}</span>
        {label}
      </span>
      <span className="mt-2 block text-3xl font-extrabold tracking-tight text-student-navy">{value}</span>
      <span className="mt-1 block text-sm leading-relaxed text-slate-600">{meaning}</span>
    </Link>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mt-8 text-sm font-extrabold uppercase tracking-widest text-student-navy/70">
      {children}
    </h2>
  );
}

export default async function DSSAdminPage() {
  const session = await auth();
  if (!session?.user) redirect('/login');
  const orgId = (session as any).organizationId;
  const organizationId = orgId || (await db.organization.findFirst())?.id;

  if (!organizationId) {
    return (
      <div className="bg-student-canvas p-8 text-student-navy">
        No organisation found yet. Sign in with the DSS admin account to see the overview.
      </div>
    );
  }

  // Resilience (11 Dec 2026): a failed aggregate or course query must
  // degrade its card, never crash the whole admin page.
  const [overview, courses] = await Promise.all([
    getDssAdminOverview(db as unknown as DssAdminOverviewDb, organizationId),
    db.course.findMany({
      where: { organizationId },
      include: {
        modules: {
          include: { lessons: { orderBy: { orderIndex: 'asc' } } },
          orderBy: { orderIndex: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    }).catch((err) => {
      console.error('[dss-admin] course list unavailable:', err);
      return [] as any[];
    }),
  ]);

  const { students, admissions, money, learning, drills, outcomes, curriculum, completion, dominantAction, unavailable } =
    overview;
  const unavailableSet = new Set(unavailable ?? []);
  const notYet = 'Not available yet — this part of the school records is still being set up. Everything else below is live.';

  return (
    <div className="flex-1 bg-student-canvas text-student-navy">
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        <p className="text-xs font-extrabold uppercase tracking-widest text-student-blue">
          Digital Sales School · Admin
        </p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight">The school at a glance</h1>
        <p className="mt-1 text-sm text-slate-600">
          People, money, learning and outcomes — live from school records. Periods run on Lagos
          time.
        </p>

        {unavailableSet.size > 0 && (
          <p role="status" className="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm leading-relaxed text-amber-900">
            Some cards below are not available yet while their records finish setting up. The rest
            of this page is live and accurate.
          </p>
        )}

        {/* One dominant next action */}
        <section
          aria-label="What needs you now"
          className="mt-6 rounded-3xl bg-student-navy p-5 text-white shadow-md sm:p-6"
        >
          <p className="text-xs font-extrabold uppercase tracking-widest text-white/70">
            What needs you now
          </p>
          <h2 className="mt-2 text-2xl font-extrabold leading-snug">{dominantAction.headline}</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/85">
            {dominantAction.detail}
          </p>
          <Link
            href={dominantAction.href}
            className="mt-4 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-student-blue px-5 py-3 font-bold text-white transition hover:bg-student-navy focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            {dominantAction.cta} <ArrowRight size={18} aria-hidden />
          </Link>
        </section>

        <SectionTitle>People</SectionTitle>
        <div className="mt-3 grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-4">
          <Card
            href="/dss/admin/students"
            icon={<Users size={16} aria-hidden />}
            label="Students"
            value={String(students.total)}
            meaning={`${students.sprint} Sprint · ${students.flagship} Flagship · ${students.both} in both. ${students.paid} paid, ${students.comp} free (comp).`}
          />
          <Card
            href="/dss/admin/students"
            icon={<CalendarCheck size={16} aria-hidden />}
            label="New this week"
            value={String(students.newThisWeek)}
            meaning="Students who joined since Monday (Lagos time)."
          />
          <Card
            href="/dss/admin/students"
            icon={<Inbox size={16} aria-hidden />}
            label="Awaiting follow-up"
            value={String(admissions.newMasterclass + admissions.newEnquiries)}
            meaning={`${admissions.newMasterclass} masterclass registrations · ${admissions.newEnquiries} enquiries · ${admissions.pendingApplications} applications pending.`}
          />
          <Card
            href="/dss/admin/students"
            icon={<Inbox size={16} aria-hidden />}
            label="Enquiries this month"
            value={String(admissions.enquiriesThisMonth)}
            meaning="Masterclass registrations and enquiries received this month."
          />
        </div>

        <SectionTitle>Money</SectionTitle>
        <div className="mt-3 grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-4">
          <Card
            href="/dss/admin/campaigns"
            icon={<Wallet size={16} aria-hidden />}
            label="Collected"
            value={unavailableSet.has('money') ? '—' : formatNairaKobo(money.collectedKobo)}
            meaning={unavailableSet.has('money') ? notYet : `Tuition actually paid in. ${formatNairaKobo(money.collectedThisMonthKobo)} of it this month.`}
          />
          <Card
            href="/dss/admin/campaigns"
            icon={<Coins size={16} aria-hidden />}
            label="Still to collect"
            value={unavailableSet.has('money') ? '—' : formatNairaKobo(money.outstandingKobo)}
            meaning={
              unavailableSet.has('money')
                ? notYet
                : money.outstandingPlans === 0
                ? 'No instalment balances outstanding.'
                : `Across ${money.outstandingPlans} instalment ${money.outstandingPlans === 1 ? 'plan' : 'plans'}${money.staleBalances > 0 ? ` — ${money.staleBalances} outstanding over two weeks` : ''}.`
            }
          />
          <Card
            href="/dss/admin/campaigns"
            icon={<Coins size={16} aria-hidden />}
            label="Starter credits waiting"
            value={unavailableSet.has('money') ? '—' : String(money.starterCreditsAvailable)}
            meaning={unavailableSet.has('money') ? notYet : `${formatNairaKobo(money.starterCreditAvailableKobo)} of starter fees ready to credit on upgrade. ${money.starterCreditsApplied} already applied.`}
          />
          <Card
            href="#curriculum"
            icon={<BookOpen size={16} aria-hidden />}
            label="Curriculum live"
            value={`${curriculum.sprint.lessons + curriculum.flagship.lessons} lessons`}
            meaning={`Sprint: ${curriculum.sprint.published ? `${curriculum.sprint.modules} modules, ${curriculum.sprint.lessons} lessons` : 'not published'}. Flagship: ${curriculum.flagship.published ? `${curriculum.flagship.modules} modules, ${curriculum.flagship.lessons} lessons` : 'not published'}.`}
          />
        </div>

        <SectionTitle>Learning</SectionTitle>
        <div className="mt-3 grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-4">
          <Card
            href="/dss/admin/students"
            icon={<GraduationCap size={16} aria-hidden />}
            label="Active this week"
            value={String(learning.activeStudentsThisWeek)}
            meaning="Students who finished a lesson or practised with the AI buyer this week."
          />
          <Card
            href="/dss/admin/students"
            icon={<BookOpen size={16} aria-hidden />}
            label="Lessons completed"
            value={String(learning.lessonsCompleted)}
            meaning={`${learning.lessonsThisWeek} completed this week, across all students.`}
          />
          <Card
            href="/dss/admin/assessments"
            icon={<Target size={16} aria-hidden />}
            label="Practice drills"
            value={String(drills.completed)}
            meaning={`${drills.attempted} started · ${drills.passed} passed the bar${drills.averagePercent === null ? '' : ` · average score ${drills.averagePercent}%`}.`}
          />
          <Card
            href="/dss/admin/assessments"
            icon={<Target size={16} aria-hidden />}
            label="Weakest skills"
            value={drills.weakSpots.length === 0 ? '—' : drills.weakSpots[0].label}
            meaning={
              drills.weakSpots.length === 0
                ? 'No scored drills yet. Weak spots appear here once students practise.'
                : drills.weakSpots
                    .map((w) => `${w.label}: ${w.averageScore}/2 (${w.samples} scored)`)
                    .join(' · ')
            }
          />
        </div>

        <SectionTitle>Completion — target 80%</SectionTitle>
        <div className="mt-3 grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-4">
          <Card
            href="/dss/admin/students"
            icon={<Target size={16} aria-hidden />}
            label="Completion rate"
            value={completion.completionRatePercent === null ? '—' : `${completion.completionRatePercent}%`}
            meaning={`${completion.finishedLessons} of ${completion.enrolled} enrolled students finished every lesson. Target: ${completion.targetPercent}%.`}
          />
          <Card
            href="/dss/admin/students"
            icon={<BookOpen size={16} aria-hidden />}
            label="Funnel"
            value={`${completion.started} started`}
            meaning={`25%: ${completion.reached25} · 50%: ${completion.reached50} · 75%: ${completion.reached75} · finished: ${completion.finishedLessons} · certified: ${completion.certified}.`}
          />
          <Card
            href="/dss/admin/students"
            icon={<GraduationCap size={16} aria-hidden />}
            label="Needs a nudge"
            value={String(completion.inactive3Days)}
            meaning={`Inactive 3+ days with lessons unfinished. ${completion.neverStarted} enrolled but never started. Reminder triggers prepared here for follow-up.`}
          />
          <Card
            href="/dss/admin/students"
            icon={<Award size={16} aria-hidden />}
            label="Certified"
            value={String(completion.certified)}
            meaning="Students who passed certification (12 of 16) — the end of the funnel."
          />
        </div>

        <SectionTitle>Outcomes</SectionTitle>
        <div className="mt-3 grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-4">
          <Card
            href="/dss/admin/assessments"
            icon={<Award size={16} aria-hidden />}
            label="Certified (12 of 16)"
            value={String(outcomes.certifications)}
            meaning="Graduates who passed certification and hold a verifiable certificate."
          />
          <Card
            href="/dss/admin/placement"
            icon={<Briefcase size={16} aria-hidden />}
            label="Ready for placement"
            value={unavailableSet.has('outcomes') ? '—' : String(outcomes.talentPoolReady)}
            meaning={`Certified and not yet placed. ${outcomes.activeEmployers} active ${outcomes.activeEmployers === 1 ? 'employer' : 'employers'} on the board.`}
          />
          <Card
            href="/dss/admin/placement"
            icon={<Briefcase size={16} aria-hidden />}
            label="Placements live"
            value={unavailableSet.has('outcomes') ? '—' : String(outcomes.placementsActive)}
            meaning={`${outcomes.placementsProposed} proposed · ${outcomes.placementsCompleted} completed. Employers pay students directly.`}
          />
          <Card
            href="/dss/admin/placement"
            icon={<Briefcase size={16} aria-hidden />}
            label="Employers"
            value={unavailableSet.has('outcomes') ? '—' : String(outcomes.activeEmployers)}
            meaning="Businesses ready to take a certified graduate for paid live practice."
          />
        </div>

        {/* Curriculum builder — same tools, below the bird's-eye view */}
        <div id="curriculum" className="mt-12 scroll-mt-32">
          <h2 className="text-2xl font-extrabold tracking-tight">Curriculum</h2>
          <p className="mt-1 text-sm text-slate-600">
            Publish or refresh the Sprint and Flagship lessons. Re-running a loader updates lesson
            content in place and never wipes student progress.
          </p>
          <div className="mt-5 space-y-6">
            <SprintLoaderPanel />
            <FlagshipLoaderPanel />
          </div>

          <div className="mt-8 space-y-6">
            {courses.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-student-navy/25 bg-white p-10 text-center">
                <BookOpen className="mx-auto text-student-blue" size={32} aria-hidden />
                <h3 className="mt-3 text-lg font-bold">No courses published yet</h3>
                <p className="mx-auto mt-1 max-w-sm text-sm text-slate-600">
                  Use the Sprint loader above to publish the Digital Sales School curriculum.
                </p>
              </div>
            ) : (
              courses.map((course) => (
                <div
                  key={course.id}
                  className="overflow-hidden rounded-2xl border border-student-navy/10 bg-white shadow-sm"
                >
                  <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center">
                    <div>
                      <span className="block text-[10px] font-bold uppercase tracking-widest text-student-blue">
                        Programme
                      </span>
                      <h3 className="mt-1 text-xl font-bold">{course.title}</h3>
                    </div>
                    <span className="w-fit rounded-full bg-student-navy/5 px-3 py-1 text-xs font-bold text-student-navy">
                      {course.isFree
                        ? 'FREE'
                        : formatCoursePrice(course.price ?? 0, course.currency)}
                    </span>
                  </div>
                  <div className="p-5">
                    {course.modules.length === 0 ? (
                      <p className="text-sm text-slate-600">No modules in this course yet.</p>
                    ) : (
                      <ul className="space-y-2">
                        {course.modules.map((mod: any, index: number) => (
                          <li
                            key={mod.id}
                            className="flex items-center justify-between gap-3 rounded-xl bg-student-canvas px-4 py-3"
                          >
                            <span className="min-w-0 text-sm font-semibold">
                              Module {index + 1}: {mod.title}
                            </span>
                            <span className="shrink-0 text-xs text-slate-500">
                              {mod.lessons.length} {mod.lessons.length === 1 ? 'Lesson' : 'Lessons'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
