import { sendTransactionalEmail, getEmailTransport } from '@/lib/email';
import { db } from '@/lib/db';

export type NotificationCategory = 'SALES' | 'DSS' | 'GENERAL';

export interface NotificationRecipients {
  primary: string;
  cc: string[];
  all: string[];
}

const DOMAIN_INBOXES: Record<NotificationCategory, string> = {
  SALES: 'sales@closecrafthq.com',
  DSS: 'dss@closecrafthq.com',
  GENERAL: 'info@closecrafthq.com',
};

function envList(name: string): string[] {
  return (process.env[name] || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
}

/**
 * Resolves internal alert recipients.
 * - DSS: dss@closecrafthq.com, SALES: sales@closecrafthq.com,
 *   GENERAL: info@closecrafthq.com — plus the admin inbox, which is the
 *   copy Emmanuel actually reads.
 * - Override per category with DSS_NOTIFICATION_EMAILS /
 *   SALES_NOTIFICATION_EMAILS / GENERAL_NOTIFICATION_EMAILS (comma list).
 *
 * Spam-wall guard (11 Dec 2026): when mail leaves via Gmail SMTP instead of
 * the authenticated domain (Resend DKIM), the domain's own mail host
 * discards alerts addressed to @closecrafthq.com mailboxes as
 * high-probability spam (550). In that state domain inboxes are skipped and
 * only the admin copy is sent, so no bounce noise and no silent loss.
 */
export function getNotificationRecipients(category: NotificationCategory): NotificationRecipients {
  const infoEmail = 'info@closecrafthq.com';
  const domainInbox = DOMAIN_INBOXES[category];
  const adminEmail = process.env.OPERATOR_ALERT_EMAIL || process.env.ADMIN_ALERT_EMAIL || process.env.GMAIL_USER || 'zeerocodes@gmail.com';

  const override = envList(`${category}_NOTIFICATION_EMAILS`);
  if (override.length > 0) {
    return { primary: override[0], cc: override.slice(1), all: override };
  }

  const viaAuthenticatedDomain = getEmailTransport() === 'RESEND';
  const all = viaAuthenticatedDomain
    ? Array.from(new Set([domainInbox, infoEmail, adminEmail]))
    : [adminEmail];
  return {
    primary: viaAuthenticatedDomain ? domainInbox : adminEmail,
    cc: all.slice(1),
    all,
  };
}

export function getCategoryForServiceType(serviceType: string): NotificationCategory {
  const st = (serviceType || '').toUpperCase();
  if (st === 'TEAM_TRAINING' || st.includes('DSS') || st.includes('TRAINING')) {
    return 'DSS';
  }
  return 'SALES';
}

/**
 * Dispatches an internal notification alert and records every attempt in
 * TransactionalEmailLog, so a failed alert is visible in DSS Admin ->
 * Email Previews instead of failing silently.
 */
export async function dispatchNotificationAlert({
  category,
  subject,
  html,
  text,
}: {
  category: NotificationCategory;
  subject: string;
  html: string;
  text: string;
}): Promise<{ sent: string[]; failed: string[] }> {
  const recipients = getNotificationRecipients(category);
  const sent: string[] = [];
  const failed: string[] = [];

  await Promise.allSettled(
    recipients.all.map(async (to) => {
      let ok = false;
      let errorMessage: string | undefined;
      let providerId: string | undefined;
      try {
        const delivery: any = await sendTransactionalEmail({ to, subject, html, text });
        ok = Boolean(delivery?.success);
        providerId = delivery?.data?.id;
        if (!ok) errorMessage = JSON.stringify(delivery?.error ?? 'send failed');
      } catch (err: any) {
        errorMessage = err?.message || String(err);
      }
      (ok ? sent : failed).push(to);
      try {
        await db.transactionalEmailLog.create({
          data: {
            deduplicationKey: `internal-alert-${category}-${to}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            context: category === 'DSS' ? 'DSS' : 'CLOSECRAFT',
            templateId: 'INTERNAL-ALERT',
            recipient: to,
            subject,
            status: ok ? 'SENT' : 'FAILED',
            providerId,
            errorMessage,
            metadata: JSON.stringify({ category, transport: getEmailTransport(), sentAt: new Date().toISOString() }),
          },
        });
      } catch (logErr) {
        console.warn('[Notification Router] log failed:', logErr);
      }
    })
  );

  return { sent, failed };
}
