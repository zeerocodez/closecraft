/**
 * Truthful loader result wording (11 Dec 2026). The old message —
 * "refreshed 0 / 24" — meant 0 modules / 24 lessons but read as
 * "0 of 24 refreshed", so a successful refresh looked like a failure.
 * Every count is now labelled: lessons updated with new content,
 * lessons already up to date, and anything newly created.
 */
export type LoaderSummaryLike = {
  created: { modules: number; lessons: number };
  updated: { modules: number; lessons: number };
  unchanged?: { modules: number; lessons: number };
  totals: { modules: number; lessons: number };
};

export function formatLoaderSummary(name: string, s: LoaderSummaryLike): string {
  const unchangedLessons =
    s.unchanged?.lessons ?? s.totals.lessons - s.created.lessons - s.updated.lessons;
  const parts: string[] = [];
  if (s.updated.lessons > 0) {
    parts.push(
      `${s.updated.lessons} of ${s.totals.lessons} lessons updated with the latest content`,
    );
  }
  if (unchangedLessons > 0) {
    parts.push(`${unchangedLessons} already up to date`);
  }
  if (s.created.lessons > 0) {
    parts.push(`${s.created.lessons} lessons created`);
  }
  if (s.created.modules > 0) {
    parts.push(`${s.created.modules} modules created`);
  }
  if (s.updated.modules > 0) {
    parts.push(`${s.updated.modules} modules updated`);
  }
  const detail = parts.length > 0 ? parts.join(' · ') : 'everything already up to date';
  return `${name} curriculum is live: ${s.totals.modules} modules, ${s.totals.lessons} lessons. ${detail}.`;
}
