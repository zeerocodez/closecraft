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
import StarterLoaderPanel from './StarterLoaderPanel';
import OverviewCharts from './OverviewCharts';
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

type CardTone = 'people' | 'money' | 'learning' | 'completion' | 'outcomes';

/**
 * Colour-card system (11 Dec 2026, Emmanuel: "add colour cards").
 * One rich gradient family per section, extended from the DSS logo
 * palette; white text throughout, numbers legible at a glance.
 * People blue · Money green · Learning violet · Completion teal ·
 * Outcomes amber. Colour is the highlight on the almost-clear canvas.
 */
const CARD_TONES: Record<CardTone, string> = {
  people: 'from-student-navy to-student-blue shadow-blue-900/20 focus-visible:ring-student-blue',
  money: 'from-admin-money to-admin-money-bright shadow-emerald-900/20 focus-visible:ring-admin-money-bright',
  learning: 'from-admin-learning to-admin-learning-bright shadow-violet-900/20 focus-visible:ring-admin-learning-bright',
  completion: 'from-admin-completion to-admin-completion-bright shadow-cyan-900/20 focus-visible:ring-admin-completion-bright',
  outcomes: 'from-admin-outcomes to-admin-outcomes-bright shadow-amber-900/20 focus-visible:ring-admin-outcomes-bright',
};

function Card({
  href,
  icon,
  label,
  value,
  meaning,
  tone,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
  value: string;
  meaning: string;
  tone: CardTone;
}) {
  return (
    <Link
      href={href}
      className={`relative block min-h-[44px] overflow-hidden rounded-3xl bg-gradient-to-br p-5 text-white shadow-lg transition hover:-translate-y-0.5 hover:shadow-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${CARD_TONES[tone]}`}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-white/10"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute -bottom-12 -right-2 h-24 w-24 rounded-full bg-white/10"
      />
      <span className="relative flex items-center gap-2.5 text-xs font-bold uppercase tracking-wide text-white/90">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/20 text-white">
          {icon}
        </span>
        {label}
      </span>
      <span className="relative mt-3 block break-words text-4xl font-extrabold tracking-tight text-white">
        {value}
      </span>
      <span className="relative mt-1.5 block text-sm leading-relaxed text-white/90">{meaning}</span>
    </Link>
  );
}

const SECTION_DOTS: Record<CardTone, string> = {
  people: 'bg-student-blue',
  money: 'bg-admin-money-bright',
  learning: 'bg-admin-learning-bright',
  completion: 'bg-admin-completion-bright',
  outcomes: 'bg-admin-outcomes-bright',
};

function SectionTitle({ tone, children }: { tone: CardTone; children: React.ReactNode }) {
  return (
    <h2 className="mt-8 flex items-center gap-2.5 text-sm font-extrabold uppercase tracking-widest text-student-navy">
      <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${SECTION_DOTS[tone]}`} />
      {children}
    </h2>
  );
}

export default async function DSSAdminPage() {
  const session = await auth();
  if (!session?.user) redirect('/login');
  const orgId = (session as any).organizationId;
  const organizationId =
    orgId ||
    (await db.organization.findFirst({ select: { id: true } }).catch((err) => {
      console.error('[dss-admin] organisation lookup unavailable:', err);
      return null;
    }))?.id;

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
          className="relative mt-6 overflow-hidden rounded-3xl bg-gradient-to-br from-dss-ink via-student-navy to-student-blue p-5 text-white shadow-xl shadow-blue-900/25 sm:p-6"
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
            className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 font-bold text-student-navy transition hover:bg-student-blue-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-white sm:w-auto"
          >
            {dominantAction.cta} <ArrowRight size={18} aria-hidden />
          </Link>
        </section>

        {/* People waiting, by name — first screen (11 Dec 2026,
            Emmanuel: "The dashboard is not intuitive" / "I can't find
            Mariam"). Names, not just counts; one tap to Applications. */}
        <section aria-label="People waiting for you" className="mt-6 rounded-3xl border border-student-line bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-extrabold text-student-navy">
              People waiting for you ({admissions.newApplications})
            </h2>
            <Link
              href="/dss/admin/applications"
              className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl px-2 text-sm font-bold text-student-blue focus:outline-none focus-visible:ring-2 focus-visible:ring-student-blue"
            >
              Open Applications <ArrowRight size={16} aria-hidden />
            </Link>
          </div>
          {admissions.waitingPeople.length === 0 ? (
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              Nobody is waiting. The moment someone applies, their name appears here — tap
              Applications to contact, approve and enrol them.
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-student-raised">
              {admissions.waitingPeople.map((person) => (
                <li key={person.email}>
                  <Link
                    href="/dss/admin/applications"
                    className="flex min-h-[56px] flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-2 py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-student-blue hover:bg-student-blue-soft"
                  >
                    <span className="font-extrabold text-student-navy">{person.name}</span>
                    <span className="text-sm text-slate-600">
                      {person.programme} · {person.kindLabel}
                    </span>
                    <span className="text-sm text-slate-600">
                      {person.phone || person.email}
                    </span>
                    <span className="text-xs font-bold uppercase tracking-wide text-admin-outcomes">
                      {person.readinessLabel || 'Readiness check not taken'}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {admissions.newApplications > admissions.waitingPeople.length && (
            <p className="mt-2 text-sm text-slate-600">
              + {admissions.newApplications - admissions.waitingPeople.length} more in Applications.
            </p>
          )}
        </section>

        <SectionTitle tone="people">People</SectionTitle>
        <div className="mt-3 grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-4">
          <Card
            tone="people"
            href="/dss/admin/students"
            icon={<Users size={16} aria-hidden />}
            label="Students"
            value={String(students.total)}
            meaning={`${students.sprint} Sprint · ${students.flagship} Flagship · ${students.both} in both. ${students.paid} paid, ${students.comp} free (comp).`}
          />
          <Card
            tone="people"
            href="/dss/admin/applications"
            icon={<Inbox size={16} aria-hidden />}
            label="New applications"
            value={String(admissions.newApplications)}
            meaning={
              admissions.newApplications > 0
                ? 'New students waiting for you — tap to review, contact and enrol them.'
                : 'Nobody waiting. New applicants appear here the moment they apply.'
            }
          />
          <Card
            tone="people"
            href="/dss/admin/applications"
            icon={<CalendarCheck size={16} aria-hidden />}
            label="Awaiting follow-up"
            value={String(admissions.newMasterclass + admissions.newEnquiries)}
            meaning={`${admissions.newMasterclass} masterclass registrations · ${admissions.newEnquiries} enquiries · ${students.newThisWeek} students joined this week.`}
          />
          <Card
            tone="people"
            href="/dss/admin/applications"
            icon={<Inbox size={16} aria-hidden />}
            label="Enquiries this month"
            value={String(admissions.enquiriesThisMonth)}
            meaning="Applications, masterclass registrations and enquiries received this month."
          />
        </div>

        <SectionTitle tone="learning">The school in pictures</SectionTitle>
        <OverviewCharts overview={overview} />

        <SectionTitle tone="money">Money</SectionTitle>
        <div className="mt-3 grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-4">
          <Card
            tone="money"
            href="/dss/admin/money"
            icon={<Wallet size={16} aria-hidden />}
            label="Collected"
            value={unavailableSet.has('money') ? '—' : formatNairaKobo(money.collectedKobo)}
            meaning={unavailableSet.has('money') ? notYet : `DSS tuition actually paid in (instalment plans only — no SaaS money). ${formatNairaKobo(money.collectedThisMonthKobo)} of it this month. Tap for the tagged split.`}
          />
          <Card
            tone="money"
            href="/dss/admin/money"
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
            tone="money"
            href="/dss/admin/money"
            icon={<Coins size={16} aria-hidden />}
            label="Starter credits waiting"
            value={unavailableSet.has('money') ? '—' : String(money.starterCreditsAvailable)}
            meaning={unavailableSet.has('money') ? notYet : `${formatNairaKobo(money.starterCreditAvailableKobo)} of starter fees ready to credit on upgrade. ${money.starterCreditsApplied} already applied.`}
          />
          <Card
            tone="money"
            href="/dss/admin/money"
            icon={<Wallet size={16} aria-hidden />}
            label="DSS on Bachs (USD / NGN)"
            value={unavailableSet.has('money') ? '—' : `$${(money.bachsCollectedUSD ?? 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} · ₦${(money.bachsCollectedNGN ?? 0).toLocaleString('en-NG')}`}
            meaning={unavailableSet.has('money') ? notYet : `${money.bachsPaidCount ?? 0} DSS tuition payment(s) collected on Bachs, kept separate from EduVistar's Paystack rail.`}
          />
          <Card
            tone="money"
            href="#curriculum"
            icon={<BookOpen size={16} aria-hidden />}
            label="Curriculum live"
            value={`${curriculum.sprint.lessons + curriculum.flagship.lessons} lessons`}
            meaning={`Sprint: ${curriculum.sprint.published ? `${curriculum.sprint.modules} modules, ${curriculum.sprint.lessons} lessons` : 'not published'}. Flagship: ${curriculum.flagship.published ? `${curriculum.flagship.modules} modules, ${curriculum.flagship.lessons} lessons` : 'not published'}.`}
          />
        </div>

        <SectionTitle tone="learning">Learning</SectionTitle>
        <div className="mt-3 grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-4">
          <Card
            tone="learning"
            href="/dss/admin/students"
            icon={<GraduationCap size={16} aria-hidden />}
            label="Active this week"
            value={String(learning.activeStudentsThisWeek)}
            meaning="Students who finished a lesson or practised with the AI buyer this week."
          />
          <Card
            tone="learning"
            href="/dss/admin/students"
            icon={<BookOpen size={16} aria-hidden />}
            label="Lessons completed"
            value={String(learning.lessonsCompleted)}
            meaning={`${learning.lessonsThisWeek} completed this week, across all students.`}
          />
          <Card
            tone="learning"
            href="/dss/admin/assessments"
            icon={<Target size={16} aria-hidden />}
            label="Practice drills"
            value={String(drills.completed)}
            meaning={`${drills.attempted} started · ${drills.passed} passed the bar${drills.averagePercent === null ? '' : ` · average score ${drills.averagePercent}%`}.`}
          />
          <Card
            tone="learning"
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

        <SectionTitle tone="completion">Completion — target 80%</SectionTitle>
        <div className="mt-3 grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-4">
          <Card
            tone="completion"
            href="/dss/admin/students"
            icon={<Target size={16} aria-hidden />}
            label="Completion rate"
            value={completion.completionRatePercent === null ? '—' : `${completion.completionRatePercent}%`}
            meaning={`${completion.finishedLessons} of ${completion.enrolled} enrolled students finished every lesson. Target: ${completion.targetPercent}%.`}
          />
          <Card
            tone="completion"
            href="/dss/admin/students"
            icon={<BookOpen size={16} aria-hidden />}
            label="Funnel"
            value={`${completion.started} started`}
            meaning={`25%: ${completion.reached25} · 50%: ${completion.reached50} · 75%: ${completion.reached75} · finished: ${completion.finishedLessons} · certified: ${completion.certified}.`}
          />
          <Card
            tone="completion"
            href="/dss/admin/students"
            icon={<GraduationCap size={16} aria-hidden />}
            label="Needs a nudge"
            value={String(completion.inactive3Days)}
            meaning={`Inactive 3+ days with lessons unfinished. ${completion.neverStarted} enrolled but never started. Reminder triggers prepared here for follow-up.`}
          />
          <Card
            tone="completion"
            href="/dss/admin/students"
            icon={<Award size={16} aria-hidden />}
            label="Certified"
            value={String(completion.certified)}
            meaning="Students who passed certification (12 of 16) — the end of the funnel."
          />
        </div>

        <SectionTitle tone="outcomes">Outcomes</SectionTitle>
        <div className="mt-3 grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-4">
          <Card
            tone="outcomes"
            href="/dss/admin/assessments"
            icon={<Award size={16} aria-hidden />}
            label="Certified (12 of 16)"
            value={String(outcomes.certifications)}
            meaning="Graduates who passed certification and hold a verifiable certificate."
          />
          <Card
            tone="outcomes"
            href="/dss/admin/placement"
            icon={<Briefcase size={16} aria-hidden />}
            label="Ready for placement"
            value={unavailableSet.has('outcomes') ? '—' : String(outcomes.talentPoolReady)}
            meaning={`Certified and not yet placed. ${outcomes.activeEmployers} active ${outcomes.activeEmployers === 1 ? 'employer' : 'employers'} on the board.`}
          />
          <Card
            tone="outcomes"
            href="/dss/admin/placement"
            icon={<Briefcase size={16} aria-hidden />}
            label="Placements live"
            value={unavailableSet.has('outcomes') ? '—' : String(outcomes.placementsActive)}
            meaning={`${outcomes.placementsProposed} proposed · ${outcomes.placementsCompleted} completed. Employers pay students directly.`}
          />
          <Card
            tone="outcomes"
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
            <StarterLoaderPanel />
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
