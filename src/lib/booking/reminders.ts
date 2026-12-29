/**
 * Dispatch for durable booking tasks (appointment reminders and
 * bounded no-show recovery), Slice B 29 Dec 2026.
 *
 * Scheduling is durable: book/reschedule write FollowUpTask rows in
 * the same transaction as the appointment. Dispatch runs from two
 * triggers — the Inngest sweep (every 15 minutes, src/lib/inngest/
 * booking.ts) and the daily Vercel follow-ups cron as backstop — and
 * is safe under both racing: a task is claimed PENDING -> PROCESSING
 * with a conditional update before anything is sent, so exactly one
 * dispatcher wins.
 *
 * Every send re-validates at dispatch time: the appointment still
 * belongs to the task's organization and lead, is still active (or
 * still NO_SHOW for recovery, with no newer active booking), still
 * starts at the time the task was scheduled against, and the lead
 * has a phone and has not opted out. A stale task is cancelled, never
 * sent. WhatsApp delivery itself (24h window, template rules, pilot
 * dry-run) is enforced by sendWhatsAppMessage; its delivery status
 * is what we record — we never claim a send that did not happen.
 */
import { db } from '@/lib/db';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import {
  BOOKING_TASK_TYPES,
  decodeBookingTaskPayload,
} from './service';
import { ACTIVE_APPOINTMENT_STATUSES } from './availability';

const STALE_PROCESSING_MINUTES = 15;

export interface BookingDispatchSummary {
  claimed: number;
  sent: number;
  cancelled: number;
  failed: number;
  reclaimed: number;
}

export async function processDueBookingTasks(
  limit = 50,
  now = new Date(),
): Promise<BookingDispatchSummary> {
  const summary: BookingDispatchSummary = {
    claimed: 0, sent: 0, cancelled: 0, failed: 0, reclaimed: 0,
  };

  // A dispatcher that died mid-send leaves PROCESSING rows; return
  // stale ones to PENDING so the next sweep retries them once.
  const reclaimed = await db.followUpTask.updateMany({
    where: {
      actionType: { in: [...BOOKING_TASK_TYPES] },
      status: 'PROCESSING',
      updatedAt: { lt: new Date(now.getTime() - STALE_PROCESSING_MINUTES * 60_000) },
    },
    data: { status: 'PENDING' },
  });
  summary.reclaimed = reclaimed.count;

  const due = await db.followUpTask.findMany({
    where: {
      actionType: { in: [...BOOKING_TASK_TYPES] },
      status: 'PENDING',
      scheduledFor: { lte: now },
    },
    orderBy: { scheduledFor: 'asc' },
    take: limit,
    select: { id: true },
  });

  for (const { id } of due) {
    const claim = await db.followUpTask.updateMany({
      where: { id, status: 'PENDING' },
      data: { status: 'PROCESSING' },
    });
    if (claim.count !== 1) continue; // another dispatcher won
    summary.claimed += 1;

    try {
      const outcome = await dispatchOne(id, now);
      summary[outcome] += 1;
    } catch (error) {
      console.error(`[booking-reminders] task ${id} failed:`, error);
      await db.followUpTask.updateMany({
        where: { id, status: 'PROCESSING' },
        data: { status: 'FAILED' },
      });
      summary.failed += 1;
    }
  }

  return summary;
}

async function finish(id: string, status: 'EXECUTED' | 'CANCELLED' | 'FAILED') {
  await db.followUpTask.updateMany({
    where: { id, status: 'PROCESSING' },
    data: { status },
  });
}

async function dispatchOne(
  taskId: string,
  now: Date,
): Promise<'sent' | 'cancelled' | 'failed'> {
  const task = await db.followUpTask.findUnique({
    where: { id: taskId },
    include: {
      lead: {
        select: { id: true, phone: true, optedOutOfMarketing: true, organizationId: true },
      },
    },
  });
  if (!task) return 'cancelled';

  const payload = decodeBookingTaskPayload(task.reason);
  if (!payload || !task.lead.phone || task.lead.optedOutOfMarketing) {
    await finish(taskId, 'CANCELLED');
    return 'cancelled';
  }
  // Tenant isolation at dispatch: lead must belong to the task's org.
  if (task.lead.organizationId !== task.organizationId) {
    await finish(taskId, 'CANCELLED');
    return 'cancelled';
  }

  const appointment = await db.appointment.findFirst({
    where: { id: payload.appointmentId, organizationId: task.organizationId },
    select: { id: true, leadId: true, status: true, scheduledAt: true },
  });
  if (!appointment || appointment.leadId !== task.leadId) {
    await finish(taskId, 'CANCELLED');
    return 'cancelled';
  }
  // Stale-task guard: the appointment moved after this task was
  // queued (reschedule normally cancels it; this is the backstop).
  if (appointment.scheduledAt.toISOString() !== payload.scheduledAtIso) {
    await finish(taskId, 'CANCELLED');
    return 'cancelled';
  }

  if (payload.kind === 'REMINDER') {
    if (!(ACTIVE_APPOINTMENT_STATUSES as readonly string[]).includes(appointment.status)) {
      await finish(taskId, 'CANCELLED');
      return 'cancelled';
    }
    // Too late to be useful (dispatcher was down past the start).
    if (appointment.scheduledAt.getTime() <= now.getTime()) {
      await finish(taskId, 'CANCELLED');
      return 'cancelled';
    }
  } else {
    // NO_SHOW_RECOVERY: only while still a no-show and the lead has
    // not already rebooked something active.
    if (appointment.status !== 'NO_SHOW') {
      await finish(taskId, 'CANCELLED');
      return 'cancelled';
    }
    const rebooked = await db.appointment.findFirst({
      where: {
        organizationId: task.organizationId,
        leadId: task.leadId,
        status: { in: [...ACTIVE_APPOINTMENT_STATUSES] },
        scheduledAt: { gt: now },
      },
      select: { id: true },
    });
    if (rebooked) {
      await finish(taskId, 'CANCELLED');
      return 'cancelled';
    }
  }

  const result = await sendWhatsAppMessage({
    organizationId: task.organizationId,
    leadId: task.leadId,
    recipientPhone: task.lead.phone,
    text: payload.message,
    senderType: 'AI',
  });

  if (result.success || result.deliveryStatus === 'DRY_RUN_LOGGED') {
    // DRY_RUN_LOGGED = pilot mode recorded it without external send;
    // the task is done either way and must not retry into a duplicate.
    await finish(taskId, 'EXECUTED');
    if (
      payload.kind === 'REMINDER' &&
      (result.deliveryStatus === 'SENT' || result.deliveryStatus === 'DELIVERED')
    ) {
      await db.appointment.updateMany({
        where: { id: appointment.id, organizationId: task.organizationId },
        data: { reminderSent: true },
      });
    }
    return 'sent';
  }

  if (result.deliveryStatus === 'CANCELLED') {
    await finish(taskId, 'CANCELLED');
    return 'cancelled';
  }
  await finish(taskId, 'FAILED');
  return 'failed';
}
