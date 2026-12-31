import crypto from 'crypto';
import { timingSafeEqualString } from './security';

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
  if (allowedRoles && !allowedRoles.includes(member.role)) {
    return { ok: false, status: 403, error: 'Your workspace role cannot do this' };
  }
  return { ok: true, caller, role: member.role };
}

/** Roles that may mutate workspace data (viewers are read-only). */
export const MUTATING_MEMBER_ROLES = [
  'OWNER', 'ADMIN', 'MANAGER', 'SALES_MANAGER', 'CLOSER', 'SETTER', 'MEMBER',
] as const;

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
