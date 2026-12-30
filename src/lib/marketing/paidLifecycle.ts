import { db } from '@/lib/db';
import { sendTransactionalEmailEvent } from '@/lib/email/service';
import {
  evaluatePaidRetention,
  paidRetentionDedupeKey,
  type PaidRetentionKind,
} from '@/lib/billing/retentionLifecycle';
import { formatTrialDateTime } from '@/lib/marketing/trialLifecycle';

/**
 * Paid retention sweep (whole-system pass, 30 Dec 2026). Runs inside
 * the same daily Inngest job as the trial lifecycle. Manual billing
 * means renewal is the client's explicit checkout — this sweep makes
 * sure they are told before, at, and after lapse, exactly once per
 * moment per paid period (dedupe key carries the period end date).
 */

const KIND_TEMPLATE: Record<PaidRetentionKind, 'CC-14' | 'CC-15' | 'CC-16' | 'CC-17'> = {
  RENEWAL_7D: 'CC-14',
  RENEWAL_1D: 'CC-15',
  GRACE: 'CC-16',
  WINBACK: 'CC-17',
};

function baseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXTAUTH_URL ||
    'https://www.closecrafthq.com'
  );
}

export type PaidSweepSummary = {
  scanned: number;
  sent: number;
  deduplicated: number;
  skipped: number;
  failed: number;
  byTemplate: Partial<Record<string, number>>;
};

export async function runPaidLifecycleSweep(
  now: Date = new Date(),
): Promise<PaidSweepSummary> {
  const summary: PaidSweepSummary = {
    scanned: 0,
    sent: 0,
    deduplicated: 0,
    skipped: 0,
    failed: 0,
    byTemplate: {},
  };

  const horizon = new Date(now.getTime() + 8 * 24 * 60 * 60 * 1000);
  const floor = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const candidates = await db.workspaceSubscription.findMany({
    where: {
      paidThroughDate: { gte: floor, lte: horizon },
      status: { in: ['ACTIVE', 'PILOT_INCLUDED', 'PAST_DUE', 'GRACE_PERIOD', 'EXPIRED', 'CANCELLED', 'SUSPENDED'] },
    },
    orderBy: { paidThroughDate: 'asc' },
    take: 500,
  });

  for (const sub of candidates) {
    summary.scanned += 1;
    try {
      const kind = evaluatePaidRetention(sub as any, now);
      if (!kind || !sub.paidThroughDate) {
        summary.skipped += 1;
        continue;
      }
      const templateId = KIND_TEMPLATE[kind];
      const deduplicationKey = paidRetentionDedupeKey(kind, sub.organizationId, sub.paidThroughDate);

      const existing = await db.transactionalEmailLog.findUnique({
        where: { deduplicationKey },
      });
      if (existing) {
        if (existing.status === 'FAILED') {
          await db.transactionalEmailLog.delete({ where: { deduplicationKey } });
        } else {
          summary.deduplicated += 1;
          continue;
        }
      }

      // Fresh suppression re-check: renewed/cancelled since scan exits.
      const fresh = await db.workspaceSubscription.findUnique({
        where: { organizationId: sub.organizationId },
      });
      if (!fresh || evaluatePaidRetention(fresh as any, now) !== kind) {
        summary.skipped += 1;
        continue;
      }

      const org = await db.organization.findUnique({
        where: { id: sub.organizationId },
        include: { members: { include: { user: true }, orderBy: { createdAt: 'asc' } } },
      });
      const primary =
        org?.members.find((m: any) => m.role === 'OWNER') ||
        org?.members.find((m: any) => m.role === 'ADMIN') ||
        org?.members[0];
      if (!org || !primary?.user?.email) {
        summary.skipped += 1;
        continue;
      }

      const result = await sendTransactionalEmailEvent({
        templateId,
        recipientEmail: primary.user.email,
        recipientName: primary.user.name || undefined,
        organizationId: sub.organizationId,
        sourceEvent: `paid.lifecycle.${kind}`,
        deduplicationKey,
        data: {
          first_name: primary.user.name ? primary.user.name.split(' ')[0] : undefined,
          workspace_name: org.name,
          plan_name: String(fresh.plan || 'Growth').charAt(0) + String(fresh.plan || 'Growth').slice(1).toLowerCase(),
          period_end_datetime: formatTrialDateTime(fresh.paidThroughDate as Date),
          billing_url: `${baseUrl()}/billing`,
        },
      });

      if (result.status === 'SENT') {
        summary.sent += 1;
        summary.byTemplate[templateId] = (summary.byTemplate[templateId] || 0) + 1;
      } else if (result.status === 'DEDUPLICATED') {
        summary.deduplicated += 1;
      } else {
        summary.skipped += 1;
      }
    } catch (err) {
      console.error('[PaidLifecycle] sweep item failed:', err);
      summary.failed += 1;
    }
  }

  return summary;
}
