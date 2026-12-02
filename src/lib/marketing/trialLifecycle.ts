import { db } from '@/lib/db';
import { sendTransactionalEmailEvent } from '@/lib/email/service';

/**
 * Trial Conversion Engine (Funnel Phase C1).
 *
 * Until now the trial lifecycle was silent: CC-03 ("trial ends tomorrow")
 * and CC-04 ("trial has ended") existed as templates but no code sent
 * them, and trial users received no activation guidance between the
 * CC-01 verification email and the silent entitlement cutoff.
 *
 * This module is a daily sweep (see trialLifecycleSweep in
 * src/lib/inngest/cron.ts) that sends, per organization, each exactly
 * once:
 *   - CC-11  trial day 1  — connect WhatsApp + Meta Lead Ads
 *   - CC-12  trial day 3  — work your first follow-up
 *   - CC-13  trial day 5  — two days left, choose a plan
 *   - CC-03  trial ends within 24 hours
 *   - CC-04  trial has ended (CC-04 is the last word; the drip stops)
 *
 * It is deliberately separate from the marketing welcome sequence
 * (src/lib/marketing/welcomeSequence.ts): that sequence's triggers ban
 * account-created contacts by design, and trial users are product users,
 * not newsletter subscribers.
 *
 * Exactly-once is anchored in the transactional email log: every send
 * carries a per-org deduplication key (`cc-03-<organizationId>`, …) that
 * src/lib/email/service.ts checks before sending and records after.
 * Suppression is re-evaluated against the fresh subscription row at
 * dispatch time, so an organization that pays at any point exits the
 * sequence silently — no lifecycle email is ever sent after conversion.
 */

export const TRIAL_SEQUENCE_ID = 'CLOSECRAFT_TRIAL_V1';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * CC-04 is only sent when the trial ended recently. Without this bound,
 * the first sweep after this ships would email every organization whose
 * trial lapsed long ago; that moment has passed and the email would be
 * noise. 14 days keeps the message relevant.
 */
export const CC04_RECENCY_DAYS = 14;

export type TrialEmailKind = 'CC-11' | 'CC-12' | 'CC-13' | 'CC-03' | 'CC-04';

type SubscriptionLike = {
  organizationId: string;
  status: string;
  trialStartedAt: Date;
  trialEndsAt: Date;
  paidThroughDate: Date | null;
};

function baseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXTAUTH_URL ||
    'https://www.closecrafthq.com'
  );
}

/** Formats a date the way the CC template library displays it, e.g. "7 November 2026 at 18:00 WAT". */
export function formatTrialDateTime(date: Date): string {
  const day = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Lagos',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Lagos',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
  return `${day} at ${time} WAT`;
}

function hasPaidAccess(sub: SubscriptionLike, now: Date): boolean {
  return sub.paidThroughDate != null && sub.paidThroughDate.getTime() > now.getTime();
}

function everPaid(sub: SubscriptionLike): boolean {
  return sub.paidThroughDate != null;
}

/**
 * Pure eligibility: which trial email (if any) is due for this
 * subscription right now. Returns the single most advanced due step —
 * earlier steps whose moment has passed are not sent late.
 */
export function evaluateDueTrialEmail(
  sub: SubscriptionLike | null | undefined,
  now: Date
): TrialEmailKind | null {
  if (!sub || !sub.trialStartedAt || !sub.trialEndsAt) return null;

  // Converted organizations exit silently at every step.
  if (hasPaidAccess(sub, now)) return null;

  const endMs = sub.trialEndsAt.getTime();
  const nowMs = now.getTime();

  if (endMs <= nowMs) {
    // Trial is over. CC-04 only for organizations that never paid —
    // a lapsed paying customer is a win-back case, not a trial case.
    if (everPaid(sub)) return null;
    if (sub.status !== 'TRIALING' && sub.status !== 'EXPIRED') return null;
    if (nowMs - endMs > CC04_RECENCY_DAYS * DAY_MS) return null;
    return 'CC-04';
  }

  // Trial still running: only TRIALING subscriptions participate.
  if (sub.status !== 'TRIALING') return null;

  const remainingMs = endMs - nowMs;
  if (remainingMs <= DAY_MS) return 'CC-03';
  if (remainingMs <= 2 * DAY_MS) return 'CC-13';

  const ageMs = nowMs - sub.trialStartedAt.getTime();
  if (ageMs >= 3 * DAY_MS) return 'CC-12';
  if (ageMs >= DAY_MS) return 'CC-11';

  return null;
}

async function resolveWorkspaceRecipient(organizationId: string): Promise<{
  email: string;
  name?: string;
  firstName?: string;
  workspaceName: string;
} | null> {
  const org = await db.organization.findUnique({
    where: { id: organizationId },
    include: {
      members: {
        include: { user: true },
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  if (!org) return null;

  const members = org.members || [];
  const primary =
    members.find((m) => m.role === 'OWNER') ||
    members.find((m) => m.role === 'ADMIN') ||
    members[0];

  const email = primary?.user?.email;
  if (!email) return null;

  const name: string | undefined = primary.user.name || undefined;
  return {
    email,
    name,
    firstName: name ? name.split(' ')[0] : undefined,
    workspaceName: org.name,
  };
}

function buildTrialEmailData(
  kind: TrialEmailKind,
  ctx: { workspaceName: string; firstName?: string; trialEndsAt: Date }
): Record<string, string | undefined> {
  const base = baseUrl();
  const common = {
    first_name: ctx.firstName,
    workspace_name: ctx.workspaceName,
  };

  switch (kind) {
    case 'CC-11':
      return { ...common, onboarding_url: `${base}/onboarding` };
    case 'CC-12':
      return { ...common, inbox_url: `${base}/inbox` };
    case 'CC-13':
    case 'CC-03':
    case 'CC-04':
      return {
        ...common,
        trial_end_datetime: formatTrialDateTime(ctx.trialEndsAt),
        billing_url: `${base}/billing`,
      };
  }
}

export type TrialDispatchResult = {
  kind: TrialEmailKind;
  status: string;
};

/**
 * Dispatches one due trial email for one organization, with the durable
 * once-only marker and a fresh suppression re-check immediately before
 * sending.
 */
export async function dispatchTrialEmail(
  subscription: SubscriptionLike,
  kind: TrialEmailKind,
  now: Date
): Promise<TrialDispatchResult> {
  const organizationId = subscription.organizationId;
  const deduplicationKey = `${kind.toLowerCase()}-${organizationId}`;

  // 1. Durable once-only marker: the transactional email log.
  const existing = await db.transactionalEmailLog.findUnique({
    where: { deduplicationKey },
  });
  if (existing) {
    if (existing.status !== 'FAILED') {
      return { kind, status: 'ALREADY_HANDLED' };
    }
    // A FAILED row records a send that never completed. Clear it so this
    // sweep may retry; SENT and BLOCKED_TEST_MODE rows are terminal.
    await db.transactionalEmailLog.delete({ where: { deduplicationKey } });
  }

  // 2. Suppression re-check against the fresh subscription state: the
  // organization may have converted (or the moment passed) since the
  // sweep scanned it.
  const fresh = await db.workspaceSubscription.findUnique({
    where: { organizationId },
  });
  if (!fresh || evaluateDueTrialEmail(fresh as SubscriptionLike, now) !== kind) {
    return { kind, status: 'SKIPPED_INELIGIBLE' };
  }

  // 3. Recipient: the workspace's primary member (owner, else admin,
  // else earliest member).
  const recipient = await resolveWorkspaceRecipient(organizationId);
  if (!recipient) {
    return { kind, status: 'SKIPPED_NO_RECIPIENT' };
  }

  // 4. Send through the transactional email service (DB-logged,
  // deduplicated, EMAIL_TEST_MODE-aware).
  const result = await sendTransactionalEmailEvent({
    templateId: kind,
    recipientEmail: recipient.email,
    recipientName: recipient.name,
    organizationId,
    sourceEvent: `trial.lifecycle.${kind}`,
    deduplicationKey,
    data: buildTrialEmailData(kind, {
      workspaceName: recipient.workspaceName,
      firstName: recipient.firstName,
      trialEndsAt: fresh.trialEndsAt,
    }),
  });

  return { kind, status: result.status };
}

export type TrialSweepSummary = {
  scanned: number;
  sent: number;
  deduplicated: number;
  skipped: number;
  failed: number;
  byTemplate: Partial<Record<TrialEmailKind, number>>;
};

/**
 * One full pass over every organization that could be due a trial
 * email. Safe to run repeatedly: sends are once-only per organization
 * per template, and eligibility is re-checked at dispatch time.
 */
export async function runTrialLifecycleSweep(
  now: Date = new Date()
): Promise<TrialSweepSummary> {
  const summary: TrialSweepSummary = {
    scanned: 0,
    sent: 0,
    deduplicated: 0,
    skipped: 0,
    failed: 0,
    byTemplate: {},
  };

  const expiredCutoff = new Date(now.getTime() - CC04_RECENCY_DAYS * DAY_MS);

  const [trialing, expired] = await Promise.all([
    db.workspaceSubscription.findMany({
      where: { status: 'TRIALING' },
      orderBy: { trialEndsAt: 'asc' },
      take: 500,
    }),
    db.workspaceSubscription.findMany({
      where: {
        status: 'EXPIRED',
        paidThroughDate: null,
        trialEndsAt: { gte: expiredCutoff },
      },
      orderBy: { trialEndsAt: 'asc' },
      take: 500,
    }),
  ]);

  const candidates = [...trialing, ...expired] as SubscriptionLike[];

  for (const sub of candidates) {
    summary.scanned += 1;
    try {
      const kind = evaluateDueTrialEmail(sub, now);
      if (!kind) {
        summary.skipped += 1;
        continue;
      }

      const result = await dispatchTrialEmail(sub, kind, now);
      switch (result.status) {
        case 'SENT':
          summary.sent += 1;
          summary.byTemplate[kind] = (summary.byTemplate[kind] || 0) + 1;
          break;
        case 'DEDUPLICATED':
        case 'ALREADY_HANDLED':
        case 'BLOCKED_TEST_MODE':
          summary.deduplicated += 1;
          break;
        case 'FAILED':
          summary.failed += 1;
          break;
        default:
          summary.skipped += 1;
      }
    } catch (err) {
      summary.failed += 1;
      console.error(
        `[TrialLifecycle] Failed to process organization ${sub.organizationId}:`,
        err
      );
    }
  }

  return summary;
}

/**
 * CC-02 "Your Closecraft workspace is ready".
 *
 * The template existed but nothing sent it. Its natural moment is email
 * verification completing: the workspace was provisioned at signup, and
 * verification is when it becomes usable. Sent once per organization
 * via the same deduplication mechanism as the trial sweep.
 */
export async function dispatchWorkspaceReadyEmail(params: {
  organizationId: string;
  email: string;
  name?: string | null;
}): Promise<{ status: string }> {
  const [org, sub] = await Promise.all([
    db.organization.findUnique({ where: { id: params.organizationId } }),
    db.workspaceSubscription.findUnique({
      where: { organizationId: params.organizationId },
    }),
  ]);

  if (!org || !sub) {
    return { status: 'SKIPPED_NOT_FOUND' };
  }

  const result = await sendTransactionalEmailEvent({
    templateId: 'CC-02',
    recipientEmail: params.email,
    recipientName: params.name || undefined,
    organizationId: params.organizationId,
    sourceEvent: 'user.email_verified',
    deduplicationKey: `cc-02-${params.organizationId}`,
    data: {
      first_name: params.name ? params.name.split(' ')[0] : undefined,
      workspace_name: org.name,
      trial_end_datetime: formatTrialDateTime(sub.trialEndsAt),
      dashboard_url: `${baseUrl()}/dashboard`,
    },
  });

  return { status: result.status };
}
