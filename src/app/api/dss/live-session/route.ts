import { NextResponse } from 'next/server';
import { logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { resolveDssOrganizationId } from '@/lib/dss/home-org';
import { rateLimit } from '@/lib/rateLimit';

/** Student actions for the weekend live masterclass: ask a question
 *  beforehand, mark attendance. Plain errors only. */
export async function POST(req: Request) {
  const session = await auth();
  const userId = (session as any)?.user?.id;
  if (!userId) return NextResponse.json({ error: 'Please sign in first.' }, { status: 401 });
  const limiter = await rateLimit(`dss-live-session:${userId}`, 30, 10 * 60 * 1000);
  if (!limiter.allowed) {
    return NextResponse.json({ error: 'You are doing that too fast. Please wait a few minutes.' }, { status: 429 });
  }
  const organizationId = await resolveDssOrganizationId(db as any, (session as any)?.organizationId);
  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Please try again.' }, { status: 400 }); }
  const d = db as any;
  try {
    if (body.action === 'ask') {
      const question = String(body.question || '').trim();
      if (!body.sessionId || question.length < 5) {
        return NextResponse.json({ error: 'Write your question in a full sentence so your teacher can answer it well.' }, { status: 400 });
      }
      await d.dssLiveQuestion.create({
        data: {
          organizationId, sessionId: body.sessionId, studentUserId: userId,
          studentName: (session as any)?.user?.name || null, question: question.slice(0, 1000),
        },
      });
      return NextResponse.json({ ok: true, message: 'Question sent. Your teacher will answer it in the live class.' });
    }
    if (body.action === 'attend') {
      if (!body.sessionId) return NextResponse.json({ error: 'No live class selected.' }, { status: 400 });
      await d.dssLiveAttendance.upsert({
        where: { sessionId_studentUserId: { sessionId: body.sessionId, studentUserId: userId } },
        create: { sessionId: body.sessionId, studentUserId: userId }, update: {},
      });
      return NextResponse.json({ ok: true, message: 'Attendance marked. Enjoy the class.' });
    }
    return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
  } catch (err) {
    logApiError('[DSS live-session]', err);
    return NextResponse.json({ error: 'That did not save. Please try again in a minute.' }, { status: 500 });
  }
}
