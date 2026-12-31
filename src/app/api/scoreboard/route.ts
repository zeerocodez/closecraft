import { NextResponse } from 'next/server';
import { requireWorkspaceMember } from '@/lib/apiGuard';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { getScoreboard, type CaptureDb } from '@/lib/capture/service';

/**
 * Scoreboard API (Slice A): CPL → conversation → qualified → booked →
 * showed → closed for the session workspace. Organization always comes
 * from the session, never from the request.
 */
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const organizationId = (session as any).organizationId;
  if (!organizationId) {
    return NextResponse.json({ error: 'Missing organization context' }, { status: 400 });
  }
  // Membership re-read (security phase 2): the JWT organisation claim
  // alone must not authorise access — a removed/demoted member loses
  // access immediately, not at token expiry.
  const guard = await requireWorkspaceMember(db, session);
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });

  const daysParam = Number(new URL(req.url).searchParams.get('days'));
  const rangeDays = [7, 30, 90].includes(daysParam) ? daysParam : 30;

  const result = await getScoreboard(db as unknown as CaptureDb, organizationId, rangeDays);
  return NextResponse.json(result);
}
