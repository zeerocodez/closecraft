import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { DssAdminOverview } from '@/lib/dss/admin-overview';
import { formatNairaKobo } from '@/lib/dss/admin-overview';
import { sharePercent } from '@/lib/dss/admin-charts';

/**
 * Graphical admin home (11 Dec 2026, Emmanuel: "Make the dashboard
 * graphical, appealing and easy to understand the data").
 *
 * Hand-rolled SVG/div bars — no chart library. Every visual carries
 * its exact numbers in text beside it (never chart-only), labels are
 * legible at 360px, empty data says so honestly, and each chart taps
 * through to the page where the work happens. People and the next
 * action stay above the charts on the overview page.
 */

const BAR_GRADIENTS = [
  'from-student-navy to-student-blue',
  'from-admin-money to-admin-money-bright',
  'from-admin-learning to-admin-learning-bright',
  'from-admin-completion to-admin-completion-bright',
  'from-admin-outcomes to-admin-outcomes-bright',
  'from-student-blue to-admin-completion-bright',
];

function ChartCard({
  title,
  meaning,
  href,
  hrefLabel,
  children,
}: {
  title: string;
  meaning: string;
  href: string;
  hrefLabel: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-3xl border border-student-line bg-white p-5 shadow-sm">
      <h3 className="text-base font-extrabold text-student-navy">{title}</h3>
      <p className="mt-0.5 text-sm leading-relaxed text-slate-600">{meaning}</p>
      <div className="mt-4">{children}</div>
      <Link
        href={href}
        className="mt-3 inline-flex min-h-[48px] items-center gap-1.5 rounded-xl px-2 text-sm font-bold text-student-blue focus:outline-none focus-visible:ring-2 focus-visible:ring-student-blue"
      >
        {hrefLabel} <ArrowRight size={16} aria-hidden />
      </Link>
    </section>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <p className="rounded-2xl border border-dashed border-student-line bg-student-canvas p-4 text-sm leading-relaxed text-slate-600">
      {text}
    </p>
  );
}

function HBar({
  label,
  value,
  percent,
  gradient,
  suffix,
}: {
  label: string;
  value: number;
  percent: number;
  gradient: string;
  suffix?: string;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-semibold text-student-navy">{label}</span>
        <span className="shrink-0 font-extrabold text-student-navy">
          {value}
          {suffix ? <span className="ml-1 text-xs font-semibold text-slate-500">{suffix}</span> : null}
        </span>
      </div>
      <div
        className="mt-1 h-4 overflow-hidden rounded-full bg-student-raised"
        role="img"
        aria-label={`${label}: ${value}${suffix ? ` (${suffix})` : ''}`}
      >
        <div
          className={`h-full rounded-full bg-gradient-to-r ${gradient}`}
          style={{ width: `${Math.max(value > 0 ? 4 : 0, Math.min(100, percent))}%` }}
        />
      </div>
    </div>
  );
}

/** Completion ring vs the 80% target. */
function TargetRing({ percent, target }: { percent: number | null; target: number }) {
  const r = 34;
  const circumference = 2 * Math.PI * r;
  const filled = percent === null ? 0 : (Math.min(100, percent) / 100) * circumference;
  const targetAngle = (target / 100) * 360 - 90;
  const targetRad = (targetAngle * Math.PI) / 180;
  const tx = 44 + (r + 6) * Math.cos(targetRad);
  const ty = 44 + (r + 6) * Math.sin(targetRad);
  return (
    <div className="flex items-center gap-4">
      <svg width="88" height="88" viewBox="0 0 88 88" role="img" aria-label={`Completion ${percent === null ? 'not measurable yet' : `${percent}%`}, target ${target}%`}>
        <circle cx="44" cy="44" r={r} fill="none" strokeWidth="10" className="stroke-student-raised" />
        <circle
          cx="44"
          cy="44"
          r={r}
          fill="none"
          strokeWidth="10"
          strokeLinecap="round"
          className="stroke-admin-completion-bright"
          strokeDasharray={`${filled} ${circumference}`}
          transform="rotate(-90 44 44)"
        />
        <circle cx={tx} cy={ty} r="4" className="fill-admin-outcomes-bright" />
        <text x="44" y="49" textAnchor="middle" className="fill-student-navy text-lg font-extrabold">
          {percent === null ? '—' : `${percent}%`}
        </text>
      </svg>
      <p className="text-sm leading-relaxed text-slate-600">
        <strong className="text-student-navy">Target: {target}%</strong> of enrolled students
        finish every lesson. The amber dot marks the target on the ring.
      </p>
    </div>
  );
}

/** Money collected vs still to collect, as a donut with exact figures. */
function MoneyDonut({ collectedKobo, outstandingKobo }: { collectedKobo: number; outstandingKobo: number }) {
  const total = collectedKobo + outstandingKobo;
  const collectedShare = sharePercent(collectedKobo, total);
  const r = 34;
  const circumference = 2 * Math.PI * r;
  const filled = collectedShare === null ? 0 : (collectedShare / 100) * circumference;
  return (
    <div className="flex items-center gap-4">
      <svg width="88" height="88" viewBox="0 0 88 88" role="img" aria-label={`Collected ${formatNairaKobo(collectedKobo)}, still to collect ${formatNairaKobo(outstandingKobo)}`}>
        <circle cx="44" cy="44" r={r} fill="none" strokeWidth="12" className="stroke-admin-outcomes-bright/40" />
        <circle
          cx="44"
          cy="44"
          r={r}
          fill="none"
          strokeWidth="12"
          strokeLinecap="round"
          className="stroke-admin-money-bright"
          strokeDasharray={`${filled} ${circumference}`}
          transform="rotate(-90 44 44)"
        />
        <text x="44" y="49" textAnchor="middle" className="fill-student-navy text-base font-extrabold">
          {collectedShare === null ? '—' : `${collectedShare}%`}
        </text>
      </svg>
      <ul className="space-y-1.5 text-sm text-slate-700">
        <li>
          <span aria-hidden className="mr-2 inline-block h-3 w-3 rounded bg-admin-money-bright" />
          Collected: <strong className="text-student-navy">{formatNairaKobo(collectedKobo)}</strong>
        </li>
        <li>
          <span aria-hidden className="mr-2 inline-block h-3 w-3 rounded bg-admin-outcomes-bright/60" />
          Still to collect:{' '}
          <strong className="text-student-navy">{formatNairaKobo(outstandingKobo)}</strong>
        </li>
      </ul>
    </div>
  );
}

export default function OverviewCharts({ overview }: { overview: DssAdminOverview }) {
  const { charts, completion, money, drills } = overview;
  const funnelEmpty = charts.funnel.every((s) => s.value === 0);
  const weeklyMax = Math.max(1, ...charts.weekly.flatMap((w) => [w.applications, w.enrolments]));
  const weeklyEmpty = charts.weekly.every((w) => w.applications === 0 && w.enrolments === 0);
  const mix = charts.programmeMix;
  const mixTotal = mix.sprint + mix.flagship + mix.starter;
  const drillTotal = charts.drillScores.reduce((sum, b) => sum + b.count, 0);
  const drillMax = Math.max(1, ...charts.drillScores.map((b) => b.count));
  const passRate = sharePercent(drills.passed, drills.completed);

  return (
    <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
      <ChartCard
        title="From application to placement"
        meaning="How far people get, step by step. The widest bar is where most people are."
        href="/dss/admin/applications"
        hrefLabel="See the people"
      >
        {funnelEmpty ? (
          <Empty text="No data yet — the first application will appear here, then enrolment, lessons, certification and placement." />
        ) : (
          <div className="space-y-3">
            {charts.funnel.map((step, i) => (
              <HBar
                key={step.label}
                label={step.label}
                value={step.value}
                percent={step.percentOfTop}
                gradient={BAR_GRADIENTS[i % BAR_GRADIENTS.length]}
                suffix={`${step.percentOfTop}%`}
              />
            ))}
          </div>
        )}
      </ChartCard>

      <ChartCard
        title="Completion vs 80% target"
        meaning={`${completion.finishedLessons} of ${completion.enrolled} enrolled students finished every lesson.`}
        href="/dss/admin/students"
        hrefLabel="See students"
      >
        {completion.enrolled === 0 ? (
          <Empty text="No enrolled students yet — completion appears here once the first student starts." />
        ) : (
          <TargetRing percent={completion.completionRatePercent} target={completion.targetPercent} />
        )}
      </ChartCard>

      <ChartCard
        title="Applications & enrolments by week"
        meaning="Last 8 weeks (Lagos time). Blue is applications, green is enrolments."
        href="/dss/admin/applications"
        hrefLabel="Open Applications"
      >
        {weeklyEmpty ? (
          <Empty text="No applications in the last 8 weeks yet — the first one will start this chart." />
        ) : (
          <>
            <div className="flex h-36 items-end gap-1.5" role="img" aria-label={charts.weekly.map((w) => `Week of ${w.label}: ${w.applications} applications, ${w.enrolments} enrolments`).join('. ')}>
              {charts.weekly.map((week) => (
                <div key={week.label} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                  <div className="flex h-28 w-full items-end justify-center gap-0.5">
                    <div
                      className="w-2.5 rounded-t bg-gradient-to-t from-student-navy to-student-blue sm:w-3.5"
                      style={{ height: `${Math.max(week.applications > 0 ? 6 : 0, (week.applications / weeklyMax) * 100)}%` }}
                      title={`${week.applications} applications`}
                    />
                    <div
                      className="w-2.5 rounded-t bg-gradient-to-t from-admin-money to-admin-money-bright sm:w-3.5"
                      style={{ height: `${Math.max(week.enrolments > 0 ? 6 : 0, (week.enrolments / weeklyMax) * 100)}%` }}
                      title={`${week.enrolments} enrolments`}
                    />
                  </div>
                  <span className="text-[11px] font-semibold text-slate-500">{week.label}</span>
                  <span className="text-[11px] font-bold text-student-navy">
                    {week.applications}/{week.enrolments}
                  </span>
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-slate-500">Numbers under each week: applications / enrolments.</p>
          </>
        )}
      </ChartCard>

      <ChartCard
        title="Money in vs money still to come"
        meaning="Tuition actually collected against instalment balances still outstanding."
        href="/dss/admin/campaigns"
        hrefLabel="See pricing & payments"
      >
        {money.collectedKobo === 0 && money.outstandingKobo === 0 ? (
          <Empty text="No tuition recorded yet — the first payment will appear here." />
        ) : (
          <MoneyDonut collectedKobo={money.collectedKobo} outstandingKobo={money.outstandingKobo} />
        )}
      </ChartCard>

      <ChartCard
        title="Programme mix"
        meaning="Students in each programme right now. A student in both routes counts in both."
        href="/dss/admin/students"
        hrefLabel="See students"
      >
        {mixTotal === 0 ? (
          <Empty text="No enrolments yet — Sprint, Flagship and Starter students will show here." />
        ) : (
          <div className="space-y-3">
            <HBar label="Career Sprint" value={mix.sprint} percent={sharePercent(mix.sprint, Math.max(mixTotal, 1)) ?? 0} gradient={BAR_GRADIENTS[0]} suffix={`${sharePercent(mix.sprint, mixTotal) ?? 0}%`} />
            <HBar label="Flagship" value={mix.flagship} percent={sharePercent(mix.flagship, Math.max(mixTotal, 1)) ?? 0} gradient={BAR_GRADIENTS[2]} suffix={`${sharePercent(mix.flagship, mixTotal) ?? 0}%`} />
            <HBar label="Starter" value={mix.starter} percent={sharePercent(mix.starter, Math.max(mixTotal, 1)) ?? 0} gradient={BAR_GRADIENTS[1]} suffix={`${sharePercent(mix.starter, mixTotal) ?? 0}%`} />
          </div>
        )}
      </ChartCard>

      <ChartCard
        title="Practice drill scores"
        meaning={
          drills.completed === 0
            ? 'How students score in AI buyer practice.'
            : `${drills.passed} of ${drills.completed} finished drills passed the bar${passRate === null ? '' : ` (${passRate}%)`}${drills.averagePercent === null ? '' : ` · average ${drills.averagePercent}%`}.`
        }
        href="/dss/admin/assessments"
        hrefLabel="See assessments"
      >
        {drillTotal === 0 ? (
          <Empty text="No scored drills yet — scores appear here once students practise." />
        ) : (
          <div className="space-y-3">
            {charts.drillScores.map((bucket, i) => (
              <HBar
                key={bucket.label}
                label={bucket.label}
                value={bucket.count}
                percent={(bucket.count / drillMax) * 100}
                gradient={BAR_GRADIENTS[(i + 2) % BAR_GRADIENTS.length]}
                suffix={`${sharePercent(bucket.count, drillTotal) ?? 0}%`}
              />
            ))}
          </div>
        )}
      </ChartCard>

      <ChartCard
        title="Cohort seats filled"
        meaning="How full each class is against its seat cap."
        href="/dss/admin/cohorts"
        hrefLabel="Open Cohorts"
      >
        {charts.cohorts.length === 0 ? (
          <Empty text="No cohorts yet — create the January cohort and seats will fill here as students pay." />
        ) : (
          <div className="space-y-3">
            {charts.cohorts.map((cohort, i) => (
              <HBar
                key={cohort.name}
                label={`${cohort.name} · starts ${new Date(cohort.startsAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Lagos' })}`}
                value={cohort.active}
                percent={sharePercent(cohort.active, cohort.cap) ?? 0}
                gradient={BAR_GRADIENTS[i % BAR_GRADIENTS.length]}
                suffix={`of ${cohort.cap} seats`}
              />
            ))}
          </div>
        )}
      </ChartCard>
    </div>
  );
}
