import { db } from "@/lib/db";
import { bookAppointment } from "@/lib/booking/service";

/**
 * Tenant-scoped appointment reads/writes.
 *
 * Previously this module wrote `startTime`/`endTime`/`organizerId`
 * fields that do not exist on the Appointment model (hidden behind
 * @ts-nocheck), so createAppointment failed at runtime. Writes now go
 * through the booking service, which enforces availability, overlap
 * prevention and reminder scheduling.
 */
export async function getAppointmentsForTenant(organizationId: string) {
  return db.appointment.findMany({
    where: { organizationId },
    include: {
      lead: true,
      closer: true,
    },
    orderBy: { scheduledAt: 'asc' },
  });
}

export async function createAppointmentForTenant(data: {
  title: string;
  startTime: Date;
  endTime: Date;
  leadId: string;
  organizerId: string;
  organizationId: string;
}) {
  const durationMinutes = Math.round(
    (data.endTime.getTime() - data.startTime.getTime()) / 60_000,
  );
  return bookAppointment({
    organizationId: data.organizationId,
    actorUserId: data.organizerId,
    leadId: data.leadId,
    title: data.title,
    scheduledAt: data.startTime,
    durationMinutes,
    closerId: data.organizerId,
  });
}
