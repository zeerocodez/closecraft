import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';

/**
 * Retired 11 Dec 2026 (buyer-engine upgrade). This legacy endpoint
 * accepted client-supplied conversation history — including system
 * messages — and persisted nothing. The real practice engine is the
 * server-authoritative session flow in practice-actions.ts. Kept as
 * an authenticated 410 so stale clients fail plainly, not silently.
 */
export async function POST() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Please sign in to continue.' }, { status: 401 });
  }
  return NextResponse.json(
    { error: 'This practice route has been retired. Please open your practice studio to continue.' },
    { status: 410 }
  );
}
