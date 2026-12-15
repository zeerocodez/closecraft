/**
 * DSS admin nav badges (11 Dec 2026): counts that need Emmanuel's
 * action, shown in the hamburger menu and on the desktop tab row —
 * new applications waiting, help-room reports open, coach feedback
 * overdue (practice finished over 24 hours ago with no feedback yet,
 * the same promise the cohorts page tracks).
 *
 * Every count is failure-isolated: a missing table returns null and
 * the badge is simply not shown — the nav must never crash the admin.
 * A known zero also shows no badge. Honest numbers only.
 */

import { countNewDssApplications, type ApplicationsDb } from './admin-applications';
import { countPendingExternalClaims } from './external-claim';

export type AdminNavBadges = {
  applications: number | null;
  helpRoomReports: number | null;
  overdueFeedback: number | null;
  pendingClaims: number | null;
};

export type NavBadgesDb = ApplicationsDb & {
  helpRoomReport?: { count: (a: any) => Promise<number> };
  practiceSession?: { findMany: (a: any) => Promise<any[]> };
  dssCoachFeedback?: { findMany: (a: any) => Promise<any[]> };
  dssExternalPurchaseClaim?: { count: (a: any) => Promise<number> };
};

const FEEDBACK_PROMISE_MS = 24 * 60 * 60 * 1000;

export async function getAdminNavBadges(
  db: NavBadgesDb,
  organizationId: string,
  now: Date = new Date(),
): Promise<AdminNavBadges> {
  const [applications, helpRoomReports, overdueFeedback, pendingClaims] = await Promise.all([
    countNewDssApplications(db, organizationId),
    (async (): Promise<number | null> => {
      try {
        if (!db.helpRoomReport) return null;
        return await db.helpRoomReport.count({ where: { status: 'OPEN' } });
      } catch (err) {
        console.error('[dss-admin-nav] help-room badge unavailable:', err);
        return null;
      }
    })(),
    (async (): Promise<number | null> => {
      try {
        if (!db.practiceSession || !db.dssCoachFeedback) return null;
        const cutoff = new Date(now.getTime() - FEEDBACK_PROMISE_MS);
        const sessions = await db.practiceSession.findMany({
          where: { organizationId, status: 'COMPLETED', completedAt: { lt: cutoff } },
          select: { id: true },
          take: 500,
        });
        if (sessions.length === 0) return 0;
        const feedback = await db.dssCoachFeedback.findMany({
          where: { sessionId: { in: sessions.map((s: any) => s.id) } },
          select: { sessionId: true },
        });
        const withFeedback = new Set(feedback.map((f: any) => f.sessionId));
        return sessions.filter((s: any) => !withFeedback.has(s.id)).length;
      } catch (err) {
        console.error('[dss-admin-nav] feedback badge unavailable:', err);
        return null;
      }
    })(),
    countPendingExternalClaims(db as any),
  ]);
  return { applications, helpRoomReports, overdueFeedback, pendingClaims };
}

/** Total waiting across sections, for the hamburger button badge. */
export function totalNavBadge(badges: AdminNavBadges): number {
  return [badges.applications, badges.helpRoomReports, badges.overdueFeedback, badges.pendingClaims]
    .filter((n): n is number => typeof n === 'number')
    .reduce((sum, n) => sum + n, 0);
}
