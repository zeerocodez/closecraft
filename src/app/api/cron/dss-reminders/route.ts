import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { verifyCronAuth } from '@/lib/apiSecurity';
import { runDssReminders } from '@/lib/dss/reminders';

/** Daily DSS reminders (masterclass, nudges, instalments). */
export async function GET(request: Request) {
  const cronCheck = verifyCronAuth(request);
  if (!cronCheck.authorized) {
    return cronCheck.response || new NextResponse('Unauthorized', { status: 401 });
  }
  const counts = await runDssReminders(db as any);
  return NextResponse.json({ ok: true, ...counts });
}
