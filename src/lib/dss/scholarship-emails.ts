/**
 * DSS 50% scholarship drive email flow (11 Dec 2026).
 * Sequence for enquiries/signups/masterclass list who have not
 * enrolled: ANNOUNCE → VALUE → OBJECTION → SEATS (+ LAST_CALL only
 * when a real application deadline is within 3 days). Runs from the
 * daily DSS cron; dedupe key per learner+step; stops on enrolment
 * or opt-out; sends logged via TransactionalEmailLog (admin Email
 * Previews visibility). Only runs while the drive is OPEN with
 * seats remaining — closed/full means no drive mail, honestly.
 */
import { sendTransactionalEmailEvent } from '@/lib/email/service';
import { emailOptOutToken, isEmailOptedOut } from './account-claim';
import { dssBaseUrl } from './emails';
import {
  getScholarshipDriveState,
  scholarshipPriceFor,
  scholarshipStepDue,
  scholarshipTemplateFor,
  type ScholarshipEmailStep,
} from './scholarship';

const firstName = (name?: string | null) => (name || '').trim().split(' ')[0] || 'there';

export async function runScholarshipDriveEmails(db: any, now: Date = new Date()) {
  const counts = { scholarshipEmails: 0, skipped: 0, errors: 0 };
  try {
    const { cohort, seats } = await getScholarshipDriveState(db);
    if (!seats.open) return counts;

    const price = scholarshipPriceFor('dss-career-sprint')!;
    const deadline = cohort?.applicationDeadline ? new Date(cohort.applicationDeadline) : null;
    const lastCallWindow =
      deadline !== null && deadline.getTime() > now.getTime() &&
      deadline.getTime() - now.getTime() <= 3 * 86400000;

    // Enquiries/signups: DSS-sourced leads, not won/lost, recent
    // enough that a drive email is still relevant (45 days).
    const leads = await db.lead.findMany({
      where: {
        source: { contains: 'DSS' },
        status: { notIn: ['WON', 'LOST'] },
        createdAt: { gte: new Date(now.getTime() - 45 * 86400000) },
      },
      orderBy: { createdAt: 'asc' },
      take: 300,
    }).catch(() => []);

    for (const lead of leads) {
      const email = (lead.email || '').trim().toLowerCase();
      if (!email) { counts.skipped++; continue; }
      try {
        // Stop on enrolment: an active enrolment ends the sequence.
        const user = await db.user.findUnique({ where: { email } }).catch(() => null);
        if (user) {
          const profile = await db.studentProfile.findFirst({ where: { userId: user.id } }).catch(() => null);
          if (profile) {
            const enrolled = await db.enrollment.findFirst({
              where: { studentId: profile.id, status: 'ACTIVE' },
            }).catch(() => null);
            if (enrolled) { counts.skipped++; continue; }
          }
        }
        if (await isEmailOptedOut(db, email)) { counts.skipped++; continue; }

        let step: ScholarshipEmailStep | null = scholarshipStepDue(new Date(lead.createdAt), now);
        if (lastCallWindow) step = 'LAST_CALL';
        if (!step) { counts.skipped++; continue; }

        const res = await sendTransactionalEmailEvent({
          templateId: scholarshipTemplateFor(step) as any,
          recipientEmail: email,
          recipientName: lead.name || '',
          data: {
            first_name: firstName(lead.name),
            price_line: price.line,
            seats_line: seats.message,
            apply_url: `${dssBaseUrl()}/dss/scholarship`,
            unsubscribe_url: `${dssBaseUrl()}/api/dss/email-optout?email=${encodeURIComponent(email)}&token=${emailOptOutToken(email)}`,
          },
          deduplicationKey: `dss-scholarship-${step.toLowerCase()}-${email}`,
          sourceEvent: 'DSS_SCHOLARSHIP_DRIVE',
        });
        if (res) counts.scholarshipEmails++;
      } catch (err) {
        counts.errors++;
        console.error('[Scholarship drive email failed]', err);
      }
    }
  } catch (err) {
    counts.errors++;
    console.error('[Scholarship drive runner failed]', err);
  }
  return counts;
}
