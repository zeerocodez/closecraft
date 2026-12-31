import { NextResponse } from 'next/server';
import { logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import { requireIntegrationManager } from '@/lib/integrations/whatsapp/config';
import {
  clampFirstResponseSlaMinutes,
  getAiSettings,
  updateAiSettings,
} from '@/lib/ai/settings';
import { buildOwnershipChecklist } from '@/lib/guardrails/ownership';
import { summarizeFirstResponseSla, type FirstResponseSlaRow } from '@/lib/guardrails/sla';
import { writeSensitiveAuditLog } from '@/lib/guardrails/audit';

/**
 * Guardrails + client ownership + respond SLA (Slice C, 29 Dec 2026).
 *
 * GET  -> ownership checklist (client owns Page/IG/ad account/WABA/
 *         data; revocable access), first-response SLA summary for the
 *         last 30 days, automation kill-switch state, AI meter vs cap,
 *         and recent sensitive-action audit entries.
 * PATCH -> { automationPaused?: boolean, firstResponseSlaMinutes?: number }
 *         Flipping the kill switch ON cancels every pending Lead
 *         Recovery Agent approval for the workspace. Every change is
 *         audit-logged with the actor.
 *
 * Tenant isolation: organisation comes from the session via the
 * integration-manager guard (Owner/Admin/Manager/SUPER_ADMIN), never
 * from the request. No token material is ever returned.
 */

const SLA_WINDOW_DAYS = 30;
const SLA_LEAD_CAP = 500;
const SENSITIVE_ACTIONS = [
  'AUTOMATION_KILL_SWITCH_CHANGED',
  'FIRST_RESPONSE_SLA_CHANGED',
  'AI_SETTINGS_CHANGED',
  'META_INTEGRATION_DISCONNECTED',
  'META_PAGE_TOGGLED',
  'META_FORM_TOGGLED',
  'META_LEADS_IMPORTED',
  'WHATSAPP_CONNECTED',
  'WHATSAPP_DISCONNECTED',
  'DATA_SUBJECT_EXPORT_SINGLE',
  'DATA_SUBJECT_EXPORT_ALL',
  'LEAD_RECOVERY_APPROVED',
  'LEAD_RECOVERY_REJECTED',
  'LEAD_RECOVERY_KILL_SWITCH',
];

export async function GET() {
  const guard = await requireIntegrationManager();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }
  const { organizationId } = guard;

  try {
    const since = new Date(Date.now() - SLA_WINDOW_DAYS * 24 * 60 * 60 * 1000);
    const [
      settings,
      org,
      metaIntegration,
      activePages,
      activeAdAccounts,
      leadCount,
      member,
      slaLeads,
      auditEntries,
    ] = await Promise.all([
      getAiSettings(organizationId),
      db.organization.findUnique({
        where: { id: organizationId },
        select: {
          whatsappNumber: true,
          whatsappPhoneNumberId: true,
          whatsappBusinessAccountId: true,
          whatsappAccessToken: true,
        },
      }),
      db.metaIntegration.findUnique({
        where: { organizationId },
        select: { status: true, businessPortfolioName: true },
      }),
      db.metaConnectedPage.findMany({
        where: { organizationId, isActive: true },
        select: { pageId: true, pageName: true },
      }),
      db.metaAdAccount.findMany({
        where: { organizationId, isActive: true },
        select: { adAccountId: true, name: true },
      }),
      db.lead.count({ where: { organizationId } }),
      db.organizationMember.findFirst({
        where: { organizationId, userId: guard.userId },
        select: { role: true },
      }),
      db.lead.findMany({
        where: {
          organizationId,
          createdAt: { gte: since },
          // No response is owed after STOP; excluding opted-out leads
          // keeps the SLA from punishing compliance.
          optedOutOfMarketing: false,
        },
        select: { id: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: SLA_LEAD_CAP,
      }),
      db.auditLog.findMany({
        where: { organizationId, action: { in: SENSITIVE_ACTIONS } },
        select: {
          id: true,
          action: true,
          actorId: true,
          actorType: true,
          resourceType: true,
          resourceId: true,
          reason: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
    ]);

    // First real outbound response per lead: SENT/DELIVERED only.
    // Dry-run logs, failed and cancelled attempts never reached the
    // prospect and must not count as a response.
    const leadIds = slaLeads.map((l) => l.id);
    const firstResponseByLead = new Map<string, Date>();
    if (leadIds.length > 0) {
      const outbound = await db.message.findMany({
        where: {
          senderType: { in: ['HUMAN', 'AI'] },
          status: { in: ['SENT', 'DELIVERED'] },
          conversation: { organizationId, leadId: { in: leadIds } },
        },
        select: { createdAt: true, conversation: { select: { leadId: true } } },
        orderBy: { createdAt: 'asc' },
        take: 5000,
      });
      for (const msg of outbound) {
        const leadId = msg.conversation.leadId;
        if (!firstResponseByLead.has(leadId)) {
          firstResponseByLead.set(leadId, msg.createdAt);
        }
      }
    }

    const slaRows: FirstResponseSlaRow[] = slaLeads.map((lead) => ({
      leadId: lead.id,
      leadCreatedAt: lead.createdAt,
      firstResponseAt: firstResponseByLead.get(lead.id) ?? null,
    }));
    const sla = summarizeFirstResponseSla(slaRows, settings.firstResponseSlaMinutes, new Date());

    // AI meter vs hard cap (failure-isolated: guardrails surface must
    // still render if billing reads hiccup; meter shown as null then).
    let aiMeter: {
      planCode: string;
      used: number;
      cap: number;
      credits: number;
      periodKey: string;
      isOperational: boolean;
    } | null = null;
    try {
      const { getWorkspaceEntitlementsAndUsage } = await import('@/lib/billing/entitlements');
      const info = await getWorkspaceEntitlementsAndUsage(organizationId);
      aiMeter = {
        planCode: info.planCode,
        used: info.usage.aiQualifications,
        cap: info.entitlements.maxAiQualificationsPerMonth + info.credits.aiOps,
        credits: info.credits.aiOps,
        periodKey: info.periodKey,
        isOperational: info.isOperational,
      };
    } catch (err) {
      logApiError('[settings/guardrails] AI meter read failed:', err);
    }

    const ownership = buildOwnershipChecklist({
      metaIntegration,
      activePages,
      activeAdAccounts,
      whatsapp: {
        connected: Boolean(org?.whatsappPhoneNumberId && org?.whatsappAccessToken),
        displayPhoneNumber: org?.whatsappNumber ?? null,
        hasWabaId: Boolean(org?.whatsappBusinessAccountId),
      },
      canExportData: !!member && ['OWNER', 'ADMIN'].includes(member.role),
      leadCount,
    });

    return NextResponse.json({
      settings: {
        automationPaused: settings.automationPaused,
        instantAck: settings.instantAck,
        firstResponseSlaMinutes: settings.firstResponseSlaMinutes,
        leadRecoveryAgent: settings.leadRecoveryAgent,
      },
      ownership,
      sla: {
        ...sla,
        windowDays: SLA_WINDOW_DAYS,
        sampled: slaLeads.length >= SLA_LEAD_CAP,
        definition:
          'Clock starts when the lead was recorded in CloseCraft. The instant acknowledgement does not count as the response — a substantive human/AI reply must actually leave the platform (SENT/DELIVERED); dry-run logs and failed attempts do not count. Opted-out (STOP) leads are excluded.',
      },
      aiMeter,
      auditEntries,
    });
  } catch (err) {
    logApiError('[settings/guardrails] GET failed:', err);
    return NextResponse.json({ error: 'Could not load guardrails for this workspace.' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const guard = await requireIntegrationManager();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }
  const { organizationId, userId } = guard;

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  const patch: { automationPaused?: boolean; instantAck?: boolean; firstResponseSlaMinutes?: number } = {};
  if ('automationPaused' in body) {
    if (typeof body.automationPaused !== 'boolean') {
      return NextResponse.json({ error: 'automationPaused must be true or false' }, { status: 400 });
    }
    patch.automationPaused = body.automationPaused;
  }
  if ('instantAck' in body) {
    if (typeof body.instantAck !== 'boolean') {
      return NextResponse.json({ error: 'instantAck must be true or false' }, { status: 400 });
    }
    patch.instantAck = body.instantAck;
  }
  if ('firstResponseSlaMinutes' in body) {
    if (typeof body.firstResponseSlaMinutes !== 'number' || !Number.isFinite(body.firstResponseSlaMinutes)) {
      return NextResponse.json({ error: 'firstResponseSlaMinutes must be a number of minutes' }, { status: 400 });
    }
    patch.firstResponseSlaMinutes = clampFirstResponseSlaMinutes(body.firstResponseSlaMinutes);
  }
  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: 'No guardrail settings supplied' }, { status: 400 });
  }

  try {
    const before = await getAiSettings(organizationId);
    const settings = await updateAiSettings(organizationId, patch);

    let auditLogged = true;
    if (patch.automationPaused !== undefined && patch.automationPaused !== before.automationPaused) {
      auditLogged =
        (await writeSensitiveAuditLog({
          organizationId,
          actorId: userId,
          action: 'AUTOMATION_KILL_SWITCH_CHANGED',
          resourceType: 'Organization',
          resourceId: organizationId,
          reason: patch.automationPaused
            ? 'Automation paused by workspace manager (kill switch on)'
            : 'Automation resumed by workspace manager (kill switch off)',
          oldState: { automationPaused: before.automationPaused },
          newState: { automationPaused: settings.automationPaused },
        })) && auditLogged;
      if (patch.automationPaused) {
        // Cancel every pending agent approval so nothing queued can
        // send while paused (failure-isolated; the sender gate in
        // src/lib/whatsapp.ts remains authoritative).
        const { cancelLeadRecoveryForOrg } = await import('@/lib/agents/lead-recovery/runtime');
        await cancelLeadRecoveryForOrg(organizationId);
      }
    }
    if (
      patch.firstResponseSlaMinutes !== undefined &&
      patch.firstResponseSlaMinutes !== before.firstResponseSlaMinutes
    ) {
      auditLogged =
        (await writeSensitiveAuditLog({
          organizationId,
          actorId: userId,
          action: 'FIRST_RESPONSE_SLA_CHANGED',
          resourceType: 'Organization',
          resourceId: organizationId,
          reason: 'First-response SLA target changed by workspace manager',
          oldState: { firstResponseSlaMinutes: before.firstResponseSlaMinutes },
          newState: { firstResponseSlaMinutes: settings.firstResponseSlaMinutes },
        })) && auditLogged;
    }

    return NextResponse.json({
      settings: {
        automationPaused: settings.automationPaused,
        firstResponseSlaMinutes: settings.firstResponseSlaMinutes,
        leadRecoveryAgent: settings.leadRecoveryAgent,
      },
      auditLogged,
    });
  } catch (err) {
    logApiError('[settings/guardrails] PATCH failed:', err);
    return NextResponse.json({ error: 'Saving guardrail settings failed.' }, { status: 500 });
  }
}
