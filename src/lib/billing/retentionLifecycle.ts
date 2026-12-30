/**
 * Paid-client retention lifecycle (whole-system pass, 30 Dec 2026).
 *
 * Trial retention existed; paid retention did not. Billing is manual
 * (no silent auto-charge), so a paying client who simply forgets
 * would lapse with no warning. This pure evaluator decides, from the
 * subscription row alone, which retention moment is due:
 *
 *   RENEWAL_7D  paid period ends within 7 days — renew in one click
 *   RENEWAL_1D  paid period ends within 24 hours
 *   GRACE       period ended, inside the grace window — pay to restore
 *   WINBACK     grace ended within the last 14 days — data preserved
 *
 * Cancellation scheduled at period end suppresses renewal nags (the
 * client already decided; the win-back after expiry still applies).
 * Each moment is deduplicated per paid period by the sweep, so a
 * client is reminded once per cycle, never spammed.
 */

export type PaidRetentionKind = 'RENEWAL_7D' | 'RENEWAL_1D' | 'GRACE' | 'WINBACK';

export interface PaidSubscriptionLike {
  status: string;
  plan?: string | null;
  paidThroughDate?: Date | string | null;
  gracePeriodEndsAt?: Date | string | null;
  gracePeriodDays?: number | null;
  cancelAtPeriodEnd?: boolean | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;
export const WINBACK_RECENCY_DAYS = 14;

function ms(value: Date | string | null | undefined): number | null {
  if (!value) return null;
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? t : null;
}

export function evaluatePaidRetention(
  sub: PaidSubscriptionLike | null | undefined,
  now: Date,
): PaidRetentionKind | null {
  if (!sub) return null;
  const paidThrough = ms(sub.paidThroughDate);
  if (paidThrough == null) return null; // never paid — trial lifecycle owns it
  const status = (sub.status || '').toUpperCase();
  const nowMs = now.getTime();

  if (paidThrough > nowMs) {
    if (sub.cancelAtPeriodEnd) return null;
    if (status !== 'ACTIVE' && status !== 'PILOT_INCLUDED') return null;
    const remaining = paidThrough - nowMs;
    if (remaining <= DAY_MS) return 'RENEWAL_1D';
    if (remaining <= 7 * DAY_MS) return 'RENEWAL_7D';
    return null;
  }

  // Paid period has ended.
  const graceEnds =
    ms(sub.gracePeriodEndsAt) ?? paidThrough + (sub.gracePeriodDays || 5) * DAY_MS;
  if (nowMs <= graceEnds) {
    if (['GRACE_PERIOD', 'PAST_DUE', 'ACTIVE', 'EXPIRED'].includes(status)) return 'GRACE';
    return null;
  }
  if (nowMs - graceEnds <= WINBACK_RECENCY_DAYS * DAY_MS) {
    if (['EXPIRED', 'CANCELLED', 'SUSPENDED', 'GRACE_PERIOD', 'PAST_DUE'].includes(status)) {
      return 'WINBACK';
    }
  }
  return null;
}

/** Dedupe key: once per moment per paid period. */
export function paidRetentionDedupeKey(
  kind: PaidRetentionKind,
  organizationId: string,
  paidThroughDate: Date | string,
): string {
  const period = new Date(paidThroughDate).toISOString().slice(0, 10);
  return `paid-${kind.toLowerCase().replace(/_/g, '-')}-${organizationId}-${period}`;
}

export interface PaidBanner {
  kind: PaidRetentionKind | 'CANCELS_AT_PERIOD_END';
  headline: string;
  detail: string;
  cta: string;
}

/** In-product banner copy for the same moments (SaaS layout). */
export function paidRetentionBanner(
  sub: PaidSubscriptionLike | null | undefined,
  now: Date,
): PaidBanner | null {
  if (!sub) return null;
  const paidThrough = ms(sub.paidThroughDate);
  if (paidThrough == null) return null;
  const endLabel = new Date(paidThrough).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  if (sub.cancelAtPeriodEnd && paidThrough > now.getTime()) {
    return {
      kind: 'CANCELS_AT_PERIOD_END',
      headline: `Your plan cancels on ${endLabel}`,
      detail:
        'Paid access runs until then and your data stays preserved. Changed your mind? Reactivate in one click — no new setup.',
      cta: 'Keep my plan',
    };
  }

  const kind = evaluatePaidRetention(sub, now);
  switch (kind) {
    case 'RENEWAL_7D': {
      const days = Math.ceil((paidThrough - now.getTime()) / DAY_MS);
      return {
        kind,
        headline: `Your paid period ends in ${days} day${days === 1 ? '' : 's'} (${endLabel})`,
        detail:
          'Billing is manual — nothing is charged automatically. Renew now to keep your inbox, follow-ups and automations running without a break.',
        cta: 'Renew now',
      };
    }
    case 'RENEWAL_1D':
      return {
        kind,
        headline: `Your paid period ends tomorrow (${endLabel})`,
        detail:
          'Renew today to avoid a break. Nothing is charged automatically — renewal is one explicit checkout.',
        cta: 'Renew now',
      };
    case 'GRACE':
      return {
        kind,
        headline: 'Your paid period has ended — you are in the grace window',
        detail:
          'Your data and setup are intact. Renew now to restore full operation before the grace window closes.',
        cta: 'Renew and restore',
      };
    case 'WINBACK':
      return {
        kind,
        headline: 'Your plan has lapsed — your workspace is preserved',
        detail:
          'Leads, conversations and settings are exactly where you left them. Pick a plan to switch everything back on.',
        cta: 'Reactivate',
      };
    default:
      return null;
  }
}
