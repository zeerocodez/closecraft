import crypto from 'crypto';
import { timingSafeEqualString } from './security';
import { normalizeTenantRole } from './tenancy/roles';

/**
 * Shared endpoint guard / validation / webhook module
 * (security review, 31 Dec 2026).
 *
 * One place for the checks every API route must make, so a new route
 * cannot silently skip them:
 *  - session caller extraction (organisation id lives on the session
 *    ROOT, never session.user — see src/lib/security.ts)
 *  - membership re-read from the database (a removed member's JWT
 *    keeps its organisation claim until expiry; the claim alone must
 *    never authorise a write)
 *  - bounded input validation (strings, enums, dates, money)
 *  - capped JSON body reads for public endpoints
 *  - webhook HMAC verification with replay tolerance and NO
 *    "secret sent as the signature" fallback
 *  - upload magic-byte sniffing (declared MIME types are client input)
 *  - cryptographically secure OTPs / temporary passwords
 *
 * Pure and dependency-injected on purpose: no Prisma, no NextAuth, no
 * next/server imports, so the authz matrix is unit-testable directly
 * and routes stay thin wrappers that map results to NextResponse.
 * Existing specialised guards (requireIntegrationManager,
 * requireDssAdmin, requireSuperAdmin, verifyCronAuth) remain the
 * authority for their domains; this module covers the generic
 * session+tenant routes that previously hand-rolled the checks.
 */

export interface SessionCaller {
  userId: string;
  organizationId: string;
}

/** Extract { userId, organizationId } from a NextAuth session, or null. */
export function sessionCaller(session: unknown): SessionCaller | null {
  const s = session as { user?: { id?: unknown }; organizationId?: unknown } | null;
  const userId = typeof s?.user?.id === 'string' && s.user.id ? s.user.id : null;
  const organizationId =
    typeof s?.organizationId === 'string' && s.organizationId ? s.organizationId : null;
  if (!userId || !organizationId) return null;
  return { userId, organizationId };
}

export interface MembershipDb {
  organizationMember: {
    findFirst: (args: {
      where: { userId: string; organizationId: string };
      select: { role: true };
    }) => Promise<{ role: string } | null>;
  };
}

export type GuardResult =
  | { ok: true; caller: SessionCaller; role: string }
  | { ok: false; status: 401 | 403; error: string };

/**
 * Authenticate + re-verify workspace membership (and optionally role)
 * against the database on every call. Fails closed: a database error
 * is a 403, never a pass.
 */
export async function requireWorkspaceMember(
  db: MembershipDb,
  session: unknown,
  allowedRoles?: readonly string[]
): Promise<GuardResult> {
  const caller = sessionCaller(session);
  if (!caller) return { ok: false, status: 401, error: 'Unauthorized' };
  let member: { role: string } | null = null;
  try {
    member = await db.organizationMember.findFirst({
      where: { userId: caller.userId, organizationId: caller.organizationId },
      select: { role: true },
    });
  } catch {
    return { ok: false, status: 403, error: 'Not a member of this workspace' };
  }
  if (!member) return { ok: false, status: 403, error: 'Not a member of this workspace' };
  // Canonicalise legacy role strings (SALES_MANAGER -> MANAGER,
  // INTERNAL_MEMBER -> MEMBER, READ_ONLY_REVIEWER -> VIEWER) so a
  // demotion to a read-only alias loses mutating access immediately.
  // Unknown roles fail closed when a role gate is present.
  const role = normalizeTenantRole(member.role);
  if (allowedRoles) {
    const allowed = allowedRoles.map((r) => normalizeTenantRole(r) ?? r);
    if (!role || !allowed.includes(role)) {
      return { ok: false, status: 403, error: 'Your workspace role cannot do this' };
    }
  }
  return { ok: true, caller, role: role ?? member.role };
}

/** Roles that may mutate workspace data (viewers are read-only). */
export const MUTATING_MEMBER_ROLES = [
  'OWNER', 'ADMIN', 'MANAGER', 'CLOSER', 'SETTER', 'MEMBER', 'EXTERNAL_PROFESSIONAL',
] as const;

/** Roles that may run workspace-wide operations (campaigns, imports). */
export const MANAGER_MEMBER_ROLES = ['OWNER', 'ADMIN', 'MANAGER'] as const;

/* ------------------------------------------------------------------ */
/* Input validation                                                    */
/* ------------------------------------------------------------------ */

export type Valid<T> = { ok: true; value: T } | { ok: false; error: string };

export function boundedString(
  value: unknown,
  field: string,
  maxLength: number,
  minLength = 0
): Valid<string> {
  if (typeof value !== 'string') return { ok: false, error: `${field} must be text` };
  const trimmed = value.trim();
  if (trimmed.length < minLength) return { ok: false, error: `${field} is required` };
  if (trimmed.length > maxLength) {
    return { ok: false, error: `${field} must be ${maxLength} characters or fewer` };
  }
  return { ok: true, value: trimmed };
}

export function enumValue<T extends string>(
  value: unknown,
  field: string,
  allowed: readonly T[]
): Valid<T> {
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    return { ok: false, error: `${field} must be one of: ${allowed.join(', ')}` };
  }
  return { ok: true, value: value as T };
}

export function validDate(value: unknown, field: string): Valid<Date> {
  if (typeof value !== 'string' && typeof value !== 'number') {
    return { ok: false, error: `${field} must be a valid date` };
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { ok: false, error: `${field} must be a valid date` };
  return { ok: true, value: date };
}

/** Money amounts: finite, in range, never NaN/Infinity/negative tricks. */
export function moneyAmount(
  value: unknown,
  field: string,
  opts: { min?: number; max?: number } = {}
): Valid<number> {
  const amount = typeof value === 'number' ? value : Number(value);
  const min = opts.min ?? 0;
  const max = opts.max ?? 1_000_000_000;
  if (!Number.isFinite(amount) || amount < min || amount > max) {
    return { ok: false, error: `${field} must be a number between ${min} and ${max}` };
  }
  return { ok: true, value: amount };
}

export const SUPPORTED_CURRENCIES = [
  'NGN', 'USD', 'GBP', 'CAD', 'EUR', 'GHS', 'KES', 'ZAR',
] as const;

export function currencyCode(value: unknown): Valid<string> {
  const code = typeof value === 'string' ? value.trim().toUpperCase() : '';
  if (!SUPPORTED_CURRENCIES.includes(code as (typeof SUPPORTED_CURRENCIES)[number])) {
    return { ok: false, error: `currency must be one of: ${SUPPORTED_CURRENCIES.join(', ')}` };
  }
  return { ok: true, value: code };
}

export const COMMITMENT_STATUSES = [
  'PENDING', 'IN_PROGRESS', 'AWAITING_CUSTOMER', 'COMPLETED', 'OVERDUE', 'CANCELLED',
] as const;
export const COMMITMENT_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;

export interface CommitmentUpdate {
  title?: string;
  description?: string;
  status?: string;
  priority?: string;
  dueDate?: Date;
  assignedUserId?: string | null;
}

/**
 * Validate a PATCH /api/commitments/[id] body. Unknown fields are
 * dropped, never passed through to Prisma (mass-assignment guard:
 * organizationId / leadId / orderId in the body must do nothing).
 */
export function validateCommitmentUpdate(body: unknown): Valid<CommitmentUpdate> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Invalid request body' };
  }
  const b = body as Record<string, unknown>;
  const data: CommitmentUpdate = {};
  if (b.title !== undefined) {
    const v = boundedString(b.title, 'title', 200, 1);
    if (!v.ok) return v;
    data.title = v.value;
  }
  if (b.description !== undefined) {
    const v = boundedString(b.description, 'description', 2000);
    if (!v.ok) return v;
    data.description = v.value;
  }
  if (b.status !== undefined) {
    const v = enumValue(b.status, 'status', COMMITMENT_STATUSES);
    if (!v.ok) return v;
    data.status = v.value;
  }
  if (b.priority !== undefined) {
    const v = enumValue(b.priority, 'priority', COMMITMENT_PRIORITIES);
    if (!v.ok) return v;
    data.priority = v.value;
  }
  if (b.dueDate !== undefined) {
    const v = validDate(b.dueDate, 'dueDate');
    if (!v.ok) return v;
    data.dueDate = v.value;
  }
  if (b.assignedUserId !== undefined) {
    if (b.assignedUserId === null || b.assignedUserId === '') {
      data.assignedUserId = null;
    } else {
      const v = boundedString(b.assignedUserId, 'assignedUserId', 64, 1);
      if (!v.ok) return v;
      data.assignedUserId = v.value;
    }
  }
  if (Object.keys(data).length === 0) {
    return { ok: false, error: 'Nothing to update' };
  }
  return { ok: true, value: data };
}

/* ------------------------------------------------------------------ */
/* Capped JSON body                                                    */
/* ------------------------------------------------------------------ */

/**
 * Read a JSON body with a hard size cap. Route handlers otherwise
 * buffer unbounded payloads from unauthenticated callers.
 */
export async function readJsonBody(
  req: Request,
  maxBytes = 64 * 1024
): Promise<Valid<Record<string, unknown>>> {
  const declared = Number(req.headers.get('content-length') || 0);
  if (Number.isFinite(declared) && declared > maxBytes) {
    return { ok: false, error: 'Request body too large' };
  }
  const text = await req.text().catch(() => '');
  if (text.length > maxBytes) return { ok: false, error: 'Request body too large' };
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Invalid JSON request payload' };
    }
    return { ok: true, value: parsed as Record<string, unknown> };
  } catch {
    return { ok: false, error: 'Invalid JSON request payload' };
  }
}

/* ------------------------------------------------------------------ */
/* Webhook verification                                                */
/* ------------------------------------------------------------------ */

/** HMAC hex signature check (Meta `sha256=<hex>`, Paystack raw hex…). */
export function verifyHmacHex(opts: {
  rawBody: string;
  signature: string | null | undefined;
  secret: string | null | undefined;
  algorithm?: 'sha256' | 'sha512';
  prefix?: string;
}): boolean {
  const { rawBody, signature, secret } = opts;
  if (!signature || !secret) return false;
  const expected =
    (opts.prefix || '') +
    crypto.createHmac(opts.algorithm || 'sha256', secret).update(rawBody).digest('hex');
  return timingSafeEqualString(signature, expected);
}

/**
 * Stripe-style `t=<ts>,v1=<hex>` signature with replay tolerance,
 * plus plain HMAC-SHA256 (`sha256=<hex>` or raw hex). Deliberately
 * NO fallback that accepts the secret itself as the signature: a
 * leaked log line or header dump must not become a signing oracle.
 */
export function verifyTimestampedHmac(opts: {
  rawBody: string;
  signatureHeader: string | null | undefined;
  secret: string | null | undefined;
  toleranceSeconds?: number;
  nowSeconds?: number;
}): boolean {
  const { rawBody, signatureHeader, secret } = opts;
  if (!signatureHeader || !secret) return false;
  if (signatureHeader.includes('t=') && signatureHeader.includes('v1=')) {
    let timestamp = '';
    const signatures: string[] = [];
    for (const part of signatureHeader.split(',')) {
      const [k, v] = part.trim().split('=');
      if (k === 't') timestamp = v;
      if (k === 'v1' && v) signatures.push(v);
    }
    const ts = parseInt(timestamp, 10);
    const now = opts.nowSeconds ?? Date.now() / 1000;
    if (!Number.isFinite(ts) || Math.abs(now - ts) > (opts.toleranceSeconds ?? 300)) {
      return false;
    }
    const expected = crypto
      .createHmac('sha256', secret)
      .update(`${timestamp}.${rawBody}`)
      .digest('hex');
    return signatures.some((sig) => timingSafeEqualString(sig, expected));
  }
  const clean = signatureHeader.startsWith('sha256=')
    ? signatureHeader.slice(7)
    : signatureHeader;
  return verifyHmacHex({ rawBody, signature: clean, secret });
}

/* ------------------------------------------------------------------ */
/* Upload sniffing + secure randomness                                 */
/* ------------------------------------------------------------------ */

export type SniffedMedia = 'jpeg' | 'png' | 'webp' | 'gif' | 'mp4' | 'pdf' | 'zip' | 'ole' | 'text' | 'unknown';

/** Identify a file from its leading bytes, not its declared MIME type. */
export function sniffMediaKind(bytes: Uint8Array): SniffedMedia {
  const b = bytes;
  const starts = (...sig: number[]) => sig.every((v, i) => b[i] === v);
  const ascii = (from: number, text: string) =>
    text.split('').every((ch, i) => b[from + i] === ch.charCodeAt(0));
  if (starts(0xff, 0xd8, 0xff)) return 'jpeg';
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'png';
  if (ascii(0, 'RIFF') && ascii(8, 'WEBP')) return 'webp';
  if (ascii(0, 'GIF8')) return 'gif';
  if (ascii(4, 'ftyp')) return 'mp4';
  if (ascii(0, '%PDF-')) return 'pdf';
  if (starts(0x50, 0x4b, 0x03, 0x04)) return 'zip'; // docx/xlsx/pptx
  if (starts(0xd0, 0xcf, 0x11, 0xe0)) return 'ole'; // legacy Office
  if (b.length > 0 && b.slice(0, 512).every((v) => v === 9 || v === 10 || v === 13 || (v >= 32 && v < 127))) {
    return 'text';
  }
  return 'unknown';
}

const MIME_TO_SNIFF: Record<string, SniffedMedia[]> = {
  'image/jpeg': ['jpeg'],
  'image/png': ['png'],
  'image/webp': ['webp'],
  'video/mp4': ['mp4'],
  'video/3gpp': ['mp4'],
  'application/pdf': ['pdf'],
  'text/plain': ['text'],
  'application/msword': ['ole'],
  'application/vnd.ms-excel': ['ole'],
  'application/vnd.ms-powerpoint': ['ole'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['zip'],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['zip'],
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['zip'],
};

/** True when the file bytes plausibly match the declared MIME type. */
export function mediaBytesMatchMime(bytes: Uint8Array, mimeType: string): boolean {
  const allowed = MIME_TO_SNIFF[String(mimeType || '').toLowerCase().split(';')[0].trim()];
  if (!allowed) return false;
  return allowed.includes(sniffMediaKind(bytes));
}

/** 6-digit email verification code from a CSPRNG (never Math.random). */
export function secureOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

/** Unguessable temporary password for admin-created accounts. */
export function secureTempPassword(): string {
  return crypto.randomBytes(32).toString('base64url');
}

/* ------------------------------------------------------------------ */
/* Generic public errors + redacted server logging                     */
/* (security phase 2, 31 Dec 2026)                                     */
/*                                                                     */
/* Raw err.message returns leak Prisma/provider detail (schema,        */
/* infra, sometimes PII) to whoever triggered the error. Rule:         */
/*  - 5xx responses are ALWAYS the caller's generic fallback, except   */
/*    a narrow allowlist of operator guidance a human must act on      */
/*    (approval / opt-out / membership / access-denied).               */
/*  - 4xx responses may carry the deliberate business message, but     */
/*    only after deny-pattern + PII + length screening.                */
/*  - Server logs keep the detail, redacted: no emails, phone          */
/*    numbers, tokens, passwords or long digit runs.                   */
/* ------------------------------------------------------------------ */

const ERROR_DENY_PATTERNS: RegExp[] = [
  /prisma/i,
  /\b(sql|database|postgres|mysql|sqlite|mongodb)\b/i,
  /\b(econnrefused|econnreset|etimedout|enotfound|fetch failed|network)\b/i,
  /unique constraint|foreign key|relation .* does not exist|column .* does not exist/i,
  /\b(token|secret|password|api[_-]?key|authorization|bearer)\b/i,
  /https?:\/\//i,
  /`[^`]+`/, // Prisma invocation quoting / identifiers
  /\bat\s+[\w$.]+\s+\(/, // stack-frame fragments
  /\binternal server error\b/i,
];

const ERROR_ALLOW_5XX =
  /approval|opted out|not a member|access denied|workspace role cannot|not found/i;

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE_RE = /\+?\d[\d\s()-]{8,}\d/g;
const LONG_DIGITS_RE = /\b\d{9,}\b/g;
const SECRET_VALUE_RE =
  /\b(sk|pk|rk|whsec|ghp|gho|xox[baprs])[-_][A-Za-z0-9_-]{8,}\b|\b[A-Za-z0-9_-]{40,}\b/g;

/** Redact PII / secret-shaped values from a string headed for logs. */
export function redactForLog(value: unknown): string {
  const text = value instanceof Error ? `${value.name}: ${value.message}` : String(value ?? '');
  return text
    .replace(EMAIL_RE, '[email]')
    .replace(SECRET_VALUE_RE, '[redacted]')
    .replace(PHONE_RE, '[phone]')
    .replace(LONG_DIGITS_RE, '[number]')
    .slice(0, 500);
}

/** Log an error server-side with detail, minus PII/secrets. */
export function logApiError(scope: string, err: unknown): void {
  console.error(`${scope} ${redactForLog(err)}`);
}

function rawErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message || '';
  if (err && typeof err === 'object' && 'message' in err) {
    const m = (err as { message?: unknown }).message;
    return typeof m === 'string' ? m : '';
  }
  return '';
}

/**
 * The only error text a route may return for a caught error.
 * `status` is the HTTP status being returned; 5xx is generic.
 */
export function safePublicError(err: unknown, fallback: string, status = 500): string {
  const message = rawErrorMessage(err).trim();
  if (!message) return fallback;
  if (status >= 500 && !ERROR_ALLOW_5XX.test(message)) return fallback;
  if (message.length > 240 || /[\r\n]/.test(message)) return fallback;
  if (ERROR_DENY_PATTERNS.some((re) => re.test(message))) return fallback;
  // Never echo PII back, even inside an otherwise-safe message.
  if (/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(message) || /\b\d{9,}\b/.test(message)) {
    return fallback;
  }
  return message;
}

/* ------------------------------------------------------------------ */
/* OTP hash-at-rest                                                    */
/*                                                                     */
/* emailVerificationCode is a plain String column, so the hash fits    */
/* the existing schema — no migration. Stored form:                    */
/* `sha256:<hex>` of a domain-separated, email-bound digest, so a      */
/* database read does not hand out live codes and a code issued to     */
/* one address cannot verify another. Legacy plaintext rows (issued    */
/* before this change, max 24h old) still verify once, then clear.     */
/* ------------------------------------------------------------------ */

export function hashOtp(code: string, email: string): string {
  const digest = crypto
    .createHash('sha256')
    .update(`closecraft-email-otp:${email.trim().toLowerCase()}:${code.trim()}`)
    .digest('hex');
  return `sha256:${digest}`;
}

export function verifyOtp(stored: string | null | undefined, code: string, email: string): boolean {
  if (!stored || !code) return false;
  if (stored.startsWith('sha256:')) {
    return timingSafeEqualString(stored, hashOtp(code, email));
  }
  // Legacy plaintext issued before hash-at-rest; expires within 24h.
  return timingSafeEqualString(stored, code.trim());
}
