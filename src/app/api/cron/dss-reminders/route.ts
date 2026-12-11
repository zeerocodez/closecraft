import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { verifyCronAuth } from '@/lib/apiSecurity';
import { runDssReminders } from '@/lib/dss/reminders';
import { runScholarshipDriveEmails } from '@/lib/dss/scholarship-emails';
import { runDssAutomation } from '@/lib/dss/automation';
import { dispatchNotificationAlert } from '@/lib/notifications/router';

/** Daily DSS reminders + follow-ups + scholarship drive + full automation. */
export async function GET(request: Request) {
  const cronCheck = verifyCronAuth(request);
  if (!cronCheck.authorized) {
    return cronCheck.response || new NextResponse('Unauthorized', { status: 401 });
  }
  const counts = await runDssReminders(db as any);
  const scholarship = await runScholarshipDriveEmails(db as any);
  let automation: Record<string, number> = {};
  try {
    automation = { ...(await runDssAutomation(db as any)) };
  } catch (err) {
    // Cron failure must never be silent: alert Emmanuel directly.
    console.error('[DSS automation cron]', err);
    automation = { automationError: 1 };
    await dispatchNotificationAlert({
      category: 'DSS',
      subject: 'DSS automation cron failed — check today',
      html: '<p>The daily DSS automation run failed. Reminders and follow-ups still ran. Check Vercel logs for [DSS automation cron].</p>',
      text: 'The daily DSS automation run failed. Reminders and follow-ups still ran. Check Vercel logs for [DSS automation cron].',
    }).catch(() => null);
  }
  return NextResponse.json({ ok: true, ...counts, ...scholarship, automation });
}
