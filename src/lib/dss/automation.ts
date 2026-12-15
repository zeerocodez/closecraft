/**
 * DSS full automation runner (11 Dec 2026, Emmanuel: "Automation for
 * DSS in full"). Principle: the digital product runs itself; Emmanuel
 * handles exceptions only. Runs inside the daily DSS cron alongside
 * reminders, follow-ups and scholarship drive emails.
 *
 * Guardrails: every section failure-isolated (one bad query degrades
 * its section, never the run), idempotent via dedupe keys / status
 * transitions, opt-out respected on non-transactional mail, audit
 * logged where an organisation can be resolved, kill switch per
 * automation via env (DSS_AUTO_<NAME>=off). Money decisions (refunds,
 * access pause) stay human unless explicitly configured.
 *
 * Map: ~/workspace/closecraft-fixes/DSS_AUTOMATION_MAP.md
 */
import { sendTransactionalEmailEvent } from '@/lib/email/service';
import { getNotificationRecipients } from '@/lib/notifications/router';
import { isEmailOptedOut, emailOptOutToken } from './account-claim';
import { dssBaseUrl } from './emails';
import { resolveDssOrganizationId } from './home-org';

const DAY = 24 * 60 * 60 * 1000;
const lagosDay = (d: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(d);
const firstName = (name?: string | null) => (name || '').trim().split(' ')[0] || 'there';
const naira = (kobo: number) => `₦${Math.round(kobo / 100).toLocaleString()}`;

/* ---------------- Registry + kill switches ---------------- */

export const AUTOMATIONS = [
  { key: 'ABANDONED_CHECKOUT', env: 'DSS_AUTO_ABANDONED_CHECKOUT', name: 'Abandoned checkout recovery' },
  { key: 'SCHOLARSHIP_EXPIRY', env: 'DSS_AUTO_SCHOLARSHIP_EXPIRY', name: 'Scholarship seat release on non-payment expiry' },
  { key: 'INSTALMENT_ESCALATION', env: 'DSS_AUTO_INSTALMENT_ESCALATION', name: 'Instalment overdue escalation ladder' },
  { key: 'HELP_ROOM_AUTOHIDE', env: 'DSS_AUTO_HELP_ROOM_AUTOHIDE', name: 'Help Room report auto-hide' },
  { key: 'AT_RISK_OUTREACH', env: 'DSS_AUTO_AT_RISK_OUTREACH', name: 'At-risk student outreach (7+ days idle)' },
  { key: 'DAILY_DIGEST', env: 'DSS_AUTO_DAILY_DIGEST', name: 'Daily exception-first digest to Emmanuel' },
] as const;

export type AutomationKey = (typeof AUTOMATIONS)[number]['key'];

export function isAutomationEnabled(key: AutomationKey, env: NodeJS.ProcessEnv = process.env): boolean {
  const def = AUTOMATIONS.find((a) => a.key === key);
  if (!def) return false;
  return (env[def.env] || '').trim().toLowerCase() !== 'off';
}

/* ---------------- Pure decision helpers (test-pinned) ---------------- */

/** Abandoned checkout steps: day 1, day 3, day 7, then stop. */
export function abandonedCheckoutStep(createdAt: Date, now: Date): 1 | 2 | 3 | null {
  const ageDays = (now.getTime() - createdAt.getTime()) / DAY;
  if (ageDays >= 7 && ageDays < 14) return 3;
  if (ageDays >= 3 && ageDays < 7) return 2;
  if (ageDays >= 1 && ageDays < 3) return 1;
  return null;
}

/** Scholarship award unpaid 14+ days releases the seat; a checkout
 * reservation stuck 3+ days returns to ACCEPTED (seat still held). */
export function scholarshipExpiryAction(
  award: { status: string; createdAt: Date; updatedAt?: Date | null },
  now: Date,
): 'EXPIRE' | 'RELEASE_RESERVATION' | null {
  if ((award.status === 'ACCEPTED' || award.status === 'OFFERED') &&
      now.getTime() - new Date(award.createdAt).getTime() >= 14 * DAY) return 'EXPIRE';
  if (award.status === 'RESERVED' &&
      now.getTime() - new Date(award.updatedAt || award.createdAt).getTime() >= 3 * DAY) {
    return 'RELEASE_RESERVATION';
  }
  return null;
}

/** Instalment ladder: reminder already at 25d (reminders.ts);
 * escalation email at 35d, human exception at 45d. Access pause is
 * never automatic unless DSS_INSTALMENT_ACCESS_PAUSE=on. */
export function instalmentEscalationStage(
  firstPaidAt: Date, now: Date,
): 'NONE' | 'ESCALATION_EMAIL' | 'EXCEPTION' {
  const ageDays = (now.getTime() - firstPaidAt.getTime()) / DAY;
  if (ageDays >= 45) return 'EXCEPTION';
  if (ageDays >= 35) return 'ESCALATION_EMAIL';
  return 'NONE';
}

/** Help Room: 3+ distinct reporters hides content pending review. */
export function helpRoomAutoHide(distinctReporters: number): boolean {
  return distinctReporters >= 3;
}

export interface DigestFacts {
  dateLabel: string;
  newApplications24h: number;
  acceptances24h: number;
  payments24h: number;
  paymentsAmountNGN: number;
  atRiskStudents: number;
  feedbackOverdue: number;
  feedbackCritical: number;
  scholarshipSeatsRemaining: number | null;
  scholarshipSeatsTotal: number | null;
  emailFailures24h: number;
  automationActions: string[];
  exceptions: string[];
  placementSuggestions: string[];
  weeklyLines?: string[];
}

/** Exception-first digest lines: what needs Emmanuel leads. */
export function buildDigestLines(f: DigestFacts): string[] {
  const lines: string[] = [];
  if (f.exceptions.length > 0) {
    lines.push(`<strong>Needs your decision (${f.exceptions.length}):</strong>`);
    for (const e of f.exceptions) lines.push(`• ${e}`);
  } else {
    lines.push('<strong>Nothing needs your decision today.</strong> The school ran itself.');
  }
  lines.push(
    `Yesterday: ${f.newApplications24h} new application(s), ${f.acceptances24h} acceptance(s), ` +
    `${f.payments24h} payment(s) totalling ₦${f.paymentsAmountNGN.toLocaleString()}.`,
  );
  lines.push(
    `Students: ${f.atRiskStudents} at-risk (7+ days idle, outreach sent automatically), ` +
    `coach feedback overdue on ${f.feedbackOverdue} drill(s)` +
    (f.feedbackCritical > 0 ? ` — ${f.feedbackCritical} of those over 48 hours, please chase the coach queue` : '') + '.',
  );
  if (f.scholarshipSeatsTotal !== null && f.scholarshipSeatsRemaining !== null) {
    lines.push(`Scholarship: ${f.scholarshipSeatsRemaining} of ${f.scholarshipSeatsTotal} seats remain.`);
  }
  if (f.placementSuggestions.length > 0) {
    lines.push('<strong>Placement match suggestions (intro sends stay your approval):</strong>');
    for (const s of f.placementSuggestions) lines.push(`• ${s}`);
  }
  if (f.emailFailures24h > 0) {
    lines.push(`<strong>Health:</strong> ${f.emailFailures24h} email(s) failed in the last 24 hours — see DSS Admin → Email Previews.`);
  }
  if (f.automationActions.length > 0) {
    lines.push(`Automation did: ${f.automationActions.join('; ')}.`);
  }
  if (f.weeklyLines && f.weeklyLines.length > 0) {
    lines.push('<strong>Weekly outcomes snapshot:</strong>');
    for (const w of f.weeklyLines) lines.push(`• ${w}`);
  }
  return lines;
}

/* ---------------- Runner ---------------- */

export interface AutomationCounts {
  abandonedCheckout: number;
  scholarshipExpired: number;
  scholarshipReservationsReleased: number;
  instalmentEscalations: number;
  instalmentExceptions: number;
  helpRoomHidden: number;
  atRiskOutreach: number;
  digestSent: number;
  errors: number;
}

async function audit(db: any, orgId: string | null, action: string, resourceType: string, resourceId: string, metadata: any) {
  if (!orgId || !db.auditLog) return;
  try {
    await db.auditLog.create({
      data: {
        actorType: 'SYSTEM', action, resourceType, resourceId,
        metadata: JSON.stringify(metadata || {}), organizationId: orgId,
      },
    });
  } catch { /* audit is best-effort, never blocks automation */ }
}

async function send(opts: Parameters<typeof sendTransactionalEmailEvent>[0]) {
  try { return await sendTransactionalEmailEvent(opts); }
  catch (err) { console.error(`[DSS automation email ${opts.templateId}]`, err); return null; }
}
const sentOk = (res: any) => Boolean(res?.success && res.status === 'SENT');

export async function runDssAutomation(db: any, now: Date = new Date()): Promise<AutomationCounts> {
  const counts: AutomationCounts = {
    abandonedCheckout: 0, scholarshipExpired: 0, scholarshipReservationsReleased: 0,
    instalmentEscalations: 0, instalmentExceptions: 0, helpRoomHidden: 0,
    atRiskOutreach: 0, digestSent: 0, errors: 0,
  };
  const actions: string[] = [];
  const exceptions: string[] = [];
  const today = lagosDay(now);
  const dayAgo = new Date(now.getTime() - DAY);
  let orgId: string | null = null;
  try { orgId = await resolveDssOrganizationId(db); } catch { orgId = null; }

  /* 1. Abandoned checkout recovery (tuition plan awaiting first payment) */
  if (isAutomationEnabled('ABANDONED_CHECKOUT')) {
    try {
      const plans = await db.dssTuitionPlan.findMany({
        where: { status: 'AWAITING_FIRST_PAYMENT' }, take: 200,
      }).catch(() => []);
      for (const plan of plans) {
        const step = abandonedCheckoutStep(new Date(plan.createdAt), now);
        if (!step) continue;
        if (await isEmailOptedOut(db, plan.learnerEmail)) continue;
        const res = await send({
          templateId: 'DSS-30',
          recipientEmail: plan.learnerEmail,
          recipientName: plan.learnerName || '',
          data: {
            first_name: firstName(plan.learnerName),
            programme_name: plan.programmeTitle,
            amount_line: `First instalment ${naira(plan.instalment1Kobo)} of ${naira(plan.totalPayableKobo)} total`,
            step_line: step === 3
              ? 'This is our last reminder about this checkout — your place is not held after this week, but you can restart any time.'
              : 'Your checkout is saved. One payment starts your enrolment, pod placement and Lesson 1.',
            pay_url: `${dssBaseUrl()}/dss/apply`,
            unsubscribe_url: `${dssBaseUrl()}/api/dss/email-optout?email=${encodeURIComponent(plan.learnerEmail)}&token=${emailOptOutToken(plan.learnerEmail)}`,
          },
          deduplicationKey: `dss-abandoned-${plan.id}-step${step}`,
          sourceEvent: 'DSS_ABANDONED_CHECKOUT',
        });
        if (sentOk(res)) counts.abandonedCheckout++;
      }
      if (counts.abandonedCheckout) actions.push(`${counts.abandonedCheckout} abandoned-checkout reminder(s)`);
    } catch (err) { counts.errors++; console.error('[DSS automation abandoned]', err); }
  }

  /* 2. Scholarship seat release on non-payment expiry */
  if (isAutomationEnabled('SCHOLARSHIP_EXPIRY')) {
    try {
      const awards = await db.dssScholarshipAward.findMany({
        where: { status: { in: ['OFFERED', 'ACCEPTED', 'RESERVED'] } }, take: 200,
      }).catch(() => []);
      for (const award of awards) {
        const action = scholarshipExpiryAction(award, now);
        if (!action) continue;
        if (action === 'RELEASE_RESERVATION') {
          await db.dssScholarshipAward.update({
            where: { id: award.id }, data: { status: 'ACCEPTED', orderReference: null },
          }).catch(() => null);
          counts.scholarshipReservationsReleased++;
          await audit(db, orgId, 'DSS_SCHOLARSHIP_RESERVATION_RELEASED', 'DssScholarshipAward', award.id, {});
          continue;
        }
        await db.dssScholarshipAward.update({
          where: { id: award.id }, data: { status: 'EXPIRED' },
        }).catch(() => null);
        counts.scholarshipExpired++;
        await audit(db, orgId, 'DSS_SCHOLARSHIP_EXPIRED', 'DssScholarshipAward', award.id, { learnerEmail: award.learnerEmail });
        await send({
          templateId: 'DSS-31',
          recipientEmail: award.learnerEmail,
          recipientName: award.learnerName || '',
          data: {
            first_name: firstName(award.learnerName),
            price_line: `Full tuition ₦${award.fullTuitionNGN.toLocaleString()} · With first-cohort scholarship (locked rate) you pay ₦${award.payableNGN.toLocaleString()} · You save ₦${(award.fullTuitionNGN - award.payableNGN).toLocaleString()}`,
            apply_url: `${dssBaseUrl()}/dss/scholarship`,
          },
          deduplicationKey: `dss-scholarship-expired-${award.id}`,
          sourceEvent: 'DSS_SCHOLARSHIP_EXPIRED',
        });
      }
      if (counts.scholarshipExpired) actions.push(`${counts.scholarshipExpired} unpaid scholarship seat(s) released back to the pool`);
      if (counts.scholarshipReservationsReleased) actions.push(`${counts.scholarshipReservationsReleased} stuck checkout reservation(s) released`);
    } catch (err) { counts.errors++; console.error('[DSS automation scholarship expiry]', err); }
  }

  /* 3. Instalment overdue escalation ladder */
  if (isAutomationEnabled('INSTALMENT_ESCALATION')) {
    try {
      const plans = await db.dssTuitionPlan.findMany({
        where: { status: 'ACTIVE_BALANCE_OUTSTANDING' }, take: 200,
      }).catch(() => []);
      for (const plan of plans) {
        if (!plan.firstPaidAt) continue;
        const stage = instalmentEscalationStage(new Date(plan.firstPaidAt), now);
        if (stage === 'NONE') continue;
        const paidKobo = plan.instalment1Kobo + (plan.secondPaidAt ? plan.instalment2Kobo : 0);
        const balanceKobo = plan.totalPayableKobo - paidKobo;
        if (balanceKobo <= 0) continue;
        if (stage === 'EXCEPTION') {
          counts.instalmentExceptions++;
          exceptions.push(
            `Instalment 45+ days outstanding: ${plan.learnerName || plan.learnerEmail} owes ${naira(balanceKobo)} on ${plan.programmeTitle}. ` +
            `Decide: agree a plan, pause access, or write off. Nothing was paused automatically.`,
          );
          if ((process.env.DSS_INSTALMENT_ACCESS_PAUSE || '').trim().toLowerCase() === 'on') {
            const student = await db.studentProfile.findFirst({
              where: { user: { email: plan.learnerEmail } },
            }).catch(() => null);
            if (student) {
              await db.enrollment.updateMany({
                where: { studentId: student.id, status: 'ACTIVE' }, data: { status: 'PAUSED' },
              }).catch(() => null);
              await audit(db, orgId, 'DSS_INSTALMENT_ACCESS_PAUSED', 'DssTuitionPlan', plan.id, { learnerEmail: plan.learnerEmail });
            }
          }
          continue;
        }
        const res = await send({
          templateId: 'DSS-32',
          recipientEmail: plan.learnerEmail,
          recipientName: plan.learnerName || '',
          data: {
            first_name: firstName(plan.learnerName),
            programme_name: plan.programmeTitle,
            balance_amount: naira(balanceKobo),
            pay_url: `${dssBaseUrl()}/dss/dashboard`,
          },
          deduplicationKey: `dss-instalment-escalation-${plan.id}-${today.slice(0, 7)}`,
          sourceEvent: 'DSS_INSTALMENT_ESCALATION',
        });
        if (sentOk(res)) counts.instalmentEscalations++;
      }
      if (counts.instalmentEscalations) actions.push(`${counts.instalmentEscalations} instalment escalation email(s)`);
    } catch (err) { counts.errors++; console.error('[DSS automation instalments]', err); }
  }

  /* 4. Help Room auto-hide at 3+ distinct reporters */
  if (isAutomationEnabled('HELP_ROOM_AUTOHIDE')) {
    try {
      const reports = await db.helpRoomReport.findMany({
        where: { status: 'OPEN' }, take: 500,
      }).catch(() => []);
      const byPost = new Map<string, Set<string>>();
      const byReply = new Map<string, Set<string>>();
      for (const r of reports) {
        if (r.postId) {
          if (!byPost.has(r.postId)) byPost.set(r.postId, new Set());
          byPost.get(r.postId)!.add(r.reporterStudentId);
        }
        if (r.replyId) {
          if (!byReply.has(r.replyId)) byReply.set(r.replyId, new Set());
          byReply.get(r.replyId)!.add(r.reporterStudentId);
        }
      }
      for (const [postId, reporters] of byPost) {
        if (!helpRoomAutoHide(reporters.size)) continue;
        const post = await db.helpRoomPost.findUnique({ where: { id: postId } }).catch(() => null);
        if (!post || post.status === 'HIDDEN') continue;
        await db.helpRoomPost.update({ where: { id: postId }, data: { status: 'HIDDEN' } }).catch(() => null);
        counts.helpRoomHidden++;
        await audit(db, orgId, 'DSS_HELPROOM_AUTOHIDE', 'HelpRoomPost', postId, { reporters: reporters.size });
        exceptions.push(`Help Room post auto-hidden after ${reporters.size} reports — review in DSS Admin → Help Room (restore or keep hidden).`);
      }
      for (const [replyId, reporters] of byReply) {
        if (!helpRoomAutoHide(reporters.size)) continue;
        const reply = await db.helpRoomReply.findUnique({ where: { id: replyId } }).catch(() => null);
        if (!reply || reply.status === 'HIDDEN') continue;
        await db.helpRoomReply.update({ where: { id: replyId }, data: { status: 'HIDDEN' } }).catch(() => null);
        counts.helpRoomHidden++;
        await audit(db, orgId, 'DSS_HELPROOM_AUTOHIDE', 'HelpRoomReply', replyId, { reporters: reporters.size });
        exceptions.push(`Help Room reply auto-hidden after ${reporters.size} reports — review in DSS Admin → Help Room.`);
      }
      if (counts.helpRoomHidden) actions.push(`${counts.helpRoomHidden} Help Room item(s) auto-hidden pending your review`);
    } catch (err) { counts.errors++; console.error('[DSS automation help room]', err); }
  }

  /* 5. At-risk outreach: 7+ days idle (nudge at 3d lives in reminders) */
  let atRiskStudents = 0;
  if (isAutomationEnabled('AT_RISK_OUTREACH')) {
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
        if (idleDays < 7) continue;
        atRiskStudents++;
        if (await isEmailOptedOut(db, user.email)) continue;
        const weekKey = Math.floor(now.getTime() / (7 * DAY));
        const res = await send({
          templateId: 'DSS-34',
          recipientEmail: user.email,
          recipientName: user.name || '',
          data: {
            first_name: firstName(user.name),
            dashboard_url: `${dssBaseUrl()}/dss/dashboard`,
            unsubscribe_url: `${dssBaseUrl()}/api/dss/email-optout?email=${encodeURIComponent(user.email)}&token=${emailOptOutToken(user.email)}`,
          },
          deduplicationKey: `dss-atrisk-${e.studentId}-${weekKey}`,
          sourceEvent: 'DSS_AT_RISK_OUTREACH',
        });
        if (sentOk(res)) counts.atRiskOutreach++;
      }
      if (counts.atRiskOutreach) actions.push(`${counts.atRiskOutreach} at-risk outreach email(s)`);
    } catch (err) { counts.errors++; console.error('[DSS automation at-risk]', err); }
  }

  /* 6. Facts for the digest: feedback SLA, placement suggestions, health */
  let feedbackOverdue = 0;
  let feedbackCritical = 0;
  const placementSuggestions: string[] = [];
  try {
    const completed = await db.practiceSession.findMany({
      where: { status: 'COMPLETED', completedAt: { lt: new Date(now.getTime() - DAY) } },
      select: { id: true, completedAt: true },
      take: 500,
    }).catch(() => []);
    if (completed.length > 0) {
      const feedback = await db.dssCoachFeedback.findMany({
        where: { sessionId: { in: completed.map((s: any) => s.id) } },
        select: { sessionId: true },
      }).catch(() => []);
      const done = new Set(feedback.map((f: any) => f.sessionId));
      for (const s of completed) {
        if (done.has(s.id)) continue;
        feedbackOverdue++;
        if (now.getTime() - new Date(s.completedAt).getTime() >= 3 * DAY) feedbackCritical++;
      }
    }
  } catch (err) { counts.errors++; console.error('[DSS automation feedback SLA]', err); }

  try {
    const credentials = await db.verifiableCredential.findMany({
      where: { status: 'ACTIVE' },
      include: { user: { select: { name: true, email: true } } },
      take: 100,
    }).catch(() => []);
    const employers = await db.placementEmployer.findMany({
      where: { status: 'ACTIVE' }, take: 50,
    }).catch(() => []);
    if (credentials.length > 0 && employers.length > 0) {
      const placements = await db.placement.findMany({
        where: { status: { in: ['PROPOSED', 'ACTIVE'] } },
        select: { studentId: true },
        take: 500,
      }).catch(() => []);
      const placedStudentIds = new Set(placements.map((p: any) => p.studentId));
      for (const cred of credentials) {
        const student = await db.studentProfile.findFirst({
          where: { userId: cred.userId }, select: { id: true },
        }).catch(() => null);
        if (student && placedStudentIds.has(student.id)) continue;
        const employer = employers[0];
        placementSuggestions.push(
          `${cred.user?.name || cred.user?.email} is certified (${cred.verifiedScore}/16) with no placement yet — ` +
          `suggested match: ${employer.name} (${employer.rolesNeeded}). Draft intro waits in DSS Admin → Placement; sending is your approval.`,
        );
        if (placementSuggestions.length >= 5) break;
      }
    } else if (credentials.length > 0 && employers.length === 0) {
      exceptions.push(`${credentials.length} certified student(s) in the talent pool but no active placement employer yet — employer recruitment is the bottleneck.`);
    }
  } catch (err) { counts.errors++; console.error('[DSS automation placement]', err); }

  /* 7. Daily exception-first digest (+ Monday weekly snapshot) */
  if (isAutomationEnabled('DAILY_DIGEST')) {
    try {
      const [newApps, acceptances, plansPaid, emailFailures, cohorts] = await Promise.all([
        db.lead.count({
          where: { source: { startsWith: 'DSS' }, createdAt: { gte: dayAgo } },
        }).catch(() => 0),
        db.dssScholarshipAward.count({ where: { createdAt: { gte: dayAgo } } }).catch(() => 0),
        db.dssTuitionPlan.findMany({
          where: { OR: [{ firstPaidAt: { gte: dayAgo } }, { settledAt: { gte: dayAgo } }] },
          take: 100,
        }).catch(() => []),
        db.transactionalEmailLog.count({
          where: { status: 'FAILED', createdAt: { gte: dayAgo } },
        }).catch(() => 0),
        db.cohort.findMany({
          where: { scholarshipOpen: true },
          select: { id: true, scholarshipSeats: true },
          take: 10,
        }).catch(() => []),
      ]);
      let seatsRemaining: number | null = null;
      let seatsTotal: number | null = null;
      if (cohorts.length > 0) {
        seatsTotal = cohorts.reduce((sum: number, c: any) => sum + (c.scholarshipSeats || 0), 0);
        const consuming = await db.dssScholarshipAward.count({
          where: {
            cohortId: { in: cohorts.map((c: any) => c.id) },
            status: { in: ['ACCEPTED', 'RESERVED', 'REDEEMED'] },
          },
        }).catch(() => 0);
        seatsRemaining = Math.max(0, (seatsTotal || 0) - consuming);
      }
      const paymentsAmountNGN = plansPaid.reduce(
        (sum: number, p: any) => sum + Math.round((p.instalment1Kobo || 0) / 100), 0,
      );

      const isMonday = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', weekday: 'short' }).format(now) === 'Mon';
      let weeklyLines: string[] | undefined;
      if (isMonday) {
        const [enrolled, certified, placed] = await Promise.all([
          db.enrollment.count({ where: { status: 'ACTIVE' } }).catch(() => 0),
          db.verifiableCredential.count({ where: { status: 'ACTIVE' } }).catch(() => 0),
          db.placement.count({ where: { status: { in: ['ACTIVE', 'COMPLETED'] } } }).catch(() => 0),
        ]);
        weeklyLines = [
          `Active enrolments: ${enrolled}`,
          `Certified (12/16 verified): ${certified}`,
          `Placements active/completed: ${placed}`,
          'Full funnel with denominators: closecrafthq.com/dss/outcomes',
        ];
      }

      const lines = buildDigestLines({
        dateLabel: today,
        newApplications24h: newApps,
        acceptances24h: acceptances,
        payments24h: plansPaid.length,
        paymentsAmountNGN,
        atRiskStudents,
        feedbackOverdue,
        feedbackCritical,
        scholarshipSeatsRemaining: seatsRemaining,
        scholarshipSeatsTotal: seatsTotal,
        emailFailures24h: emailFailures,
        automationActions: actions,
        exceptions,
        placementSuggestions,
        weeklyLines,
      });

      const recipients = getNotificationRecipients('DSS').all;
      for (const recipient of recipients) {
        const res = await send({
          templateId: 'DSS-33',
          recipientEmail: recipient,
          recipientName: 'Emmanuel',
          data: {
            first_name: 'Emmanuel',
            date_label: today,
            digest_lines: lines,
            dashboard_url: `${dssBaseUrl()}/dss/admin`,
          },
          deduplicationKey: `dss-digest-${today}-${recipient}`,
          sourceEvent: 'DSS_DAILY_DIGEST',
        });
        if (sentOk(res)) counts.digestSent++;
      }
      await audit(db, orgId, 'DSS_AUTOMATION_RUN', 'DssAutomation', today, { ...counts, exceptions: exceptions.length });
    } catch (err) { counts.errors++; console.error('[DSS automation digest]', err); }
  }

  return counts;
}
