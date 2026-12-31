import { NextResponse } from 'next/server';
import { safePublicError, logApiError } from '@/lib/apiGuard';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import {
  createPost, createReply, markHelpful, markAnswered, reportContent,
  HelpRoomError, type HelpRoomDb,
} from '@/lib/dss/help-room';
import { sendTransactionalEmail } from '@/lib/email';
import { rateLimit } from '@/lib/rateLimit';

const hrDb = () => db as unknown as HelpRoomDb;

/**
 * Cohort Help Room actions. Plain errors only — raw errors never
 * reach students. Reply notification: one email to the asker when a
 * classmate replies (best-effort; failure never blocks the reply).
 */
export async function POST(request: Request) {
  const session = await auth();
  const userId = (session as any)?.user?.id as string | undefined;
  if (!userId) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 });
  const limiter = await rateLimit(`dss-help-room:${userId}`, 60, 10 * 60 * 1000);
  if (!limiter.allowed) {
    return NextResponse.json({ error: 'You are doing that too fast. Please wait a few minutes.' }, { status: 429 });
  }

  let body: any = {};
  try { body = await request.json(); } catch { /* handled below */ }

  try {
    switch (body?.action) {
      case 'create-post': {
        const post = await createPost(hrDb(), userId, String(body.cohortId || ''), { title: body.title, body: body.body });
        return NextResponse.json({ ok: true, postId: post.id });
      }
      case 'create-reply': {
        const { reply, notifyStudentId } = await createReply(hrDb(), userId, String(body.postId || ''), { body: body.body });
        if (notifyStudentId) {
          notifyAsker(notifyStudentId).catch(() => null);
        }
        return NextResponse.json({ ok: true, replyId: reply.id });
      }
      case 'mark-helpful':
        await markHelpful(hrDb(), userId, String(body.replyId || ''));
        return NextResponse.json({ ok: true });
      case 'mark-answered':
        await markAnswered(hrDb(), userId, String(body.postId || ''));
        return NextResponse.json({ ok: true });
      case 'report':
        await reportContent(hrDb(), userId, { postId: body.postId, replyId: body.replyId, reason: body.reason });
        return NextResponse.json({ ok: true, message: 'Thank you. The DSS team will look at this.' });
      default:
        return NextResponse.json({ error: 'We could not do that. Please refresh and try again.' }, { status: 400 });
    }
  } catch (err) {
    if (err instanceof HelpRoomError) {
      return NextResponse.json({ error: safePublicError(err, 'Something went wrong. Please try again.', 400) }, { status: 400 });
    }
    logApiError('[help-room]', err);
    return NextResponse.json({ error: 'Something went wrong. Your words are safe — please try again in a moment.' }, { status: 500 });
  }
}

async function notifyAsker(studentProfileId: string) {
  const profile = await (db as any).studentProfile.findUnique({
    where: { id: studentProfileId },
    include: { user: { select: { email: true, name: true } } },
  });
  const email = profile?.user?.email;
  if (!email) return;
  await sendTransactionalEmail({
    to: email,
    subject: 'A classmate replied in your DSS help room',
    text: 'Good news — a classmate replied to your question in the DSS help room. Open your help room to read it, and mark it helpful if it solved your problem: https://www.closecrafthq.com/dss/help-room',
    html: '<p>Good news — a classmate replied to your question in the DSS help room.</p><p><a href="https://www.closecrafthq.com/dss/help-room">Open your help room</a> to read it, and mark it helpful if it solved your problem.</p>',
  });
}
