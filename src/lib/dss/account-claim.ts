/**
 * Self-serve checkout account claim (DSS productization, 11 Dec 2026).
 *
 * A buyer who pays before registering gets an account created for the
 * paying email (no usable password), enrolment activated immediately,
 * and a one-time claim link by email: set your password → start
 * Lesson 1. Only the SHA-256 hash of the token is stored; the plain
 * token travels once, in the email link, and expires in 7 days.
 * Consuming the token sets the password and marks the email verified
 * (clicking the link proves inbox ownership). No password ever
 * travels by email.
 */
import crypto from 'crypto';

export const CLAIM_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function hashClaimToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function createClaimToken(
  db: any,
  userId: string,
  now: Date = new Date(),
): Promise<string | null> {
  if (!db?.dssClaimToken?.create) return null;
  const token = crypto.randomBytes(32).toString('base64url');
  try {
    await db.dssClaimToken.create({
      data: {
        userId,
        tokenHash: hashClaimToken(token),
        purpose: 'CHECKOUT_CLAIM',
        expiresAt: new Date(now.getTime() + CLAIM_TOKEN_TTL_MS),
      },
    });
    return token;
  } catch {
    // Table not migrated yet — enrolment still stands; admissions can
    // re-issue. Never block a paid enrolment on the claim token.
    return null;
  }
}

export type ClaimCheck =
  | { ok: true; tokenId: string; userId: string }
  | { ok: false; reason: 'NOT_FOUND' | 'EXPIRED' | 'USED' };

export async function checkClaimToken(
  db: any,
  token: string,
  now: Date = new Date(),
): Promise<ClaimCheck> {
  if (!token || !db?.dssClaimToken?.findUnique) return { ok: false, reason: 'NOT_FOUND' };
  const row = await db.dssClaimToken.findUnique({
    where: { tokenHash: hashClaimToken(token) },
  });
  if (!row) return { ok: false, reason: 'NOT_FOUND' };
  if (row.usedAt) return { ok: false, reason: 'USED' };
  if (new Date(row.expiresAt).getTime() < now.getTime()) return { ok: false, reason: 'EXPIRED' };
  return { ok: true, tokenId: row.id, userId: row.userId };
}

/** Consume a claim token: set password hash + verify email, once. */
export async function consumeClaimToken(
  db: any,
  input: { token: string; passwordHash: string; now?: Date },
): Promise<{ ok: true; userId: string; email: string } | { ok: false; reason: string }> {
  const now = input.now || new Date();
  const check = await checkClaimToken(db, input.token, now);
  if (!check.ok) return { ok: false, reason: check.reason };
  const user = await db.user.findUnique({ where: { id: check.userId } });
  if (!user) return { ok: false, reason: 'NOT_FOUND' };
  await db.user.update({
    where: { id: user.id },
    data: { passwordHash: input.passwordHash, emailVerified: user.emailVerified || now },
  });
  await db.dssClaimToken.update({
    where: { id: check.tokenId },
    data: { usedAt: now },
  });
  return { ok: true, userId: user.id, email: user.email };
}

/** Unsubscribe token for non-transactional nudges (HMAC of email). */
export function emailOptOutToken(email: string): string {
  // Fail closed in production: never fall back to a guessable
  // constant secret there. Dev/test get an explicit dev-only value
  // (same pattern as the auth secret in src/lib/auth.ts).
  const secret =
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    (process.env.NODE_ENV !== 'production' ? 'dev-only-optout-secret' : '');
  if (!secret) return '';
  return crypto.createHmac('sha256', secret).update(email.trim().toLowerCase()).digest('hex').slice(0, 32);
}

export function verifyEmailOptOutToken(email: string, token: string): boolean {
  const expected = emailOptOutToken(email);
  if (!expected || !token || token.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected));
}

export async function isEmailOptedOut(db: any, email: string): Promise<boolean> {
  if (!db?.dssEmailOptOut?.findUnique) return false;
  try {
    const row = await db.dssEmailOptOut.findUnique({
      where: { email: email.trim().toLowerCase() },
    });
    return !!row;
  } catch {
    return false;
  }
}
