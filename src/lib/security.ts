import crypto from 'crypto';

/**
 * Shared security primitives (security hardening, 11 Dec 2026).
 *
 * Pure helpers, kept free of session/db imports so the authz matrix can
 * be unit tested directly. Route handlers wire these to the real
 * NextAuth session and Prisma client.
 */

/** Platform-level roles that may act across workspaces. */
export const PLATFORM_STAFF_ROLES = ['SUPER_ADMIN', 'OPERATOR'] as const;

export function isPlatformStaffRole(role: unknown): boolean {
  return role === 'SUPER_ADMIN' || role === 'OPERATOR';
}

/**
 * The organisation id lives on the SESSION ROOT (session.organizationId),
 * never on session.user — see src/types/next-auth.d.ts and the session
 * callback in src/lib/auth.ts. Several growth/services routes read
 * session.user.organizationId / session.user.role, which are always
 * undefined: every check failed closed (safe, but the features were
 * dead) and, worse, the pattern invited a future "fix" that trusts a
 * client-shaped object. Always resolve the caller through here, and
 * always take the platform role from the database, never the token.
 */
export function sessionOrganizationId(session: any): string | null {
  const orgId = session?.organizationId;
  return typeof orgId === 'string' && orgId.length > 0 ? orgId : null;
}

export function sessionUserId(session: any): string | null {
  const id = session?.user?.id;
  return typeof id === 'string' && id.length > 0 ? id : null;
}

/**
 * Validate a user-supplied redirect destination as a same-site path.
 * Rejects protocol-relative (//host), backslash tricks (/\host),
 * absolute URLs, control characters and over-long values. Returns the
 * fallback when the value is not a plain internal path.
 */
export function safeInternalPath(value: unknown, fallback = '/'): string {
  if (typeof value !== 'string') return fallback;
  if (value !== value.trim()) return fallback;
  const path = value;
  if (path.length === 0 || path.length > 300) return fallback;
  if (!path.startsWith('/')) return fallback;
  if (path.startsWith('//') || path.startsWith('/\\')) return fallback;
  // No backslashes, whitespace, control chars, or scheme-like colons in
  // the first segment; query strings are dropped by callers that append
  // their own parameters, so reject them here too.
  if (/[\\\s\x00-\x1f\x7f]/.test(path)) return fallback;
  if (path.includes('?') || path.includes('#')) return fallback;
  return path;
}

/** Constant-time string comparison (lengths must match first). */
export function timingSafeEqualString(a: unknown, b: unknown): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Signed, purpose-bound token for email-link actions that act on an
 * email address without a session (marketing preferences, opt-outs).
 * Fails closed when no secret is configured: generation returns ''
 * and verification always fails, rather than falling back to a
 * guessable constant.
 */
export function emailActionToken(purpose: string, email: string): string {
  const secret =
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    (process.env.NODE_ENV !== 'production' ? 'dev-only-email-action-secret' : '');
  if (!secret) return '';
  return crypto
    .createHmac('sha256', secret)
    .update(`${purpose}:${email.trim().toLowerCase()}`)
    .digest('hex')
    .slice(0, 48);
}

export function verifyEmailActionToken(purpose: string, email: string, token: unknown): boolean {
  const expected = emailActionToken(purpose, email);
  if (!expected) return false;
  return timingSafeEqualString(token, expected);
}

/** Escape a JSON string for safe embedding inside a <script> tag. */
export function jsonForScriptTag(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}
