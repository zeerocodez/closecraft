import { NextRequest } from "next/server";
import { db } from "./db";

interface RateLimitRecord {
  count: number;
  resetAt: number;
}

const memoryStore = new Map<string, RateLimitRecord>();

// Clean up expired keys periodically
const CLEANUP_INTERVAL = 60 * 1000;
let lastCleanup = Date.now();

function purgeExpiredMemory() {
  const now = Date.now();
  if (now - lastCleanup < CLEANUP_INTERVAL) return;
  lastCleanup = now;
  for (const [key, record] of memoryStore.entries()) {
    if (record.resetAt <= now) {
      memoryStore.delete(key);
    }
  }
}

export function clientIp(req: Request | NextRequest): string {
  const headers = req.headers;
  // Prefer headers the platform itself sets (Vercel overwrites
  // x-forwarded-for and sets x-real-ip / x-vercel-forwarded-for to the
  // same value). Reading a client-supplied first XFF entry would let an
  // attacker rotate rate-limit buckets at will behind any appending
  // proxy, so XFF is only a fallback and only its platform-written
  // value is trusted on Vercel.
  const realIp = headers.get("x-real-ip") || headers.get("x-vercel-forwarded-for");
  if (realIp) return realIp.trim().split(",")[0].trim();
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const ip = forwarded.split(",")[0]?.trim();
    if (ip) return ip;
  }
  return "127.0.0.1";
}

export async function rateLimit(
  key: string,
  limit: number = 20,
  windowMs: number = 60 * 1000
): Promise<{ allowed: boolean; remaining: number; reset: number }> {
  const now = Date.now();
  const resetDate = new Date(now + windowMs);

  // 1. Attempt database-backed rate limiting for cross-instance consistency
  try {
    if (db && db.rateLimit) {
      const record = await db.rateLimit.findUnique({
        where: { key },
      });

      if (!record || record.resetAt.getTime() <= now) {
        await db.rateLimit.upsert({
          where: { key },
          create: {
            key,
            count: 1,
            resetAt: resetDate,
          },
          update: {
            count: 1,
            resetAt: resetDate,
          },
        });

        return {
          allowed: true,
          remaining: limit - 1,
          reset: resetDate.getTime(),
        };
      }

      if (record.count >= limit) {
        return {
          allowed: false,
          remaining: 0,
          reset: record.resetAt.getTime(),
        };
      }

      const updated = await db.rateLimit.update({
        where: { key },
        data: {
          count: { increment: 1 },
        },
      });

      return {
        allowed: true,
        remaining: Math.max(0, limit - updated.count),
        reset: updated.resetAt.getTime(),
      };
    }
  } catch {
    // If DB is unreachable or during test mocks, gracefully fallback to memoryStore
  }

  // 2. Resilient in-memory fallback
  purgeExpiredMemory();
  const memRecord = memoryStore.get(key);

  if (!memRecord || memRecord.resetAt <= now) {
    memoryStore.set(key, { count: 1, resetAt: now + windowMs });
    return {
      allowed: true,
      remaining: limit - 1,
      reset: now + windowMs,
    };
  }

  if (memRecord.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      reset: memRecord.resetAt,
    };
  }

  memRecord.count += 1;
  return {
    allowed: true,
    remaining: limit - memRecord.count,
    reset: memRecord.resetAt,
  };
}

/**
 * Rate limit a public server action by client IP (apply / clinic
 * forms have no session and no Request object). Returns true when
 * the caller may proceed. Fails open only if headers are unavailable
 * outside a request context (tests), never on limiter errors.
 */
export async function serverActionRateLimit(
  keyPrefix: string,
  limit: number,
  windowMs: number
): Promise<boolean> {
  try {
    const { headers } = await import("next/headers");
    const headerStore = await headers();
    const ip = (
      headerStore.get("x-real-ip") ||
      headerStore.get("x-forwarded-for")?.split(",")[0] ||
      "unknown"
    ).trim();
    const result = await rateLimit(`${keyPrefix}:${ip}`, limit, windowMs);
    return result.allowed;
  } catch {
    return true;
  }
}

/**
 * Read-only limit check (security review, 31 Dec 2026): is this key
 * already at/over its limit, WITHOUT counting the current attempt.
 * Login uses peek + record-on-failure so successful sign-ins never
 * consume the brute-force budget and an attacker cannot lock a
 * victim out of their own account by spamming attempts — only
 * failures count, and the legitimate owner's success is never
 * blocked by their own earlier successes.
 */
export async function rateLimitPeek(
  key: string,
  limit: number
): Promise<{ allowed: boolean; count: number }> {
  const now = Date.now();
  try {
    if (db && db.rateLimit) {
      const record = await db.rateLimit.findUnique({ where: { key } });
      if (!record || record.resetAt.getTime() <= now) return { allowed: true, count: 0 };
      return { allowed: record.count < limit, count: record.count };
    }
  } catch {
    // fall through to memory
  }
  const memRecord = memoryStore.get(key);
  if (!memRecord || memRecord.resetAt <= now) return { allowed: true, count: 0 };
  return { allowed: memRecord.count < limit, count: memRecord.count };
}

/** Record one hit against a key (pair with rateLimitPeek). */
export async function recordRateLimitHit(
  key: string,
  limit: number,
  windowMs: number
): Promise<void> {
  await rateLimit(key, limit, windowMs).catch(() => null);
}
