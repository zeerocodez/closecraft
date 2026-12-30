import { inngest } from './client';

/**
 * Inbox SLA escalation sweep.
 *
 * The under-a-minute promise is only real if somebody is told when
 * it slips: unassigned >=1m -> manager, waiting >=5m -> backup,
 * >=15m -> manager take over, once per tier per waiting episode
 * (see src/lib/inbox/escalation.ts). Every minute via Inngest —
 * sub-daily Vercel crons are rejected on the current plan.
 */
export const inboxSlaEscalationSweep = inngest.createFunction(
  { id: 'inbox-sla-escalation-sweep', triggers: [{ cron: '* * * * *' }] },
  async ({ step }: { step: any }) => {
    const summary = await step.run('escalate-waiting-enquiries', async () => {
      const { db } = await import('@/lib/db');
      const { runEscalationSweep } = await import('@/lib/inbox/escalation');
      return runEscalationSweep(db as any);
    });
    return { success: true, ...summary };
  },
);
