import { NextResponse } from 'next/server';
import { logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import { requireDssAdmin, hasSession } from '@/lib/dss/admin-guard';
import { adminModerate, type HelpRoomDb } from '@/lib/dss/help-room';

/** Admin moderation for the cohort Help Room: hide post/reply, dismiss report. */
export async function POST(request: Request) {
  const admin = await requireDssAdmin();
  if (!admin) {
    const signedIn = await hasSession();
    return NextResponse.json({ error: signedIn ? 'Admins only.' : 'Please sign in.' }, { status: signedIn ? 403 : 401 });
  }
  let body: any = {};
  try { body = await request.json(); } catch { /* handled below */ }
  const action = body?.action;
  if (!['hide-post', 'hide-reply', 'dismiss-report'].includes(action)) {
    return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
  }
  try {
    await adminModerate(db as unknown as HelpRoomDb, {
      action, postId: body.postId, replyId: body.replyId, reportId: body.reportId,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    logApiError('[admin help-room]', err);
    return NextResponse.json({ error: 'Moderation failed. Please try again.' }, { status: 500 });
  }
}
