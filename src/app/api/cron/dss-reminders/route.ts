import { NextResponse } from 'next/server';
import { logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import { verifyCronAuth } from '@/lib/apiSecurity';
import { runDssReminders } from '@/lib/dss/reminders';
import { runScholarshipDriveEmails } from '@/lib/dss/scholarship-emails';
import { sweepWaitingApplicants } from '@/lib/dss/auto-admissions';
import { resolveDssOrganizationId } from '@/lib/dss/home-org';
import { runDssAutomation } from '@/lib/dss/automation';
import { dispatchNotificationAlert } from '@/lib/notifications/router';

/** Daily DSS reminders (masterclass, nudges, instalments). */
export async function GET(request: Request) {
  const cronCheck = verifyCronAuth(request);
  if (!cronCheck.authorized) {
    return cronCheck.response || new NextResponse('Unauthorized', { status: 401 });
  }
  const counts = await runDssReminders(db as any);
  const scholarship = await runScholarshipDriveEmails(db as any);
  // Automatic admissions sweep: waiting applicants are processed /
  // invited daily so nobody sits in a manual queue (idempotent).
  let admissions: any = { processed: 0 };
  try {
    const orgId = await resolveDssOrganizationId(db as any, null);
    if (orgId) admissions = await sweepWaitingApplicants(db as any, orgId);
  } catch (err) { logApiError('[dss-auto-admissions sweep]', err); }
  let automation: Record<string, number> = {};
  try {
    automation = { ...(await runDssAutomation(db as any)) };
  } catch (err) {
    logApiError('[DSS automation cron]', err);
    automation = { automationError: 1 };
    await dispatchNotificationAlert({
      category: 'DSS',
      subject: 'DSS automation cron failed — check today',
      html: '<p>The daily DSS automation run failed. Reminders and follow-ups still ran. Check Vercel logs for [DSS automation cron].</p>',
      text: 'The daily DSS automation run failed. Reminders and follow-ups still ran. Check Vercel logs for [DSS automation cron].',
    }).catch(() => null);
  }
  return NextResponse.json({ ok: true, ...counts, ...scholarship, admissions, automation });
}
