/**
 * Tenant inbox notifications — notify the person who must reply.
 *
 * Pattern (clean-room, generic shared-inbox practice as in Chatwoot's
 * MIT core: assignee is notified, private notes stay team-only,
 * availability drives assignment; no code copied — Chatwoot's
 * enterprise/ SLA code is proprietary and Zammad/FreeScout are
 * AGPL, so only the generic patterns are applied, implemented here):
 *
 * A new enquiry must alert the tenant's assigned responder — not
 * CloseCraft's operator inboxes. Escalation widens the audience:
 *   inbound  -> assigned responder (else available responders,
 *               else owner/admin/manager)
 *   backup   -> available responders other than the assignee + managers
 *   manager  -> owner/admin/manager
 * If the tenant has nobody reachable, fall back to the operator
 * alert so an enquiry is never silent.
 */
import { normalizeTeamRole } from '@/lib/whatsapp/teamAccess';

export type InboxNotifyKind = 'inbound' | 'backup' | 'manager' | 'assigned';

export interface NotifyMember {
  userId: string;
  role: string;
  isAvailable?: boolean | null;
  name?: string | null;
  email?: string | null;
}

const RESPONDER_ROLES = new Set(['OWNER', 'ADMIN', 'MANAGER', 'SETTER', 'CLOSER', 'MEMBER']);
const MANAGER_ROLES = new Set(['OWNER', 'ADMIN', 'MANAGER']);

function validEmail(email: string | null | undefined): email is string {
  return !!email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/** Who gets emailed for this inbox event. Pure — shared by tests. */
export function resolveResponderRecipients(
  members: NotifyMember[],
  assignedUserId: string | null | undefined,
  kind: InboxNotifyKind
): NotifyMember[] {
  const reachable = members.filter((m) => validEmail(m.email));
  const role = (m: NotifyMember) => normalizeTeamRole(m.role) || '';
  const managers = reachable.filter((m) => MANAGER_ROLES.has(role(m)));
  const availableResponders = reachable.filter(
    (m) => m.isAvailable !== false && RESPONDER_ROLES.has(role(m))
  );
  const assignee = assignedUserId
    ? reachable.find((m) => m.userId === assignedUserId)
    : undefined;

  let picked: NotifyMember[] = [];
  if (kind === 'manager') {
    picked = managers;
  } else if (kind === 'backup') {
    picked = [
      ...availableResponders.filter((m) => m.userId !== assignedUserId),
      ...managers,
    ];
  } else {
    // inbound / assigned: the sole responder first. Unassigned (nobody
    // available at assignment time) goes to whoever can claim it.
    picked = assignee ? [assignee] : availableResponders.length ? availableResponders : managers;
  }
  // Dedupe by user, keep order.
  const seen = new Set<string>();
  return picked.filter((m) => (seen.has(m.userId) ? false : (seen.add(m.userId), true)));
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export type InboxEmailSender = (msg: {
  to: string;
  subject: string;
  text: string;
  html: string;
}) => Promise<boolean>;

/** Default sender: transactional email + log, same as operator alerts. */
export async function sendInboxEmail(
  db: any,
  msg: { to: string; subject: string; text: string; html: string; templateId?: string }
): Promise<boolean> {
  const { sendTransactionalEmail, getEmailTransport } = await import('@/lib/email');
  let ok = false;
  let errorMessage: string | undefined;
  let providerId: string | undefined;
  try {
    const delivery: any = await sendTransactionalEmail({
      to: msg.to, subject: msg.subject, html: msg.html, text: msg.text,
    });
    ok = Boolean(delivery?.success);
    providerId = delivery?.data?.id;
    if (!ok) errorMessage = JSON.stringify(delivery?.error ?? 'send failed');
  } catch (err: any) {
    errorMessage = err?.message || String(err);
  }
  try {
    await db.transactionalEmailLog.create({
      data: {
        deduplicationKey: `inbox-alert-${msg.to}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        context: 'CLOSECRAFT',
        templateId: msg.templateId || 'INBOX-ALERT',
        recipient: msg.to,
        subject: msg.subject,
        status: ok ? 'SENT' : 'FAILED',
        providerId,
        errorMessage,
        metadata: JSON.stringify({ transport: getEmailTransport(), sentAt: new Date().toISOString() }),
      },
    });
  } catch {
    // Logging must never break the alert itself.
  }
  return ok;
}

/**
 * Notify the tenant team about an inbox event. Returns who was
 * emailed; `fallbackOperator` is true only when the tenant had
 * nobody reachable and CloseCraft's operator alert was used instead.
 */
export async function notifyTenantInbox(
  db: any,
  params: {
    organizationId: string;
    leadId?: string | null;
    assignedUserId?: string | null;
    kind: InboxNotifyKind;
    subject: string;
    text: string;
    html: string;
    send?: InboxEmailSender;
  }
): Promise<{ sent: string[]; recipientUserIds: string[]; fallbackOperator: boolean }> {
  let assignedUserId = params.assignedUserId ?? null;
  if (assignedUserId === null && params.leadId) {
    const lead = await db.lead.findUnique({
      where: { id: params.leadId },
      select: { assignedUserId: true, organizationId: true },
    }).catch(() => null);
    // Tenant isolation: never notify off another workspace's lead.
    if (lead && lead.organizationId === params.organizationId) {
      assignedUserId = lead.assignedUserId;
    }
  }
  const members = await db.organizationMember.findMany({
    where: { organizationId: params.organizationId },
    select: {
      userId: true, role: true, isAvailable: true,
      user: { select: { name: true, email: true } },
    },
  });
  const recipients = resolveResponderRecipients(
    members.map((m: any) => ({
      userId: m.userId, role: m.role, isAvailable: m.isAvailable,
      name: m.user?.name, email: m.user?.email,
    })),
    assignedUserId,
    params.kind
  );

  if (recipients.length === 0) {
    const { dispatchNotificationAlert } = await import('./router');
    const fallback = await dispatchNotificationAlert({
      category: 'SALES',
      subject: `[No tenant responder reachable] ${params.subject}`,
      text: params.text,
      html: params.html,
    }).catch(() => ({ sent: [] as string[] }));
    return { sent: fallback.sent, recipientUserIds: [], fallbackOperator: true };
  }

  const send = params.send ?? ((msg) => sendInboxEmail(db, msg));
  const sent: string[] = [];
  for (const r of recipients) {
    const ok = await send({
      to: r.email!.trim(), subject: params.subject, text: params.text, html: params.html,
    }).catch(() => false);
    if (ok) sent.push(r.email!.trim());
  }
  return {
    sent,
    recipientUserIds: recipients.map((r) => r.userId),
    fallbackOperator: false,
  };
}
