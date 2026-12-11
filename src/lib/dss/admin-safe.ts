/**
 * Failure isolation for DSS admin pages (11 Dec 2026).
 *
 * The Email Previews tab crashed to the plain error page (ref
 * 1167011925) because one unguarded query — the transactional email
 * log, whose table has no migration in this repo — took the whole
 * page down. Same family as the overview crash earlier that day.
 *
 * Rule: one bad query degrades its card/section to an honest
 * "not available yet"; it never crashes the page, and raw database
 * errors are never shown to Emmanuel.
 */

export type SafeResult<T> = { value: T; unavailable: boolean };

export async function safeAdminQuery<T>(
  label: string,
  fallback: T,
  run: () => Promise<T>,
): Promise<SafeResult<T>> {
  try {
    return { value: await run(), unavailable: false };
  } catch (err) {
    console.error(`[dss-admin] ${label} unavailable:`, err);
    return { value: fallback, unavailable: true };
  }
}

export const ADMIN_NOT_AVAILABLE =
  'Not available yet — this part of the school records is still being set up. Everything else on this page is live.';
