/**
 * Lead Recovery Agent (AG-1) — production wiring.
 *
 * Binds the pure service (service.ts) to the real substrate: the Prisma
 * singleton, draftReply, sendWhatsAppMessage, sendTransactionalEmail,
 * the entitlement assert + metering governor, per-workspace AI
 * settings, and the workspace subscription operational check. Every
 * entry point is failure-isolated: the agent must never break lead
 * ingestion, a webhook, or a cron tick.
 */

import { db } from '@/lib/db';
import { getAiSettings } from '@/lib/ai/settings';
import { draftReply } from '@/lib/ai/draftReply';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import {
  findApprovedLeadRecoveryTemplates,
  verifyApprovedTemplate,
} from '@/lib/whatsapp/templates';
import { sendTransactionalEmail } from '@/lib/email';
import {
  assertEntitlementLimit,
  recordMeteredUsage,
} from '@/lib/billing/entitlements';
import { getOrCreateWorkspaceSubscription } from '@/lib/payments/subscription';
import {
  maybeStartLeadRecoveryChain,
  runLeadRecoveryExecutor,
  approveAgentAction,
  rejectAgentAction,
  handleInboundReply,
  applyLeadRecoveryKillSwitch,
  type LeadRecoveryDeps,
} from './service';

export const leadRecoveryDeps: LeadRecoveryDeps = {
  now: () => new Date(),
  getAiSettings: async (organizationId) => {
    const settings = await getAiSettings(organizationId);
    // Tenant automation kill switch: paused automation means the agent
    // is off, whatever its own toggle says (chain start + executor
    // both read this gate; pending approvals are cancelled on flip).
    return { leadRecoveryAgent: settings.leadRecoveryAgent && !settings.automationPaused };
  },
  assertEntitlement: async (organizationId, resource) => {
    await assertEntitlementLimit(organizationId, resource);
  },
  recordUsage: async (params) => {
    await recordMeteredUsage(params);
  },
  draftReply: (input) => draftReply(input),
  sendWhatsApp: (params) => sendWhatsAppMessage(params),
  // Approved-template registry: out-of-24h touches only. Both lookups
  // are failure-isolated (missing table = no template = the agent's
  // pre-registry email fallback), and verification fails closed.
  findApprovedWhatsAppTemplates: (organizationId, wabaId) =>
    findApprovedLeadRecoveryTemplates(db as any, organizationId, wabaId),
  verifyApprovedWhatsAppTemplate: (params) => verifyApprovedTemplate(db as any, params),
  sendEmail: (params) => sendTransactionalEmail(params),
  getSubscriptionOperational: async (organizationId) => {
    const sub = await getOrCreateWorkspaceSubscription(organizationId);
    return !!sub.isOperational;
  },
};

/** Called at the end of RevenueEngine.processNewLead (same Inngest run
 *  as qualification). Never throws into the ingestion path. */
export async function maybeStartLeadRecoveryForLead(leadId: string): Promise<void> {
  try {
    const result = await maybeStartLeadRecoveryChain(db as any, leadRecoveryDeps, leadId);
    if (result.started) {
      console.log(`[LeadRecoveryAgent] First response queued for lead ${leadId} (${result.reason})`);
    }
  } catch (err) {
    console.error('[LeadRecoveryAgent] chain start failed (lead processing unaffected):', err);
  }
}

/** Engine cron tick: materialise / expire / send-window / resume. */
export async function runLeadRecoveryTick() {
  try {
    const result = await runLeadRecoveryExecutor(db as any, leadRecoveryDeps);
    if (
      result.materialized + result.expired + result.sentFromWindow + result.paused + result.resumed + result.stopped >
      0
    ) {
      console.log('[LeadRecoveryAgent] executor tick:', result);
    }
    return result;
  } catch (err) {
    console.error('[LeadRecoveryAgent] executor tick failed:', err);
    return null;
  }
}

export async function approveLeadRecoveryAction(params: {
  organizationId: string;
  userId: string;
  actionId: string;
  editedText?: string;
}) {
  return approveAgentAction(db as any, leadRecoveryDeps, params);
}

export async function rejectLeadRecoveryAction(params: {
  organizationId: string;
  userId: string;
  actionId: string;
  reason?: string;
}) {
  return rejectAgentAction(db as any, leadRecoveryDeps, params);
}

/** WhatsApp webhook hook: a prospect reply stops the agent for the
 *  lead and hands the conversation to a human. Never throws. */
export async function handleLeadRecoveryInboundReply(organizationId: string, leadId: string): Promise<void> {
  try {
    await handleInboundReply(db as any, leadRecoveryDeps, { organizationId, leadId });
  } catch (err) {
    console.error('[LeadRecoveryAgent] inbound hand-off failed:', err);
  }
}

/** Settings kill switch: cancel everything pending for the workspace. */
export async function cancelLeadRecoveryForOrg(organizationId: string): Promise<void> {
  try {
    await applyLeadRecoveryKillSwitch(db as any, organizationId);
  } catch (err) {
    console.error('[LeadRecoveryAgent] kill switch failed:', err);
  }
}
