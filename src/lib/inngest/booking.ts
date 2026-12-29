import { inngest } from './client';

/**
 * Appointment reminder / no-show recovery dispatch (Slice B).
 *
 * Scheduling is durable (FollowUpTask rows written with the booking);
 * this sweep is the dispatcher. Every 15 minutes it claims due
 * booking tasks and sends them through the WhatsApp engine with
 * dispatch-time re-validation (see src/lib/booking/reminders.ts).
 * The daily Vercel follow-ups cron runs the same processor as a
 * backstop; the PENDING -> PROCESSING claim makes the two safe to
 * race. (Inngest cron, not vercel.json — sub-daily Vercel crons are
 * rejected on the current plan.)
 */
export const appointmentReminderSweep = inngest.createFunction(
  { id: 'appointment-reminder-sweep', triggers: [{ cron: '*/15 * * * *' }] },
  async ({ step }: { step: any }) => {
    const summary = await step.run('dispatch-due-booking-tasks', async () => {
      const { processDueBookingTasks } = await import('@/lib/booking/reminders');
      return processDueBookingTasks();
    });
    return { success: true, ...summary };
  },
);
