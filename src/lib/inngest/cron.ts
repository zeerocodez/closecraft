// @ts-nocheck
import { inngest } from './client';
import { db } from '@/lib/db';

// Cron Job: Detect Revenue Leaks (e.g. deals stuck in PROPOSAL for > 7 days)
export const detectRevenueLeaks = inngest.createFunction(
  { id: 'detect-revenue-leaks', triggers: [{ cron: '0 0 * * *' }] }, // Runs every day at midnight
  async ({ step }) => {
    
    // Find all Deals in PROPOSAL stage that haven't been updated in 7 days
    const staleDate = new Date();
    staleDate.setDate(staleDate.getDate() - 7);

    const stalledDeals = await step.run('fetch-stalled-deals', async () => {
      return await db.deal.findMany({
        where: {
          stage: 'PROPOSAL',
          updatedAt: { lte: staleDate },
        },
        include: { lead: true }
      });
    });

    // Create a RevenueLeak for each stalled deal
    for (const deal of stalledDeals) {
      await step.run(`process-leak-${deal.id}`, async () => {
        // Check if we already logged a leak for this deal recently
        const existingLeak = await db.revenueLeak.findFirst({
          where: { leadId: deal.leadId, status: 'OPEN', type: 'STALLED_OPPORTUNITY' }
        });

        if (!existingLeak) {
          // Log the leak
          await db.revenueLeak.create({
            data: {
              type: 'STALLED_OPPORTUNITY',
              description: 'Deal stuck in PROPOSAL for over 7 days.',
              severity: 'HIGH',
              status: 'OPEN',
              organizationId: deal.organizationId,
              leadId: deal.leadId,
            }
          });

          // Create a high-priority action for the rep to follow up
          await db.revenueAction.create({
            data: {
              type: 'FOLLOW_UP',
              reason: 'Revenue Leak Detected: Deal is stalled.',
              priority: 95,
              recommendedActor: 'HUMAN',
              status: 'PENDING',
              source: 'SYSTEM',
              organizationId: deal.organizationId,
              leadId: deal.leadId,
            }
          });
        }
      });
    }

    return { success: true, processed: stalledDeals.length };
  }
);

// Cron Job: Meta token lifecycle — refresh tenant Meta tokens before their
// 60-day expiry so Lead Ads connections never die silently.
export const metaTokenLifecycle = inngest.createFunction(
  { id: 'meta-token-lifecycle', triggers: [{ cron: '30 2 * * *' }] }, // Daily at 02:30
  async ({ step }) => {
    const { runMetaTokenLifecycle } = await import('@/lib/integrations/meta/tokenLifecycle');
    const summary = await step.run('refresh-due-meta-tokens', async () => runMetaTokenLifecycle());
    return { success: true, ...summary };
  }
);

// Cron Job: Fulfilment SLA monitor (W-1) — flags concierge project
// requests that have sat unassigned past the 30-minute assignment SLA.
// The monitor itself already existed in growth/matching; until now its
// only caller was a manual operator route, so breaches were found by
// luck. Runs every 15 minutes so a breach is marked within one cycle.
export const fulfilmentSlaMonitor = inngest.createFunction(
  { id: 'fulfilment-sla-monitor', triggers: [{ cron: '*/15 * * * *' }] },
  async ({ step }) => {
    const { monitorProjectRequestSlas } = await import('@/lib/growth/matching');
    const report = await step.run('monitor-project-request-slas', async () => monitorProjectRequestSlas());
    return { success: true, ...report };
  }
);

// Cron Job: Trial lifecycle sweep (Funnel C1) — sends the trial
// activation drip (CC-11/12/13) plus the trial-ending (CC-03) and
// trial-ended (CC-04) emails that previously were never dispatched.
// Runs daily at 08:00 UTC (09:00 WAT). Every send is once-only per
// organization via the transactional email log, and eligibility is
// re-checked at dispatch time so converted workspaces exit silently.
export const trialLifecycleSweep = inngest.createFunction(
  { id: 'trial-lifecycle-sweep', triggers: [{ cron: '0 8 * * *' }] },
  async ({ step }) => {
    const { runTrialLifecycleSweep } = await import('@/lib/marketing/trialLifecycle');
    const summary = await step.run('run-trial-lifecycle-sweep', async () => runTrialLifecycleSweep());
    // Paid retention (30 Dec 2026): renewal/grace/win-back for paying
    // clients on manual billing, once per moment per paid period.
    const { runPaidLifecycleSweep } = await import('@/lib/marketing/paidLifecycle');
    const paid = await step.run('run-paid-lifecycle-sweep', async () => runPaidLifecycleSweep());
    return { success: true, ...summary, paid };
  }
);
