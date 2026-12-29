'use server'

import { db } from "@/lib/db";
import { auth } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import {
  bookAppointment,
  cancelAppointment,
  getBookingSettings,
  listAvailableSlots,
  rescheduleAppointment,
  setAppointmentStatus,
  updateBookingSettings,
  type AppointmentStatus,
} from "@/lib/booking/service";
import type { BookingSettings } from "@/lib/booking/availability";

/**
 * Appointment / native booking actions (Slice B, 29 Dec 2026).
 *
 * Every action: authenticated session -> organization from the
 * session (never from the client) -> caller must be a member of that
 * organization. Lead/closer/appointment tenant checks happen again
 * inside the booking service transaction.
 *
 * There is no Google Calendar sync and no auto-generated Meet link:
 * appointments live in CloseCraft, meeting links are user-pasted, and
 * reminders are durable WhatsApp tasks (see lib/booking).
 */

async function requireMember() {
  const session = await auth();
  const organizationId = session?.organizationId;
  const userId = session?.user?.id;
  if (!organizationId || !userId) throw new Error("Unauthorized");
  const member = await db.organizationMember.findFirst({
    where: { userId, organizationId },
    select: { id: true, role: true },
  });
  if (!member) throw new Error("Unauthorized");
  return { session, organizationId, userId, member };
}

function revalidateBookingSurfaces() {
  revalidatePath('/appointments');
  revalidatePath('/rep');
  revalidatePath('/closer');
  revalidatePath('/leads');
}

export async function createAppointment(data: { title: string; startTime: string; endTime: string; leadId: string }) {
  const { organizationId, userId } = await requireMember();
  const { createAppointmentForTenant } = await import('@/lib/dal/appointment');
  const appointment = await createAppointmentForTenant({
    title: data.title,
    startTime: new Date(data.startTime),
    endTime: new Date(data.endTime),
    leadId: data.leadId,
    organizerId: userId,
    organizationId,
  });
  revalidateBookingSurfaces();
  return appointment;
}

/**
 * Calendar-sync preference (Phase 0 truth fix, 29 Dec 2026).
 *
 * There is no Google Calendar integration yet: no OAuth, no event
 * creation, no Meet links. This action previously flipped a boolean
 * and the UI claimed "Connected & Active" / "synced" — fabricated.
 * It now only saves the reminder-channel preference and always stores
 * googleCalendarConnected=false, so no surface can claim a sync that
 * does not exist. When real calendar integration ships, this is where
 * the OAuth connection state will be recorded.
 */
export async function updateGoogleCalendarIntegration(data: {
  googleCalendarConnected: boolean;
  googleCalendarEmail?: string;
  reminderChannels?: string;
}) {
  const { session, organizationId, userId } = await requireMember();

  const member = await db.organizationMember.findFirst({
    where: { userId, organizationId },
  });
  if (!member) throw new Error("Member not found");

  const updated = await db.organizationMember.update({
    where: { id: member.id },
    data: {
      // Never claim a connection that does not exist.
      googleCalendarConnected: false,
      googleCalendarEmail: data.googleCalendarEmail || session?.user?.email,
      reminderChannels: data.reminderChannels || member.reminderChannels,
    },
  });

  revalidatePath('/rep');
  revalidatePath('/closer');
  revalidatePath('/appointments');
  revalidatePath('/team');
  return { success: true, calendarSyncAvailable: false, member: updated };
}

/**
 * Book a new appointment, or reschedule/edit an existing one when
 * `id` is given. Availability windows, double-booking prevention and
 * reminder scheduling are enforced in the booking service.
 * `allowOutsideAvailability` is the explicit human override for
 * booking outside configured hours; it never overrides overlap.
 */
export async function bookOrUpdateAppointment(data: {
  id?: string;
  leadId: string;
  title: string;
  scheduledAt: string;
  durationMinutes?: number;
  meetingUrl?: string;
  notes?: string;
  closerId?: string;
  allowOutsideAvailability?: boolean;
}) {
  const { organizationId, userId } = await requireMember();
  const scheduledAt = new Date(data.scheduledAt);

  const appointment = data.id
    ? await rescheduleAppointment({
        organizationId,
        actorUserId: userId,
        appointmentId: data.id,
        scheduledAt,
        durationMinutes: data.durationMinutes,
        title: data.title,
        meetingUrl: data.meetingUrl,
        notes: data.notes,
        closerId: data.closerId,
        allowOutsideAvailability: data.allowOutsideAvailability,
      })
    : await bookAppointment({
        organizationId,
        actorUserId: userId,
        leadId: data.leadId,
        title: data.title,
        scheduledAt,
        durationMinutes: data.durationMinutes,
        meetingUrl: data.meetingUrl,
        notes: data.notes,
        closerId: data.closerId,
        allowOutsideAvailability: data.allowOutsideAvailability,
      });

  revalidateBookingSurfaces();
  return { success: true, appointment };
}

export async function rescheduleAppointmentAction(data: {
  appointmentId: string;
  scheduledAt: string;
  durationMinutes?: number;
  closerId?: string;
  allowOutsideAvailability?: boolean;
}) {
  const { organizationId, userId } = await requireMember();
  const appointment = await rescheduleAppointment({
    organizationId,
    actorUserId: userId,
    appointmentId: data.appointmentId,
    scheduledAt: new Date(data.scheduledAt),
    durationMinutes: data.durationMinutes,
    closerId: data.closerId,
    allowOutsideAvailability: data.allowOutsideAvailability,
  });
  revalidateBookingSurfaces();
  return { success: true, appointment };
}

export async function cancelAppointmentAction(appointmentId: string) {
  const { organizationId } = await requireMember();
  const appointment = await cancelAppointment({ organizationId, appointmentId });
  revalidateBookingSurfaces();
  return { success: true, appointment };
}

export async function updateAppointmentStatus(appointmentId: string, status: AppointmentStatus) {
  const { organizationId } = await requireMember();
  const appointment = await setAppointmentStatus({ organizationId, appointmentId, status });
  revalidateBookingSurfaces();
  return { success: true, appointment };
}

/**
 * Bookable slots for one closer on one local date (booking timezone,
 * Africa/Lagos by default). The closer must be a workspace member.
 */
export async function getAvailableSlots(data: {
  closerId: string;
  date: string;
  durationMinutes?: number;
  excludeAppointmentId?: string;
}) {
  const { organizationId } = await requireMember();
  const closerMember = await db.organizationMember.findFirst({
    where: { userId: data.closerId, organizationId },
    select: { id: true },
  });
  if (!closerMember) throw new Error("Assigned closer is not a member of this workspace");
  const { settings, slots } = await listAvailableSlots({
    organizationId,
    closerId: data.closerId,
    date: data.date,
    durationMinutes: data.durationMinutes,
    excludeAppointmentId: data.excludeAppointmentId,
  });
  return {
    timezone: settings.timezone,
    slotMinutes: settings.slotMinutes,
    minNoticeMinutes: settings.minNoticeMinutes,
    horizonDays: settings.horizonDays,
    slots,
  };
}

export async function getBookingSettingsAction() {
  const { organizationId, member } = await requireMember();
  const settings = await getBookingSettings(organizationId);
  return {
    settings,
    canEdit: member.role === 'OWNER' || member.role === 'ADMIN',
  };
}

/** Availability settings are workspace policy: OWNER/ADMIN only. */
export async function updateBookingSettingsAction(settings: BookingSettings) {
  const { organizationId, member } = await requireMember();
  if (member.role !== 'OWNER' && member.role !== 'ADMIN') {
    throw new Error("Only a workspace owner or admin can change booking hours.");
  }
  const saved = await updateBookingSettings(organizationId, settings);
  revalidatePath('/appointments');
  return { success: true, settings: saved };
}
