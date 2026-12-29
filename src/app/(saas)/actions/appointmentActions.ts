'use server'

import { db } from "@/lib/db";
import { auth } from "@/lib/auth";
import { revalidatePath } from "next/cache";

export async function createAppointment(data: { title: string; startTime: string; endTime: string; leadId: string }) {
  const session = await auth();
  const organizationId = (session as any)?.organizationId;
  const organizerId = session?.user?.id;
  if (!organizationId || !organizerId) throw new Error("Unauthorized");

  const { createAppointmentForTenant } = await import('@/lib/dal/appointment');

  const appointment = await createAppointmentForTenant({
    title: data.title,
    startTime: new Date(data.startTime),
    endTime: new Date(data.endTime),
    leadId: data.leadId,
    organizerId,
    organizationId
  });

  revalidatePath('/appointments');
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
  const session = await auth();
  const organizationId = (session as any)?.organizationId;
  const userId = session?.user?.id;
  if (!organizationId || !userId) throw new Error("Unauthorized");

  const member = await db.organizationMember.findFirst({
    where: { userId, organizationId }
  });
  if (!member) throw new Error("Member not found");

  const updated = await db.organizationMember.update({
    where: { id: member.id },
    data: {
      // Never claim a connection that does not exist.
      googleCalendarConnected: false,
      googleCalendarEmail: data.googleCalendarEmail || session?.user?.email,
      reminderChannels: data.reminderChannels || member.reminderChannels
    }
  });

  revalidatePath('/rep');
  revalidatePath('/closer');
  revalidatePath('/appointments');
  revalidatePath('/team');
  return { success: true, calendarSyncAvailable: false, member: updated };
}

export async function bookOrUpdateAppointment(data: {
  id?: string;
  leadId: string;
  title: string;
  scheduledAt: string;
  durationMinutes?: number;
  meetingUrl?: string;
  notes?: string;
  closerId?: string;
}) {
  const session = await auth();
  const organizationId = (session as any)?.organizationId;
  const userId = session?.user?.id;
  if (!organizationId || !userId) throw new Error("Unauthorized");

  const lead = await db.lead.findFirst({
    where: { id: data.leadId, organizationId }
  });
  if (!lead) throw new Error("Lead not found or unauthorized");

  const effectiveCloserId = data.closerId || lead.assignedUserId || userId;

  // The assigned closer must be a member of this workspace.
  if (data.closerId) {
    const closerMember = await db.organizationMember.findFirst({
      where: { userId: data.closerId, organizationId },
      select: { id: true },
    });
    if (!closerMember) throw new Error("Assigned closer is not a member of this workspace");
  }

  // Phase 0 truth fix: no fabricated Google Meet URL and no fake
  // googleEventId. A meeting link exists only if the user supplied a
  // real one; appointments live in CloseCraft until real calendar
  // integration ships.
  const meetingUrl = data.meetingUrl?.trim() ? data.meetingUrl.trim() : null;

  let appointment;
  if (data.id) {
    // Tenant isolation: the appointment being updated must belong to
    // this workspace (previously update-by-id had no org check, so a
    // guessed id from another workspace could be overwritten).
    const existing = await db.appointment.findFirst({
      where: { id: data.id, organizationId },
      select: { id: true },
    });
    if (!existing) throw new Error("Appointment not found or unauthorized");

    appointment = await db.appointment.update({
      where: { id: data.id },
      data: {
        title: data.title,
        scheduledAt: new Date(data.scheduledAt),
        durationMinutes: data.durationMinutes || 30,
        meetingUrl,
        notes: data.notes,
        closerId: effectiveCloserId
      }
    });
  } else {
    appointment = await db.appointment.create({
      data: {
        title: data.title,
        scheduledAt: new Date(data.scheduledAt),
        durationMinutes: data.durationMinutes || 30,
        meetingUrl,
        notes: data.notes,
        leadId: data.leadId,
        organizationId,
        closerId: effectiveCloserId,
        googleEventId: null
      }
    });

    await db.lead.update({
      where: { id: data.leadId },
      data: { status: 'SCHEDULED' }
    });
  }

  revalidatePath('/appointments');
  revalidatePath('/rep');
  revalidatePath('/closer');
  revalidatePath('/leads');
  return { success: true, appointment };
}

export async function updateAppointmentStatus(appointmentId: string, status: 'SCHEDULED' | 'CONFIRMED' | 'COMPLETED' | 'NO_SHOW' | 'CANCELLED') {
  const session = await auth();
  const organizationId = (session as any)?.organizationId;
  if (!organizationId) throw new Error("Unauthorized");

  const appointment = await db.appointment.findFirst({
    where: { id: appointmentId, organizationId }
  });
  if (!appointment) throw new Error("Appointment not found");

  const updated = await db.appointment.update({
    where: { id: appointmentId },
    data: { status }
  });

  revalidatePath('/appointments');
  revalidatePath('/rep');
  revalidatePath('/closer');
  return { success: true, appointment: updated };
}
