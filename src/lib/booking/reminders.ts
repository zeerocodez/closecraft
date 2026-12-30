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

  let result = await sendWhatsAppMessage({
    organizationId: task.organizationId,
    leadId: task.leadId,
    recipientPhone: task.lead.phone,
    text: payload.message,
    senderType: 'AI',
  });

  // Outside the 24h service window free-form text cannot deliver —
  // exactly when a 24h-before reminder fires. Fall back to an APPROVED
  // APPOINTMENT_REMINDER template on the connected WABA (registry is
  // re-checked inside sendWhatsAppMessage). No approved template =
  // honest FAILED, visible in the thread, never a claimed send.
  if (!result.success && /24-hour|service window/i.test(result.error || '')) {
    try {
      const org = await db.organization.findUnique({
        where: { id: task.organizationId },
        select: { name: true, whatsappBusinessAccountId: true },
      });
      const template = org?.whatsappBusinessAccountId
        ? await (db as any).whatsAppTemplate.findFirst({
            where: {
              organizationId: task.organizationId,
              wabaId: org.whatsappBusinessAccountId,
              status: 'APPROVED',
              purpose: 'APPOINTMENT_REMINDER',
            },
            orderBy: { createdAt: 'asc' },
          }).catch(() => null)
        : null;
      if (template) {
        const leadRow = await db.lead.findUnique({
          where: { id: task.leadId }, select: { name: true },
        }).catch(() => null);
        const when = appointment.scheduledAt.toLocaleString('en-NG', {
          timeZone: 'Africa/Lagos', weekday: 'short', day: 'numeric', month: 'short',
          hour: 'numeric', minute: '2-digit',
        });
        const values: Record<string, string> = {
          lead_first_name: (leadRow?.name || 'there').split(/\s+/)[0],
          lead_name: leadRow?.name || 'there',
          business_name: org?.name || '',
          appointment_time: when,
        };
        const params = Array.isArray(template.bodyParams) ? template.bodyParams : [];
        const components = params.length
          ? [{ type: 'body', parameters: params.map((bp: any) => ({ type: 'text', text: values[String(bp?.key || '')] || when })) }]
          : [];
        result = await sendWhatsAppMessage({
          organizationId: task.organizationId,
          leadId: task.leadId,
          recipientPhone: task.lead.phone,
          messageType: 'template',
          templateName: template.name,
          templateLanguage: template.language,
          templateComponents: components,
          text: payload.message,
          senderType: 'AI',
        });
      }
    } catch (err) {
      console.error('[booking-reminders] template fallback failed:', err);
    }
  }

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
