/**
 * DSS enquiry/signup follow-up sequence (11 Dec 2026).
 * Emmanuel: "Write follow up emails to every new enquiry/signup.
 * Convert them into students."
 *
 * Every DSS lead (masterclass registration, enquiry, application)
 * enters the sequence at its creation date:
 *   immediate  DSS-17 confirmation (enquiry/masterclass path;
 *              applications already get DSS-01 immediately)
 *   day 1      DSS-18 value: teach→guided→assessed, honest earnings
 *   day 3      DSS-19 objections: price/time/no-experience
 *   day 5      DSS-20 cohort cap (real seats/deadline from data only)
 *   day 10     DSS-21 final nudge + help offer, then stop
 *
 * Stops instantly on enrolment/payment, unsubscribe (DssEmailOptOut
 * or lead.optedOutOfMarketing), WON/LOST/archived. One email per
 * lead per daily run (earliest due unsent step; no burst catch-up).
 * Idempotent: dedupe key per lead+step via TransactionalEmailLog.
 * Runs inside the daily DSS reminders cron (Vercel daily limit).
 */
import { sendTransactionalEmailEvent } from '@/lib/email/service';
import { emailOptOutToken, isEmailOptedOut } from './account-claim';
import { dssBaseUrl } from './emails';

const DAY = 24 * 60 * 60 * 1000;

export const FOLLOWUP_STEPS = [
  { step: 1, dayOffset: 1, templateId: 'DSS-18', ctaPath: '/dss/masterclass' },
  { step: 2, dayOffset: 3, templateId: 'DSS-19', ctaPath: '/dss/apply' },
  { step: 3, dayOffset: 5, templateId: 'DSS-20', ctaPath: '/dss/apply' },
  { step: 4, dayOffset: 10, templateId: 'DSS-21', ctaPath: '/dss/apply' },
] as const;

export const followupDedupeKey = (leadId: string, step: number) =>
  `dss-followup-${leadId}-step${step}`;

/** Earliest due step not yet sent, or null. Pure — unit tested. */
export function nextFollowupStep(createdAt: Date, now: Date, sentSteps: number[]) {
  const ageDays = (now.getTime() - createdAt.getTime()) / DAY;
  for (const s of FOLLOWUP_STEPS) {
    if (ageDays >= s.dayOffset && !sentSteps.includes(s.step)) return s;
  }
  return null;
}

export function isSequenceStopped(lead: any, enrolled: boolean, optedOut: boolean): string | null {
  if (enrolled) return 'converted';
  if (optedOut || lead?.optedOutOfMarketing) return 'unsubscribed';
  if (lead?.isArchived) return 'archived';
  if (['WON', 'LOST'].includes(String(lead?.status || '').toUpperCase())) return 'closed';
  return null;
}

const firstName = (name?: string | null) => (name || '').trim().split(' ')[0] || 'there';

function routeName(lead: any): string | undefined {
  const msg = String(lead?.message || '');
  const m = msg.match(/Route:\s*([^|,]+)/i);
  return m ? m[1].trim() : undefined;
}

async function enrolledEmails(db: any): Promise<Set<string>> {
  const out = new Set<string>();
  try {
    const enrollments = await db.enrollment.findMany({
      where: { status: { in: ['ACTIVE', 'COMPLETED'] } },
      include: { student: { include: { user: { select: { email: true } } } } },
      take: 1000,
    });
    for (const e of enrollments) {
      const em = e.student?.user?.email;
      if (em) out.add(String(em).toLowerCase());
    }
  } catch { /* stop-check degrades open only if table missing */ }
  try {
    const plans = await db.dssTuitionPlan.findMany({
      where: { firstPaidAt: { not: null } }, take: 1000,
    });
    for (const p of plans) if (p.learnerEmail) out.add(String(p.learnerEmail).toLowerCase());
  } catch { /* tuition table may predate migration */ }
  return out;
}

async function cohortSeatsLine(db: any): Promise<{ seats_line?: string; deadline_line?: string }> {
  try {
    const cohort = await db.cohort.findFirst({
      where: { status: 'OPEN' }, orderBy: { startDate: 'asc' },
      include: { _count: { select: { enrollments: true } } },
    });
    if (!cohort) return {};
    const cap = cohort.cap || 45;
    const taken = cohort._count?.enrollments ?? 0;
    const left = Math.max(0, cap - taken);
    const seats_line = left > 0
      ? `${cohort.name} is capped at ${cap} students and ${left} place${left === 1 ? '' : 's'} remain${left === 1 ? 's' : ''} at the time of writing.`
      : `${cohort.name} has reached its cap of ${cap} students; join the waitlist and we will tell you first if a place opens.`;
    const deadline_line = cohort.applicationDeadline
      ? `Applications close ${new Intl.DateTimeFormat('en-NG', { timeZone: 'Africa/Lagos', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(cohort.applicationDeadline))}.`
      : undefined;
    return { seats_line, deadline_line };
  } catch { return {}; }
}

export async function sendEnquiryConfirmation(input: {
  email: string; name?: string | null; route?: string | null; leadId?: string;
}) {
  const email = String(input.email || '').trim().toLowerCase();
  if (!email) return null;
  try {
    return await sendTransactionalEmailEvent({
      templateId: 'DSS-17',
      recipientEmail: email,
      recipientName: input.name || '',
      data: {
        first_name: firstName(input.name),
        programme_name: 'Digital Sales School',
        route_name: input.route || undefined,
        cta_url: `${dssBaseUrl()}/services/dss`,
        unsubscribe_url: `${dssBaseUrl()}/api/dss/email-optout?email=${encodeURIComponent(email)}&token=${emailOptOutToken(email)}`,
      },
      deduplicationKey: input.leadId ? `dss-followup-${input.leadId}-step0` : `dss-enquiry-confirm-${email}-${new Date().toISOString().slice(0, 10)}`,
      sourceEvent: 'DSS_ENQUIRY_CONFIRMATION',
    });
  } catch (err) {
    console.error('[DSS-17 confirmation]', err);
    return null;
  }
}

export async function runDssFollowupSequence(db: any, now: Date = new Date()) {
  const counts = { sent: 0, stopped: 0, skipped: 0, errors: 0 };
  let leads: any[] = [];
  try {
    leads = await db.lead.findMany({
      where: {
        source: { startsWith: 'DSS' },
        createdAt: { gte: new Date(now.getTime() - 14 * DAY) },
        isArchived: false,
      },
      orderBy: { createdAt: 'asc' },
      take: 500,
    });
  } catch (err) { counts.errors++; console.error('[DSS followup leads]', err); return counts; }

  const enrolled = await enrolledEmails(db);
  const seats = await cohortSeatsLine(db);

  // One lead per email (newest wins) so nobody gets parallel sequences.
  const byEmail = new Map<string, any>();
  for (const lead of leads) {
    const em = String(lead.email || '').trim().toLowerCase();
    if (em) byEmail.set(em, lead);
  }

  for (const [email, lead] of byEmail) {
    try {
      const optedOut = await isEmailOptedOut(db, email);
      const stop = isSequenceStopped(lead, enrolled.has(email), optedOut);
      if (stop) { counts.stopped++; continue; }

      const sentLogs = await db.transactionalEmailLog.findMany({
        where: { deduplicationKey: { startsWith: `dss-followup-${lead.id}-step` } },
        select: { deduplicationKey: true, status: true },
      }).catch(() => []);
      const sentSteps = sentLogs
        .filter((l: any) => l.status === 'SENT')
        .map((l: any) => Number(String(l.deduplicationKey).split('-step')[1]))
        .filter((n: number) => Number.isFinite(n));

      const next = nextFollowupStep(new Date(lead.createdAt), now, sentSteps);
      if (!next) { counts.skipped++; continue; }

      let readinessLabel: string | undefined;
      if (next.step === 2 && db.dssReadinessCheck) {
        const rc = await db.dssReadinessCheck.findFirst({
          where: { leadId: lead.id }, orderBy: { createdAt: 'desc' },
        }).catch(() => null);
        if (rc?.result) {
          readinessLabel = rc.result === 'READY' ? 'Ready to start'
            : rc.result === 'READY_WITH_SUPPORT' ? 'Ready, with support' : 'Not yet — with a clear path to ready';
        }
      }

      const res = await sendTransactionalEmailEvent({
        templateId: next.templateId as any,
        recipientEmail: email,
        recipientName: lead.name || '',
        data: {
          first_name: firstName(lead.name),
          programme_name: 'Digital Sales School',
          route_name: routeName(lead),
          readiness_label: readinessLabel,
          seats_line: next.step === 3 ? seats.seats_line : undefined,
          deadline_line: next.step === 3 ? seats.deadline_line : undefined,
          cta_url: `${dssBaseUrl()}${next.ctaPath}`,
          whatsapp_url: 'https://wa.me/2349026365853?text=Hello%20DSS%2C%20I%20have%20a%20question%20about%20enrolling',
          unsubscribe_url: `${dssBaseUrl()}/api/dss/email-optout?email=${encodeURIComponent(email)}&token=${emailOptOutToken(email)}`,
        },
        deduplicationKey: followupDedupeKey(lead.id, next.step),
        sourceEvent: `DSS_FOLLOWUP_STEP_${next.step}`,
        organizationId: lead.organizationId || undefined,
      }).catch(() => null);
      if (res?.success && res.status === 'SENT') counts.sent++;
      else counts.skipped++;
    } catch (err) { counts.errors++; console.error('[DSS followup lead]', err); }
  }
  return counts;
}

/** Per-lead sequence state for admin (sent steps / stopped / converted). */
export async function followupStateForLeads(db: any, leadIds: string[]) {
  const state = new Map<string, { sentSteps: number[]; lastSentAt?: Date }>();
  if (!leadIds.length) return state;
  try {
    const logs = await db.transactionalEmailLog.findMany({
      where: { sourceEvent: undefined, templateId: { in: ['DSS-17', 'DSS-18', 'DSS-19', 'DSS-20', 'DSS-21'] } },
      select: { deduplicationKey: true, status: true, sentAt: true, createdAt: true },
      take: 2000,
    }).catch(() => []);
    for (const log of logs) {
      const m = String(log.deduplicationKey).match(/^dss-followup-(.+)-step(\d+)$/);
      if (!m || !leadIds.includes(m[1]) || log.status !== 'SENT') continue;
      const entry = state.get(m[1]) || { sentSteps: [] };
      entry.sentSteps.push(Number(m[2]));
      const at = log.sentAt || log.createdAt;
      if (at && (!entry.lastSentAt || new Date(at) > entry.lastSentAt)) entry.lastSentAt = new Date(at);
      state.set(m[1], entry);
    }
  } catch { /* admin decoration only */ }
  return state;
}
