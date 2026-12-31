import { NextResponse } from 'next/server';
import { logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';

/**
 * Production Health Check API
 * Verifies database liveness, outbox queue metrics, and system memory.
 */
export async function GET() {
  const startTime = Date.now();
  let dbStatus = 'HEALTHY';
  let dbLatencyMs = 0;

  try {
    const queryStart = Date.now();
    await db.$queryRaw`SELECT 1`;
    dbLatencyMs = Date.now() - queryStart;
  } catch (err: any) {
    dbStatus = 'UNHEALTHY';
    logApiError('[Health Check DB Error]', err);
  }

  // Check outbox backlog
  let pendingOutbox = 0;
  let deadLetterOutbox = 0;
  try {
    [pendingOutbox, deadLetterOutbox] = await Promise.all([
      db.outboxMessage.count({ where: { status: 'PENDING' } }),
      db.outboxMessage.count({ where: { status: 'DEAD_LETTER' } }),
    ]);
  } catch {
    // Non-fatal if outbox query fails
  }

  const isHealthy = dbStatus === 'HEALTHY' && deadLetterOutbox < 50;

  // Public endpoint: report liveness only. Memory, uptime and queue
  // depths are operational internals an unauthenticated caller has no
  // need for (security hardening, 11 Dec 2026).
  void pendingOutbox;
  void dbLatencyMs;
  void startTime;
  return NextResponse.json({
    status: isHealthy ? 'UP' : 'DEGRADED',
    timestamp: new Date().toISOString(),
  }, {
    status: isHealthy ? 200 : 503,
    headers: { 'Cache-Control': 'no-store' },
  });
}
