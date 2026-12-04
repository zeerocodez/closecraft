import { inngest } from '@/lib/inngest/client';
import { db } from '@/lib/db';
import { evaluateSignalAutomations } from './service';

/**
 * Signal automations engine (AG-2) — Inngest shell.
 *
 * Trigger and function id are unchanged. The evaluation itself lives in
 * ./service.ts, which reads the real Lead/Deal records (tenant-scoped)
 * and never invents a figure: a created deal carries the source lead's
 * recorded estimatedValue, and a lead without one gets no deal.
 *
 * (Pre-AG-2 this handler evaluated hard-coded thresholds against the raw
 * event payload and created deals with a hard-coded five-million-naira
 * amount — the Agentic Platform Plan's standing counterexample. There is no
 * WorkflowRule model in the schema; the platform's native signal rules
 * are the pair the service implements and the Automations page documents.)
 */
export const executeAutomations = inngest.createFunction(
  { id: 'execute-automations-engine', triggers: [{ event: 'revenue/signal.evaluated' }] },
  async ({ event, step }: { event: any; step: any }) => {
    const { leadId, organizationId, buyingIntent } = event.data ?? {};

    const result = await step.run('evaluate-rules', async () =>
      evaluateSignalAutomations(db, { leadId, organizationId, buyingIntent })
    );

    return { success: true, ...result };
  }
);
