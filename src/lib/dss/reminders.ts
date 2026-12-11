/**
 * DSS daily reminders (productization, 11 Dec 2026).
 * Runs from /api/cron/dss-reminders once a day (Vercel plan limit:
 * daily-or-slower crons only). Sends, all deduplicated:
 * - weekend live masterclass: day-before + morning-of reminder
 *   (a true 1-hour reminder needs sub-daily scheduling this plan
 *   rejects; morning-of is the honest equivalent);
 * - inactivity nudge: active student, no lesson completed in 3+
 *   days (or never started, enrolled 3+ days) — shame-free,
 *   opt-out respected;
 * - unfinished lesson: IN_PROGRESS lesson waiting 2+ days folded
 *   into the same nudge (one email, not two);
 * - instalment balance: plan ACTIVE_BALANCE_OUTSTANDING with first
 *   payment 25+ days ago (plans store no due date; monthly cadence
 *   is the stated expectation, reminder lands before day 30).
 */
import { sendTransactionalEmailEvent } from '@/lib/email/service';
import { dssBaseUrl, sendNudgeEmail } from './emails';
import { runDssFollowupSequence } from './followup-sequence';

const DAY = 24 * 60 * 60 * 1000;
const lagosDay = (d: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(d);

export async function runDssReminders(db: any, now: Date = new Date()) {
  const counts = { masterclass: 0, nudges: 0, instalments: 0, followups: 0, errors: 0 };
  const today = lagosDay(now);

  // --- Weekend live masterclass reminders ---
  try {
    const sessions = await db.dssLiveSession.findMany({
      where: { startsAt: { gte: now, lte: new Date(now.getTime() + 36 * 60 * 60 * 1000) } },
    }).catch(() => []);
    for (const session of sessions) {
      const when = lagosDay(new Date(session.startsAt)) === today ? 'today' : 'tomorrow';
      const enrollments = await db.enrollment.findMany({
        where: {
          status: 'ACTIVE',
          ...(session.cohortId ? { cohortId: session.cohortId } : {}),
        },
        include: { student: { include: { user: { select: { name: true, email: true } } } } },
        take: 200,
      }).catch(() => []);
      const whenText = new Intl.DateTimeFormat('en-NG', {
        timeZone: 'Africa/Lagos', weekday: 'long', day: 'numeric', month: 'long',
        hour: 'numeric', minute: '2-digit',
      }).format(new Date(session.startsAt));
      for (const e of enrollments) {
        const user = e.student?.user;
        if (!user?.email) continue;
        const res = await sendTransactionalEmailEvent({
          templateId: 'DSS-06',
          recipientEmail: user.email,
          recipientName: user.name || '',
          data: {
            first_name: (user.name || '').split(' ')[0] || 'there',
            session_title: session.title,
            session_datetime: `${whenText} (Lagos time) — ${when}`,
            programme_name: 'Digital Sales School',
            session_url: session.joinUrl || `${dssBaseUrl()}/dss/dashboard`,
            approved_preparation_note: 'Bring your questions. Audio-only is fine if data is tight; the replay is posted after class.',
          },
          deduplicationKey: `dss-live-${session.id}-${when}-${user.email}`,
          sourceEvent: 'DSS_LIVE_SESSION_REMINDER',
        }).catch(() => null);
        if (res?.success && res.status === 'SENT') counts.masterclass++;
      }
    }
  } catch (err) { counts.errors++; console.error('[DSS reminders masterclass]', err); }

  // --- Inactivity / unfinished-lesson nudges ---
  try {
    const enrollments = await db.enrollment.findMany({
      where: { status: 'ACTIVE' },
      include: { student: { include: { user: { select: { name: true, email: true } } } } },
      take: 500,
    }).catch(() => []);
    for (const e of enrollments) {
      const user = e.student?.user;
      if (!user?.email || !e.studentId) continue;
      const lastDone = await db.lessonProgress.findFirst({
        where: { studentId: e.studentId, status: 'COMPLETED' },
        orderBy: { completedAt: 'desc' },
      }).catch(() => null);
      const enrolledAt = new Date(e.enrolledAt || e.createdAt || now);
      const lastActivity = lastDone?.completedAt ? new Date(lastDone.completedAt) : enrolledAt;
      const idleDays = (now.getTime() - lastActivity.getTime()) / DAY;
      if (idleDays < 3) continue;
      const unfinished = await db.lessonProgress.findFirst({
        where: { studentId: e.studentId, status: 'IN_PROGRESS' },
        include: { lesson: { select: { title: true } } },
      }).catch(() => null);
      // One nudge per student per 4-day window — helpful, never spam.
      const windowKey = Math.floor(now.getTime() / (4 * DAY));
      const res = await sendNudgeEmail(db, {
        email: user.email, name: user.name,
        nextLessonTitle: unfinished?.lesson?.title || null,
        dedupKey: `dss-nudge-${e.studentId}-${windowKey}`,
      });
      if (res?.success && res.status === 'SENT') counts.nudges++;
    }
  } catch (err) { counts.errors++; console.error('[DSS reminders nudges]', err); }

  // --- Instalment balance reminders ---
  try {
    const plans = await db.dssTuitionPlan.findMany({
      where: { status: 'ACTIVE_BALANCE_OUTSTANDING' },
      take: 200,
    }).catch(() => []);
    for (const plan of plans) {
      if (!plan.firstPaidAt) continue;
      const ageDays = (now.getTime() - new Date(plan.firstPaidAt).getTime()) / DAY;
      if (ageDays < 25) continue;
      const paidKobo = plan.instalment1Kobo + (plan.secondPaidAt ? plan.instalment2Kobo : 0);
      const balanceKobo = plan.totalPayableKobo - paidKobo;
      if (balanceKobo <= 0) continue;
      const monthKey = today.slice(0, 7);
      const res = await sendTransactionalEmailEvent({
        templateId: 'DSS-15',
        recipientEmail: plan.learnerEmail,
        recipientName: plan.learnerName || '',
        data: {
          first_name: (plan.learnerName || '').split(' ')[0] || 'there',
          programme_name: plan.programmeTitle,
          balance_amount: `₦${Math.round(balanceKobo / 100).toLocaleString()}`,
          pay_url: `${dssBaseUrl()}/dss/dashboard`,
        },
        deduplicationKey: `dss-instalment-${plan.id}-${monthKey}`,
        sourceEvent: 'DSS_INSTALMENT_REMINDER',
      }).catch(() => null);
      if (res?.success && res.status === 'SENT') counts.instalments++;
    }
  } catch (err) { counts.errors++; console.error('[DSS reminders instalments]', err); }

  // --- Enquiry/signup follow-up sequence (convert to students) ---
  try {
    const seq = await runDssFollowupSequence(db, now);
    counts.followups = seq.sent;
    counts.errors += seq.errors;
  } catch (err) { counts.errors++; console.error('[DSS reminders followup]', err); }

  return counts;
}
