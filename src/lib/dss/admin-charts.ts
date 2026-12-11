/**
 * DSS admin overview chart shaping (11 Dec 2026).
 *
 * Emmanuel: "Make the dashboard graphical, appealing and easy to
 * understand the data." Pure shaping helpers for the SVG charts on
 * the admin home: every visual carries exact numbers beside it,
 * empty data stays honest, and nothing is invented. Weeks run on
 * Africa/Lagos time (UTC+1), matching the rest of the overview.
 */

const LAGOS_OFFSET_MS = 60 * 60 * 1000;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Monday 00:00 Lagos of the week containing `date`, as a UTC instant. */
export function lagosWeekStart(date: Date): Date {
  const lagos = new Date(date.getTime() + LAGOS_OFFSET_MS);
  const midnight = Date.UTC(lagos.getUTCFullYear(), lagos.getUTCMonth(), lagos.getUTCDate());
  const daysSinceMonday = (lagos.getUTCDay() + 6) % 7;
  return new Date(midnight - daysSinceMonday * 24 * 60 * 60 * 1000 - LAGOS_OFFSET_MS);
}

export type WeeklyTrendPoint = {
  label: string; // e.g. "8 Dec"
  applications: number;
  enrolments: number;
};

/** Last `weeks` Lagos weeks of applications vs enrolments, oldest first. */
export function weeklyTrend(
  applicationDates: Date[],
  enrolmentDates: Date[],
  now: Date = new Date(),
  weeks = 8,
): WeeklyTrendPoint[] {
  const currentWeek = lagosWeekStart(now).getTime();
  const points: WeeklyTrendPoint[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const start = currentWeek - i * WEEK_MS;
    const end = start + WEEK_MS;
    const inWeek = (d: Date) => d.getTime() >= start && d.getTime() < end;
    points.push({
      label: new Date(start + LAGOS_OFFSET_MS).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        timeZone: 'UTC',
      }),
      applications: applicationDates.filter(inWeek).length,
      enrolments: enrolmentDates.filter(inWeek).length,
    });
  }
  return points;
}

export type ScoreBucket = { label: string; count: number };

/** Drill score distribution in plain bands. */
export function scoreBuckets(percentages: number[]): ScoreBucket[] {
  const bands: ScoreBucket[] = [
    { label: '0–49%', count: 0 },
    { label: '50–69%', count: 0 },
    { label: '70–84%', count: 0 },
    { label: '85–100%', count: 0 },
  ];
  for (const pct of percentages) {
    if (!Number.isFinite(pct)) continue;
    if (pct < 50) bands[0].count += 1;
    else if (pct < 70) bands[1].count += 1;
    else if (pct < 85) bands[2].count += 1;
    else bands[3].count += 1;
  }
  return bands;
}

export type FunnelStep = { label: string; value: number; percentOfTop: number };

/** Applied → enrolled → started → finished → certified → placed. */
export function funnelSteps(input: {
  applied: number;
  enrolled: number;
  started: number;
  finished: number;
  certified: number;
  placed: number;
}): FunnelStep[] {
  const steps: [string, number][] = [
    ['Applied', input.applied],
    ['Enrolled', input.enrolled],
    ['Started lessons', input.started],
    ['Finished lessons', input.finished],
    ['Certified', input.certified],
    ['Placed', input.placed],
  ];
  const top = Math.max(1, input.applied, input.enrolled);
  return steps.map(([label, value]) => ({
    label,
    value,
    percentOfTop: Math.round((value / top) * 100),
  }));
}

/** Share of a total as a whole percent; null when there is no total. */
export function sharePercent(part: number, total: number): number | null {
  if (total <= 0) return null;
  return Math.round((part / total) * 100);
}
