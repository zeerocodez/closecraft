/**
 * Native booking availability core (Slice B, 29 Dec 2026).
 *
 * Pure logic, no imports: weekly availability windows in a named IANA
 * timezone (default Africa/Lagos), slot generation, and overlap checks.
 * Kept dependency-free so it can be unit-tested directly and reused by
 * the server actions, the booking service, and the UI.
 *
 * Settings are stored as JSON under `Organization.aiSettings.booking`
 * (no schema change). Parsing is defensive: anything malformed falls
 * back to the defaults below rather than breaking booking.
 */

export interface AvailabilityWindow {
  /** 0 = Sunday … 6 = Saturday, in the booking timezone. */
  dayOfWeek: number;
  /** "HH:MM" 24h local wall time. */
  start: string;
  /** "HH:MM" 24h local wall time, after start. */
  end: string;
}

export interface BookingSettings {
  timezone: string;
  windows: AvailabilityWindow[];
  /** Slot grid step in minutes. */
  slotMinutes: number;
  /** Default appointment length in minutes. */
  defaultDurationMinutes: number;
  /** Quiet gap kept around existing appointments when offering slots. */
  bufferMinutes: number;
  /** Earliest a slot may start, minutes from now. */
  minNoticeMinutes: number;
  /** How far ahead slots may be booked, in days. */
  horizonDays: number;
  /** Reminder offsets before the appointment, in minutes. */
  reminderOffsetsMinutes: number[];
}

export const DEFAULT_BOOKING_SETTINGS: BookingSettings = {
  timezone: 'Africa/Lagos',
  windows: [1, 2, 3, 4, 5].map((dayOfWeek) => ({
    dayOfWeek,
    start: '09:00',
    end: '17:00',
  })),
  slotMinutes: 30,
  defaultDurationMinutes: 30,
  bufferMinutes: 0,
  minNoticeMinutes: 60,
  horizonDays: 30,
  reminderOffsetsMinutes: [24 * 60, 60],
};

export const ACTIVE_APPOINTMENT_STATUSES = ['SCHEDULED', 'CONFIRMED'] as const;

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidTime(value: unknown): value is string {
  return typeof value === 'string' && TIME_RE.test(value);
}

export function timeToMinutes(value: string): number {
  const [h, m] = value.split(':').map(Number);
  return h * 60 + m;
}

export function minutesToTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function isValidTimezone(value: unknown): value is string {
  if (typeof value !== 'string' || !value) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function parseWindows(raw: unknown): AvailabilityWindow[] | null {
  if (!Array.isArray(raw)) return null;
  const windows: AvailabilityWindow[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') return null;
    const w = item as Record<string, unknown>;
    if (
      typeof w.dayOfWeek !== 'number' ||
      !Number.isInteger(w.dayOfWeek) ||
      w.dayOfWeek < 0 ||
      w.dayOfWeek > 6 ||
      !isValidTime(w.start) ||
      !isValidTime(w.end) ||
      timeToMinutes(w.end) <= timeToMinutes(w.start)
    ) {
      return null;
    }
    windows.push({ dayOfWeek: w.dayOfWeek, start: w.start, end: w.end });
  }
  return windows;
}

/**
 * Parse booking settings out of the raw `Organization.aiSettings` JSON
 * (or a bare booking object). Unknown/malformed pieces fall back to
 * defaults piece by piece; a malformed windows list falls back whole,
 * so a half-saved config can never silently open or close the calendar.
 */
export function parseBookingSettings(raw: unknown): BookingSettings {
  const defaults = DEFAULT_BOOKING_SETTINGS;
  let source: Record<string, unknown> = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    source =
      obj.booking && typeof obj.booking === 'object' && !Array.isArray(obj.booking)
        ? (obj.booking as Record<string, unknown>)
        : obj;
  }
  const windows = parseWindows(source.windows);
  const offsets = Array.isArray(source.reminderOffsetsMinutes)
    ? [...new Set(source.reminderOffsetsMinutes.filter(
        (n): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= 7 * 24 * 60,
      ).map((n) => Math.round(n)))].sort((a, b) => b - a)
    : null;
  return {
    timezone: isValidTimezone(source.timezone) ? source.timezone : defaults.timezone,
    windows: windows ?? defaults.windows.map((w) => ({ ...w })),
    slotMinutes: clampInt(source.slotMinutes, defaults.slotMinutes, 5, 240),
    defaultDurationMinutes: clampInt(
      source.defaultDurationMinutes, defaults.defaultDurationMinutes, 5, 480,
    ),
    bufferMinutes: clampInt(source.bufferMinutes, defaults.bufferMinutes, 0, 240),
    minNoticeMinutes: clampInt(source.minNoticeMinutes, defaults.minNoticeMinutes, 0, 7 * 24 * 60),
    horizonDays: clampInt(source.horizonDays, defaults.horizonDays, 1, 365),
    reminderOffsetsMinutes: offsets && offsets.length > 0 ? offsets : [...defaults.reminderOffsetsMinutes],
  };
}

/** Validate a settings patch from the UI; returns an error string or null. */
export function validateBookingSettings(settings: BookingSettings): string | null {
  if (!isValidTimezone(settings.timezone)) return 'Unknown timezone.';
  if (!Array.isArray(settings.windows) || settings.windows.length === 0) {
    return 'Add at least one availability window.';
  }
  if (!parseWindows(settings.windows)) {
    return 'Each window needs a day and an end time after its start time.';
  }
  // Reject overlapping windows on the same day: slot generation would
  // otherwise offer the same start twice.
  const byDay = new Map<number, AvailabilityWindow[]>();
  for (const w of settings.windows) {
    const list = byDay.get(w.dayOfWeek) ?? [];
    list.push(w);
    byDay.set(w.dayOfWeek, list);
  }
  for (const list of byDay.values()) {
    const sorted = [...list].sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));
    for (let i = 1; i < sorted.length; i++) {
      if (timeToMinutes(sorted[i].start) < timeToMinutes(sorted[i - 1].end)) {
        return 'Availability windows on the same day must not overlap.';
      }
    }
  }
  return null;
}

/**
 * Offset (ms) of `timeZone` from UTC at the given instant:
 * local wall time = UTC + offset.
 */
export function timezoneOffsetMs(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  // Truncate to seconds: the formatter has no millisecond part.
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/**
 * Convert a local wall date+time ("2026-12-30", "09:30") in `timeZone`
 * to the UTC instant. Two-pass so DST transitions resolve correctly.
 */
export function zonedTimeToUtc(date: string, time: string, timeZone: string): Date {
  if (!DATE_RE.test(date) || !isValidTime(time)) {
    throw new Error(`Invalid local date/time: ${date} ${time}`);
  }
  const [y, mo, d] = date.split('-').map(Number);
  const minutes = timeToMinutes(time);
  const wallAsUtc = Date.UTC(y, mo - 1, d, Math.floor(minutes / 60), minutes % 60);
  let utc = wallAsUtc - timezoneOffsetMs(new Date(wallAsUtc), timeZone);
  utc = wallAsUtc - timezoneOffsetMs(new Date(utc), timeZone);
  return new Date(utc);
}

/** Local calendar date ("YYYY-MM-DD") of an instant in `timeZone`. */
export function zonedDateString(instant: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(instant);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Weekday (0=Sun) of a local calendar date; timezone-independent. */
export function weekdayOfDate(date: string): number {
  const [y, mo, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
}

export interface BusyInterval {
  start: Date;
  end: Date;
}

export function intervalsOverlap(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return aStart.getTime() < bEnd.getTime() && bStart.getTime() < aEnd.getTime();
}

export interface BookingSlot {
  /** UTC ISO instant the appointment would start. */
  startIso: string;
  /** UTC ISO instant it would end. */
  endIso: string;
  /** Local wall time label in the booking timezone, "HH:MM". */
  localTime: string;
}

/**
 * Generate bookable slots for one local date. A slot must fit fully
 * inside an availability window, respect minimum notice and the booking
 * horizon, and not overlap a busy interval (expanded by the buffer).
 */
export function generateSlots(params: {
  date: string;
  settings: BookingSettings;
  durationMinutes: number;
  busy: BusyInterval[];
  now?: Date;
}): BookingSlot[] {
  const { date, settings, durationMinutes, busy } = params;
  const now = params.now ?? new Date();
  if (!DATE_RE.test(date)) return [];
  const duration = clampInt(durationMinutes, settings.defaultDurationMinutes, 5, 480);
  const earliest = now.getTime() + settings.minNoticeMinutes * 60_000;
  const latest = now.getTime() + settings.horizonDays * 24 * 60 * 60_000;
  const weekday = weekdayOfDate(date);
  const bufferMs = settings.bufferMinutes * 60_000;
  const slots: BookingSlot[] = [];

  const windows = settings.windows
    .filter((w) => w.dayOfWeek === weekday)
    .sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));

  for (const window of windows) {
    const windowStart = timeToMinutes(window.start);
    const windowEnd = timeToMinutes(window.end);
    for (let startMin = windowStart; startMin + duration <= windowEnd; startMin += settings.slotMinutes) {
      const localTime = minutesToTime(startMin);
      const start = zonedTimeToUtc(date, localTime, settings.timezone);
      const end = new Date(start.getTime() + duration * 60_000);
      if (start.getTime() < earliest || start.getTime() > latest) continue;
      const blocked = busy.some((b) =>
        intervalsOverlap(
          start, end,
          new Date(b.start.getTime() - bufferMs),
          new Date(b.end.getTime() + bufferMs),
        ),
      );
      if (blocked) continue;
      slots.push({ startIso: start.toISOString(), endIso: end.toISOString(), localTime });
    }
  }
  return slots;
}

/**
 * Is [start, start+duration) inside one availability window on its
 * local day, and within notice/horizon? Used to validate a booking
 * server-side so a hand-crafted request cannot book outside hours.
 */
export function checkWithinAvailability(params: {
  start: Date;
  durationMinutes: number;
  settings: BookingSettings;
  now?: Date;
}): { ok: true } | { ok: false; reason: string } {
  const { start, durationMinutes, settings } = params;
  const now = params.now ?? new Date();
  if (Number.isNaN(start.getTime())) return { ok: false, reason: 'Invalid appointment time.' };
  if (start.getTime() < now.getTime() + settings.minNoticeMinutes * 60_000) {
    return {
      ok: false,
      reason: `Appointments need at least ${settings.minNoticeMinutes} minutes' notice.`,
    };
  }
  if (start.getTime() > now.getTime() + settings.horizonDays * 24 * 60 * 60_000) {
    return { ok: false, reason: `Appointments can be booked at most ${settings.horizonDays} days ahead.` };
  }
  const localDate = zonedDateString(start, settings.timezone);
  const weekday = weekdayOfDate(localDate);
  const end = new Date(start.getTime() + durationMinutes * 60_000);
  // The whole appointment must sit inside a single window on that
  // local day (no spanning past closing time or across midnight).
  if (zonedDateString(end, settings.timezone) !== localDate && end.getTime() !== zonedTimeToUtc(localDate, '00:00', settings.timezone).getTime() + 24 * 60 * 60_000) {
    return { ok: false, reason: 'Appointment must start and end on the same day.' };
  }
  const fits = settings.windows
    .filter((w) => w.dayOfWeek === weekday)
    .some((w) => {
      const windowStart = zonedTimeToUtc(localDate, w.start, settings.timezone);
      const windowEnd = zonedTimeToUtc(localDate, w.end, settings.timezone);
      return start.getTime() >= windowStart.getTime() && end.getTime() <= windowEnd.getTime();
    });
  if (!fits) {
    return {
      ok: false,
      reason: `That time is outside booking hours (${settings.timezone}). Pick an available slot or tick "book outside hours" to override.`,
    };
  }
  return { ok: true };
}

/** Human label like "Tue 30 Dec 2026, 09:30 (Africa/Lagos)". */
export function formatInTimezone(instant: Date, timeZone: string): string {
  const formatted = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(instant);
  return `${formatted} (${timeZone})`;
}
