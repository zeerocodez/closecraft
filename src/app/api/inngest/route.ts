import { serve } from 'inngest/next';
import { inngest } from '@/lib/inngest/client';
import { processNewLead } from '@/lib/inngest/functions';
import { detectRevenueLeaks, metaTokenLifecycle, fulfilmentSlaMonitor, trialLifecycleSweep } from '@/lib/inngest/cron';
import { gradeSubmission } from '@/lib/inngest/dss';
import { processBillingEvent } from '@/lib/inngest/billing';
import { executeAutomations } from '@/lib/automations/engine';
import { closecraftWelcomeSequence } from '@/lib/inngest/marketing';
import { appointmentReminderSweep } from '@/lib/inngest/booking';
import { inboxSlaEscalationSweep } from '@/lib/inngest/inbox';

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [
    processNewLead,
    detectRevenueLeaks,
    metaTokenLifecycle,
    fulfilmentSlaMonitor,
    trialLifecycleSweep,
    gradeSubmission,
    processBillingEvent,
    executeAutomations,
    closecraftWelcomeSequence,
    appointmentReminderSweep,
    inboxSlaEscalationSweep,
  ],
});
