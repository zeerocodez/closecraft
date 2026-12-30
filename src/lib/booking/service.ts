/**
 * Native booking service (Slice B, 29 Dec 2026).
 *
 * One write path for book / reschedule / cancel / status so every
 * surface (appointments page, rep dashboard) gets the same guarantees:
 *
 * - Tenant isolation: lead, closer and appointment are all re-checked
 *   against the caller's organization inside the transaction.
 * - No double-booking: writes for one closer are serialised with a
 *   Postgres transaction-scoped advisory lock, then overlap is checked
 *   against active appointments before insert/update. Two concurrent
 *   requests for the same closer cannot both pass the overlap check.
 * - Availability: the start must sit inside the workspace's booking
 *   windows (Africa/Lagos by default) unless the caller explicitly
 *   overrides with allowOutsideAvailability. Overlap is never
 *   overridable.
 * - Reminders are durable FollowUpTask rows created in the same
 *   transaction as the booking (see reminders.ts for dispatch via the
 *   Inngest sweep + daily cron backstop). Reschedule/cancel cancels
 *   the pending rows and, for reschedule, writes fresh ones.
 * - No-show recovery is bounded: at most two recovery touches per
 *   appointment, ever, and dispatch re-checks opt-out and whether the
 *   lead has since rebooked.
 *
 * No Google Calendar sync exists; googleEventId is always null and a
 * meeting link is only ever one the user pasted themselves.
 */
import { db } from '@/lib/db';
import {
  ACTIVE_APPOINTMENT_STATUSES,
  BookingSettings,
  checkWithinAvailability,
  formatInTimezone,
  generateSlots,
  intervalsOverlap,
  parseBookingSettings,
  validateBookingSettings,
} from './availability';

export const REMINDER_TASK_TYPE = 'APPOINTMENT_REMINDER';
export const NO_SHOW_RECOVERY_TASK_TYPE = 'APPOINTMENT_NO_SHOW_RECOVERY';
export const BOOKING_TASK_TYPES = [REMINDER_TASK_TYPE, NO_SHOW_RECOVERY_TASK_TYPE] as const;

/** Hard cap on no-show recovery touches per appointment. */
export const MAX_NO_SHOW_RECOVERY_TOUCHES = 2;
const NO_SHOW_RECOVERY_DELAYS_MINUTES = [2 * 60, 26 * 60];

export type AppointmentStatus =
  | 'SCHEDULED' | 'CONFIRMED' | 'COMPLETED' | 'NO_SHOW' | 'CANCELLED';

export interface BookingTaskPayload {
  v: 1;
  kind: 'REMINDER' | 'NO_SHOW_RECOVERY';
  appointmentId: string;
  /** ISO start the task was scheduled against; dispatch refuses if the
   *  appointment has since moved (stale-task guard). */
  scheduledAtIso: string;
  offsetMinutes?: number;
  message: string;
}

export function encodeBookingTaskPayload(payload: BookingTaskPayload): string {
  return JSON.stringify(payload);
}

export function decodeBookingTaskPayload(reason: string | null): BookingTaskPayload | null {
  if (!reason) return null;
  try {
    const parsed = JSON.parse(reason) as BookingTaskPayload;
    if (parsed && parsed.v === 1 && typeof parsed.appointmentId === 'string') return parsed;
  } catch {
    // Not one of ours (legacy free-text reason).
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */

export async function getBookingSettings(organizationId: string): Promise<BookingSettings> {
  const org = await db.organization.findUnique({
    where: { id: organizationId },
    select: { aiSettings: true },
  });
  return parseBookingSettings(org?.aiSettings);
}

export async function updateBookingSettings(
  organizationId: string,
  settings: BookingSettings,
): Promise<BookingSettings> {
  const clean = parseBookingSettings(settings);
  const error = validateBookingSettings(clean);
  if (error) throw new Error(error);
  // Preserve sibling keys in aiSettings (AI toggles live there too).
  const org = await db.organization.findUnique({
    where: { id: organizationId },
    select: { aiSettings: true },
  });
  const existing =
    org?.aiSettings && typeof org.aiSettings === 'object' && !Array.isArray(org.aiSettings)
      ? (org.aiSettings as Record<string, unknown>)
      : {};
  await db.organization.update({
    where: { id: organizationId },
    data: { aiSettings: JSON.parse(JSON.stringify({ ...existing, booking: clean })) },
  });
  return clean;
}

/* ------------------------------------------------------------------ */
/* Slots                                                               */
/* ------------------------------------------------------------------ */

export async function listAvailableSlots(params: {
  organizationId: string;
  closerId: string;
  /** Local date "YYYY-MM-DD" in the booking timezone. */
  date: string;
  durationMinutes?: number;
  excludeAppointmentId?: string;
}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(params.date)) throw new Error('Invalid date.');
  const settings = await getBookingSettings(params.organizationId);
  const duration = params.durationMinutes ?? settings.defaultDurationMinutes;
  // Busy window: fetch a generous UTC span around the local date.
  const dayStart = new Date(`${params.date}T00:00:00.000Z`);
  const busyRows = await db.appointment.findMany({
    where: {
      organizationId: params.organizationId,
      closerId: params.closerId,
      status: { in: [...ACTIVE_APPOINTMENT_STATUSES] },
      scheduledAt: {
        gte: new Date(dayStart.getTime() - 24 * 60 * 60_000),
        lt: new Date(dayStart.getTime() + 48 * 60 * 60_000),
      },
      ...(params.excludeAppointmentId ? { id: { not: params.excludeAppointmentId } } : {}),
    },
    select: { scheduledAt: true, durationMinutes: true },
  });
  const busy = busyRows.map((row) => ({
    start: row.scheduledAt,
    end: new Date(row.scheduledAt.getTime() + row.durationMinutes * 60_000),
  }));
  return {
    settings,
    durationMinutes: duration,
    slots: generateSlots({ date: params.date, settings, durationMinutes: duration, busy }),
  };
}

/* ------------------------------------------------------------------ */
/* Writes                                                              */
/* ------------------------------------------------------------------ */

type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];

/**
 * Serialise booking writes per (organization, closer). The lock is
 * transaction-scoped, so it releases on commit/rollback and works
 * through PgBouncer transaction pooling.
 */
async function lockCloserCalendar(tx: Tx, organizationId: string, closerId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`booking:${organizationId}:${closerId}`}))`;
}

async function assertNoOverlap(
  tx: Tx,
  params: {
    organizationId: string;
    closerId: string;
    start: Date;
    durationMinutes: number;
    excludeAppointmentId?: string;
  },
) {
  const end = new Date(params.start.getTime() + params.durationMinutes * 60_000);
  // Candidates that could overlap: start before our end, and not so
  // early that even a long appointment would have finished. Duration
  // is capped at 480 minutes on write, so 12h look-back is safe.
  const candidates = await tx.appointment.findMany({
    where: {
      organizationId: params.organizationId,
      closerId: params.closerId,
      status: { in: [...ACTIVE_APPOINTMENT_STATUSES] },
      scheduledAt: {
        gte: new Date(params.start.getTime() - 12 * 60 * 60_000),
        lt: end,
      },
      ...(params.excludeAppointmentId ? { id: { not: params.excludeAppointmentId } } : {}),
    },
    select: { id: true, scheduledAt: true, durationMinutes: true, title: true },
  });
  const clash = candidates.find((c) =>
    intervalsOverlap(
      params.start, end,
      c.scheduledAt, new Date(c.scheduledAt.getTime() + c.durationMinutes * 60_000),
    ),
  );
  if (clash) {
    throw new Error(
      'That time clashes with another appointment for this closer. Pick a different slot.',
    );
  }
}

function reminderMessage(params: {
  leadName: string;
  title: string | null;
  start: Date;
  timezone: string;
  meetingUrl: string | null;
  offsetMinutes: number;
}): string {
  const when = formatInTimezone(params.start, params.timezone);
  const firstName = params.leadName.split(' ')[0] || params.leadName;
  const lines = [
    `Hi ${firstName}, a reminder about your appointment${params.title ? ` "${params.title}"` : ''} on ${when}.`,
  ];
  if (params.meetingUrl) lines.push(`Meeting link: ${params.meetingUrl}`);
  lines.push('Reply here if you need to reschedule.');
  return lines.join('\n');
}

async function scheduleReminderTasks(
  tx: Tx,
  params: {
    organizationId: string;
    leadId: string;
    leadName: string;
    appointmentId: string;
    title: string | null;
    start: Date;
    meetingUrl: string | null;
    settings: BookingSettings;
    now: Date;
  },
) {
  {
    const payload: BookingTaskPayload = {
      v: 1,
      kind: 'REMINDER',
      appointmentId: params.appointmentId,
      scheduledAtIso: params.start.toISOString(),
      offsetMinutes: Math.max(0, Math.round((params.start.getTime() - params.now.getTime()) / 60_000)),
      message: reminderMessage({
        leadName: params.leadName,
        title: params.title,
        start: params.start,
        timezone: params.settings.timezone,
        meetingUrl: params.meetingUrl,
        offsetMinutes: 0,
      }).replace('a reminder about your appointment', 'your appointment is booked for'),
    };
    await tx.followUpTask.create({
      data: {
        actionType: REMINDER_TASK_TYPE,
        scheduledFor: new Date(params.now.getTime() + 60_000),
        status: 'PENDING',
        reason: encodeBookingTaskPayload(payload),
        organizationId: params.organizationId,
        leadId: params.leadId,
      },
    });
  }
  for (const offsetMinutes of params.settings.reminderOffsetsMinutes) {
    const scheduledFor = new Date(params.start.getTime() - offsetMinutes * 60_000);
    // A reminder whose moment has already passed is not queued late;
    // the manual WhatsApp button remains for same-day bookings.
    if (scheduledFor.getTime() <= params.now.getTime()) continue;
    const payload: BookingTaskPayload = {
      v: 1,
      kind: 'REMINDER',
      appointmentId: params.appointmentId,
      scheduledAtIso: params.start.toISOString(),
      offsetMinutes,
      message: reminderMessage({
        leadName: params.leadName,
        title: params.title,
        start: params.start,
        timezone: params.settings.timezone,
        meetingUrl: params.meetingUrl,
        offsetMinutes,
      }),
    };
    await tx.followUpTask.create({
      data: {
        actionType: REMINDER_TASK_TYPE,
        scheduledFor,
        status: 'PENDING',
        reason: encodeBookingTaskPayload(payload),
        organizationId: params.organizationId,
        leadId: params.leadId,
      },
    });
  }
}

/** Cancel pending booking tasks (reminders + recovery) for one appointment. */
async function cancelPendingBookingTasks(
  tx: Tx,
  params: { organizationId: string; leadId: string; appointmentId: string },
) {
  const pending = await tx.followUpTask.findMany({
    where: {
      organizationId: params.organizationId,
      leadId: params.leadId,
      actionType: { in: [...BOOKING_TASK_TYPES] },
      status: 'PENDING',
    },
    select: { id: true, reason: true },
  });
  const ids = pending
    .filter((t) => decodeBookingTaskPayload(t.reason)?.appointmentId === params.appointmentId)
    .map((t) => t.id);
  if (ids.length > 0) {
    await tx.followUpTask.updateMany({
      where: { id: { in: ids }, organizationId: params.organizationId, status: 'PENDING' },
      data: { status: 'CANCELLED' },
    });
  }
  return ids.length;
}

async function countRecoveryTasks(
  tx: Tx,
  params: { organizationId: string; leadId: string; appointmentId: string },
): Promise<number> {
  const rows = await tx.followUpTask.findMany({
    where: {
      organizationId: params.organizationId,
      leadId: params.leadId,
      actionType: NO_SHOW_RECOVERY_TASK_TYPE,
    },
    select: { reason: true },
  });
  return rows.filter(
    (t) => decodeBookingTaskPayload(t.reason)?.appointmentId === params.appointmentId,
  ).length;
}

function cleanDuration(value: number | undefined, settings: BookingSettings): number {
  const duration = value ?? settings.defaultDurationMinutes;
  if (!Number.isFinite(duration) || duration < 5 || duration > 480) {
    throw new Error('Duration must be between 5 and 480 minutes.');
  }
  return Math.round(duration);
}

function cleanMeetingUrl(value: string | undefined | null): string | null {
  const url = value?.trim();
  if (!url) return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('Meeting link must be a valid URL.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Meeting link must start with http:// or https://');
  }
  return url;
}

export interface BookAppointmentInput {
  organizationId: string;
  actorUserId: string;
  leadId: string;
  title?: string;
  scheduledAt: Date;
  durationMinutes?: number;
  meetingUrl?: string;
  notes?: string;
  closerId?: string;
  allowOutsideAvailability?: boolean;
}

export async function bookAppointment(input: BookAppointmentInput) {
  const settings = await getBookingSettings(input.organizationId);
  const durationMinutes = cleanDuration(input.durationMinutes, settings);
  const meetingUrl = cleanMeetingUrl(input.meetingUrl);
  if (Number.isNaN(input.scheduledAt.getTime())) throw new Error('Invalid appointment time.');
  if (!input.allowOutsideAvailability) {
    const check = checkWithinAvailability({
      start: input.scheduledAt, durationMinutes, settings,
    });
    if (!check.ok) throw new Error(check.reason);
  } else if (input.scheduledAt.getTime() <= Date.now()) {
    throw new Error('Appointment time must be in the future.');
  }

  return db.$transaction(async (tx) => {
    const lead = await tx.lead.findFirst({
      where: { id: input.leadId, organizationId: input.organizationId },
      select: { id: true, name: true, assignedUserId: true },
    });
    if (!lead) throw new Error('Lead not found or unauthorized');

    const closerId = input.closerId || lead.assignedUserId || input.actorUserId;
    const closerMember = await tx.organizationMember.findFirst({
      where: { userId: closerId, organizationId: input.organizationId },
      select: { id: true },
    });
    if (!closerMember) throw new Error('Assigned closer is not a member of this workspace');

    await lockCloserCalendar(tx, input.organizationId, closerId);
    await assertNoOverlap(tx, {
      organizationId: input.organizationId,
      closerId,
      start: input.scheduledAt,
      durationMinutes,
    });

    const appointment = await tx.appointment.create({
      data: {
        title: input.title?.trim() || `Sales call with ${lead.name}`,
        scheduledAt: input.scheduledAt,
        durationMinutes,
        status: 'SCHEDULED',
        meetingUrl,
        notes: input.notes?.trim() || null,
        googleEventId: null,
        reminderSent: false,
        leadId: lead.id,
        organizationId: input.organizationId,
        closerId,
      },
    });

    await scheduleReminderTasks(tx, {
      organizationId: input.organizationId,
      leadId: lead.id,
      leadName: lead.name,
      appointmentId: appointment.id,
      title: appointment.title,
      start: appointment.scheduledAt,
      meetingUrl,
      settings,
      now: new Date(),
    });

    // Reflect the booking on the lead without downgrading a won/lost lead.
    await tx.lead.updateMany({
      where: { id: lead.id, organizationId: input.organizationId, status: { notIn: ['WON', 'LOST'] } },
      data: { status: 'SCHEDULED' },
    });
    return appointment;
  });
}

export interface RescheduleAppointmentInput {
  organizationId: string;
  actorUserId: string;
  appointmentId: string;
  scheduledAt: Date;
  durationMinutes?: number;
  title?: string;
  meetingUrl?: string;
  notes?: string;
  closerId?: string;
  allowOutsideAvailability?: boolean;
}

export async function rescheduleAppointment(input: RescheduleAppointmentInput) {
  const settings = await getBookingSettings(input.organizationId);
  if (Number.isNaN(input.scheduledAt.getTime())) throw new Error('Invalid appointment time.');

  return db.$transaction(async (tx) => {
    const existing = await tx.appointment.findFirst({
      where: { id: input.appointmentId, organizationId: input.organizationId },
      include: { lead: { select: { id: true, name: true } } },
    });
    if (!existing) throw new Error('Appointment not found or unauthorized');
    if (existing.status === 'CANCELLED' || existing.status === 'COMPLETED') {
      throw new Error(`A ${existing.status.toLowerCase()} appointment cannot be rescheduled. Book a new one instead.`);
    }

    const durationMinutes = cleanDuration(
      input.durationMinutes ?? existing.durationMinutes, settings,
    );
    const meetingUrl =
      input.meetingUrl === undefined ? existing.meetingUrl : cleanMeetingUrl(input.meetingUrl);
    const closerId = input.closerId || existing.closerId || input.actorUserId;
    const closerMember = await tx.organizationMember.findFirst({
      where: { userId: closerId, organizationId: input.organizationId },
      select: { id: true },
    });
    if (!closerMember) throw new Error('Assigned closer is not a member of this workspace');

    if (!input.allowOutsideAvailability) {
      const check = checkWithinAvailability({
        start: input.scheduledAt, durationMinutes, settings,
      });
      if (!check.ok) throw new Error(check.reason);
    } else if (input.scheduledAt.getTime() <= Date.now()) {
      throw new Error('Appointment time must be in the future.');
    }

    await lockCloserCalendar(tx, input.organizationId, closerId);
    await assertNoOverlap(tx, {
      organizationId: input.organizationId,
      closerId,
      start: input.scheduledAt,
      durationMinutes,
      excludeAppointmentId: existing.id,
    });

    const appointment = await tx.appointment.update({
      where: { id: existing.id },
      data: {
        title: input.title?.trim() || existing.title,
        scheduledAt: input.scheduledAt,
        durationMinutes,
        meetingUrl,
        notes: input.notes === undefined ? existing.notes : input.notes.trim() || null,
        closerId,
        status: 'SCHEDULED',
        reminderSent: false,
      },
    });

    // Old reminders/recovery point at the old time: cancel, then queue
    // fresh reminders against the new start.
    await cancelPendingBookingTasks(tx, {
      organizationId: input.organizationId,
      leadId: existing.leadId,
      appointmentId: existing.id,
    });
    await scheduleReminderTasks(tx, {
      organizationId: input.organizationId,
      leadId: existing.leadId,
      leadName: existing.lead.name,
      appointmentId: appointment.id,
      title: appointment.title,
      start: appointment.scheduledAt,
      meetingUrl,
      settings,
      now: new Date(),
    });

    return appointment;
  });
}

export async function cancelAppointment(params: {
  organizationId: string;
  appointmentId: string;
}) {
  return db.$transaction(async (tx) => {
    const existing = await tx.appointment.findFirst({
      where: { id: params.appointmentId, organizationId: params.organizationId },
      select: { id: true, leadId: true, status: true },
    });
    if (!existing) throw new Error('Appointment not found or unauthorized');
    if (existing.status === 'CANCELLED') return existing;
    const appointment = await tx.appointment.update({
      where: { id: existing.id },
      data: { status: 'CANCELLED' },
    });
    await cancelPendingBookingTasks(tx, {
      organizationId: params.organizationId,
      leadId: existing.leadId,
      appointmentId: existing.id,
    });
    return appointment;
  });
}

/**
 * Status transitions with side effects:
 * - CANCELLED / COMPLETED: pending reminders stop.
 * - NO_SHOW: reminders stop; bounded recovery touches are queued
 *   (max two per appointment ever, only with a phone and no opt-out;
 *   dispatch re-checks both, plus rebooking).
 * - SCHEDULED / CONFIRMED from NO_SHOW/CANCELLED is refused here —
 *   rebooking goes through reschedule/book so overlap and reminders
 *   are re-established properly.
 */
export async function setAppointmentStatus(params: {
  organizationId: string;
  appointmentId: string;
  status: AppointmentStatus;
}) {
  if (params.status === 'CANCELLED') {
    return cancelAppointment(params);
  }
  const settings = await getBookingSettings(params.organizationId);
  return db.$transaction(async (tx) => {
    const existing = await tx.appointment.findFirst({
      where: { id: params.appointmentId, organizationId: params.organizationId },
      include: {
        lead: { select: { id: true, name: true, phone: true, optedOutOfMarketing: true } },
      },
    });
    if (!existing) throw new Error('Appointment not found or unauthorized');

    if (existing.status === 'CANCELLED') {
      throw new Error('A cancelled appointment cannot change status. Book a new one instead.');
    }
    if (
      (params.status === 'SCHEDULED' || params.status === 'CONFIRMED') &&
      (existing.status === 'CANCELLED' || existing.status === 'NO_SHOW' || existing.status === 'COMPLETED')
    ) {
      throw new Error('Use Reschedule to move this appointment so availability and reminders are checked again.');
    }

    const appointment = await tx.appointment.update({
      where: { id: existing.id },
      data: { status: params.status },
    });

    if (params.status === 'COMPLETED' || params.status === 'NO_SHOW') {
      await cancelPendingBookingTasks(tx, {
        organizationId: params.organizationId,
        leadId: existing.leadId,
        appointmentId: existing.id,
      });
    }

    if (params.status === 'NO_SHOW' && existing.status !== 'NO_SHOW') {
      const already = await countRecoveryTasks(tx, {
        organizationId: params.organizationId,
        leadId: existing.leadId,
        appointmentId: existing.id,
      });
      const remaining = Math.max(0, MAX_NO_SHOW_RECOVERY_TOUCHES - already);
      const canContact = Boolean(existing.lead.phone) && !existing.lead.optedOutOfMarketing;
      if (canContact) {
        const firstName = existing.lead.name.split(' ')[0] || existing.lead.name;
        for (const delayMinutes of NO_SHOW_RECOVERY_DELAYS_MINUTES.slice(0, remaining)) {
          const payload: BookingTaskPayload = {
            v: 1,
            kind: 'NO_SHOW_RECOVERY',
            appointmentId: existing.id,
            scheduledAtIso: existing.scheduledAt.toISOString(),
            message:
              `Hi ${firstName}, sorry we missed you at our appointment on ` +
              `${formatInTimezone(existing.scheduledAt, settings.timezone)}. ` +
              'Reply here with a time that works and we will rebook you.',
          };
          await tx.followUpTask.create({
            data: {
              actionType: NO_SHOW_RECOVERY_TASK_TYPE,
              scheduledFor: new Date(Date.now() + delayMinutes * 60_000),
              status: 'PENDING',
              reason: encodeBookingTaskPayload(payload),
              organizationId: params.organizationId,
              leadId: existing.leadId,
            },
          });
        }
      }
    }

    return appointment;
  });
}
