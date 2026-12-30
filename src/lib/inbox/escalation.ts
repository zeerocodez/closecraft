/**
 * Active SLA escalation (30 Dec 2026).
 *
 * The inbox clock was visual only: at 10 minutes "backup alerted"
 * and at 15 "manager take over" showed on screen, but nobody was
 * told. Generic trigger pattern (event -> condition -> action, as in
 * open shared-inbox tools; implemented clean-room here): a sweep
 * finds conversations still waiting on us and notifies the next
 * tier, once per tier per waiting episode — never a spam loop.
 *
 *   waiting >= 2m and unassigned -> manager (nobody owns it)
 *   waiting >= 10m               -> backup responders + managers
 *   waiting >= 15m               -> owner/admin/manager take over
 * The assigned responder was already alerted on arrival, and the
 * customer already received the instant acknowledgement — this
 * sweep protects the 15-minute human-reply SLA.
 */
import { responseSla } from './sla';
import { notifyTenantInbox, escapeHtml, type InboxEmailSender } from '@/lib/notifications/responder';

export type EscalationTier = 'unassigned' | 'backup' | 'manager';

export interface EscalationCandidate {
  leadId: string;
  organizationId: string;
  organizationName?: string | null;
  leadName?: string | null;
  assignedUserId: string | null;
  minutes: number;
  tier: EscalationTier;
  /** Dedupe key: one notification per lead+tier+waiting episode. */
  key: string;
}

interface SweepLead {
  id: string;
  organizationId: string;
  name?: string | null;
  status?: string | null;
  assignedUserId?: string | null;
  optedOutOfMarketing?: boolean | null;
  organization?: { name?: string | null } | null;
  conversations?: Array<{
    messages?: Array<{ senderType?: string | null; createdAt?: string | Date | null }> | null;
  }> | null;
}

function waitingSince(lead: SweepLead): string {
  let latest = 0;
  for (const conv of lead.conversations || []) {
    for (const m of conv.messages || []) {
      if (m.senderType !== 'PROSPECT' || !m.createdAt) continue;
      latest = Math.max(latest, new Date(m.createdAt).getTime());
    }
  }
  return latest ? new Date(latest).toISOString() : 'unknown';
}

/** Pure planner: which escalations are due and not yet notified. */
export function planEscalations(
  leads: SweepLead[],
  alreadyNotified: Set<string>,
  now: Date = new Date()
): EscalationCandidate[] {
  const out: EscalationCandidate[] = [];
  for (const lead of leads) {
    const sla = responseSla(lead as any, now);
    if (!sla.waiting) continue;
    const tier: EscalationTier | null =
      sla.minutes >= 15 ? 'manager'
      : sla.minutes >= 10 ? 'backup'
      : !lead.assignedUserId && sla.minutes >= 2 ? 'unassigned'
      : null;
    if (!tier) continue;
    const key = `${lead.id}:${tier}:${waitingSince(lead)}`;
    if (alreadyNotified.has(key)) continue;
    out.push({
      leadId: lead.id,
      organizationId: lead.organizationId,
      organizationName: lead.organization?.name ?? null,
      leadName: lead.name ?? null,
      assignedUserId: lead.assignedUserId ?? null,
      minutes: sla.minutes,
      tier,
      key,
    });
  }
  return out.sort((a, b) => b.minutes - a.minutes);
}

const TIER_COPY: Record<EscalationTier, { subject: (c: EscalationCandidate) => string; line: string }> = {
  unassigned: {
    subject: (c) => `Unassigned enquiry waiting ${Math.floor(c.minutes)}m — claim it now: ${c.leadName || 'New enquiry'}`,
    line: 'Nobody owns this enquiry yet and the 1-minute promise is burning. Open the inbox and claim it — first claim wins, so replies never contradict.',
  },
  backup: {
    subject: (c) => `Backup needed — enquiry waiting ${Math.floor(c.minutes)}m: ${c.leadName || 'New enquiry'}`,
    line: 'The assigned responder has not replied within 5 minutes. Backup: open the inbox, take over if they are stuck, and reply now.',
  },
  manager: {
    subject: (c) => `Manager take over — enquiry waiting ${Math.floor(c.minutes)}m: ${c.leadName || 'New enquiry'}`,
    line: 'This enquiry has waited 15+ minutes. Manager: take over the conversation in the inbox and reply now, then check cover for the next enquiry.',
  },
};

/**
 * One sweep across all tenants. Dedupe lives in AuditLog
 * (SLA_ESCALATION_NOTIFIED + key in metadata), written only after a
 * notification actually went out, so a failed send retries next sweep.
 */
export async function runEscalationSweep(
  db: any,
  params: { now?: Date; send?: InboxEmailSender; limit?: number } = {}
): Promise<{ checked: number; notified: number; candidates: number }> {
  const now = params.now ?? new Date();
  const leads = await db.lead.findMany({
    where: {
      status: { notIn: ['WON', 'LOST', 'DISQUALIFIED', 'CLOSED'] },
      isArchived: false,
      optedOutOfMarketing: false,
      // Only conversations touched recently can be waiting on us;
      // bounds the sweep when a tenant has years of leads.
      updatedAt: { gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) },
    },
    orderBy: { updatedAt: 'asc' },
    take: params.limit ?? 500,
    select: {
      id: true, organizationId: true, name: true, status: true,
      assignedUserId: true, optedOutOfMarketing: true,
      organization: { select: { name: true } },
      conversations: {
        select: {
          messages: {
            orderBy: { createdAt: 'desc' }, take: 10,
            select: { senderType: true, createdAt: true },
          },
        },
      },
    },
  });

  const waiting = (leads as SweepLead[]).filter((l) => responseSla(l as any, now).waiting);
  if (waiting.length === 0) return { checked: leads.length, notified: 0, candidates: 0 };

  const prior = await db.auditLog.findMany({
    where: {
      action: 'SLA_ESCALATION_NOTIFIED',
      leadId: { in: waiting.map((l) => l.id) },
      createdAt: { gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) },
    },
    select: { metadata: true },
  }).catch(() => []);
  const already = new Set<string>();
  for (const row of prior) {
    try {
      const key = JSON.parse(row.metadata || '{}')?.key;
      if (key) already.add(key);
    } catch { /* ignore malformed legacy rows */ }
  }

  const candidates = planEscalations(waiting, already, now);
  let notified = 0;
  for (const c of candidates) {
    const copy = TIER_COPY[c.tier];
    const org = c.organizationName || 'your workspace';
    const result = await notifyTenantInbox(db, {
      organizationId: c.organizationId,
      leadId: c.leadId,
      assignedUserId: c.assignedUserId,
      kind: c.tier === 'backup' ? 'backup' : 'manager',
      subject: copy.subject(c),
      text: `${copy.line}\n\nWorkspace: ${org}\nEnquiry: ${c.leadName || 'New enquiry'} (waiting ${Math.floor(c.minutes)} minutes)\nOpen the inbox: https://www.closecrafthq.com/inbox?leadId=${c.leadId}`,
      html: `<p>${escapeHtml(copy.line)}</p><p>Workspace: <strong>${escapeHtml(org)}</strong><br/>Enquiry: ${escapeHtml(c.leadName || 'New enquiry')} (waiting ${Math.floor(c.minutes)} minutes)</p><p><a href="https://www.closecrafthq.com/inbox?leadId=${c.leadId}">Open the inbox now</a></p>`,
      send: params.send,
    }).catch(() => null);
    if (!result || result.sent.length === 0) continue; // retry next sweep
    notified += 1;
    await db.auditLog.create({
      data: {
        organizationId: c.organizationId,
        leadId: c.leadId,
        actorType: 'SYSTEM',
        action: 'SLA_ESCALATION_NOTIFIED',
        resourceType: 'LEAD',
        resourceId: c.leadId,
        metadata: JSON.stringify({
          key: c.key, tier: c.tier, minutes: Math.floor(c.minutes),
          recipientUserIds: result.recipientUserIds,
          fallbackOperator: result.fallbackOperator,
        }),
      },
    }).catch(() => null);
  }
  return { checked: leads.length, notified, candidates: candidates.length };
}
