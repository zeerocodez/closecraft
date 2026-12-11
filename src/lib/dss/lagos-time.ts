/**
 * Africa/Lagos wall-time helpers for DSS scheduling (11 Dec 2026).
 *
 * Root cause of the masterclass 8pm-shows-as-9pm bug: the admin form's
 * <input type="datetime-local"> sends a naive wall time ("2026-12-12T20:00",
 * no offset). The API parsed it with `new Date(...)` on the server, whose
 * timezone is UTC, so 20:00 was stored as 20:00 UTC = 21:00 Lagos. Every
 * display then faithfully showed 9pm Lagos.
 *
 * Fix: a naive datetime-local value from a DSS form is ALWAYS Lagos wall
 * time. Lagos is UTC+01:00 year-round (no daylight saving), so conversion
 * is a fixed one-hour shift — but it must happen exactly once, here.
 * Values that already carry an offset/Z are instants and pass through.
 */

export const DSS_TIME_ZONE = 'Africa/Lagos';
const LAGOS_OFFSET_MS = 60 * 60 * 1000; // UTC+01:00, no DST

const NAIVE_LOCAL = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

/**
 * Parse a DSS form datetime. Naive "YYYY-MM-DDTHH:mm" is Lagos wall time;
 * offset/Z values are taken as the instant they name. Returns null for
 * anything unparseable or impossible (e.g. 30 February).
 */
export function parseLagosDateTime(value: unknown): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value !== 'string' || !value.trim()) return null;
  const text = value.trim();
  const m = NAIVE_LOCAL.exec(text);
  if (m) {
    const [, y, mo, d, h, mi, s] = m;
    const utcMs = Date.UTC(+y, +mo - 1, +d, +h, +mi, +(s ?? 0));
    const check = new Date(utcMs);
    // Reject overflow dates Date.UTC would silently roll over.
    if (
      check.getUTCFullYear() !== +y || check.getUTCMonth() !== +mo - 1 ||
      check.getUTCDate() !== +d || check.getUTCHours() !== +h ||
      check.getUTCMinutes() !== +mi
    ) return null;
    return new Date(utcMs - LAGOS_OFFSET_MS);
  }
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** "Saturday, 12 December, 8:00 pm" — always Lagos, wherever it renders. */
export function formatLagosDateTime(value: Date | string): string {
  return new Intl.DateTimeFormat('en-NG', {
    timeZone: DSS_TIME_ZONE,
    weekday: 'long', day: 'numeric', month: 'long',
    hour: 'numeric', minute: '2-digit',
  }).format(new Date(value));
}

/** Lagos calendar day key (YYYY-MM-DD) for today/tomorrow comparisons. */
export function lagosDayKey(value: Date | string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: DSS_TIME_ZONE }).format(new Date(value));
}
