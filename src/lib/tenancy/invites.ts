/**
 * Workspace invite policy — pure helpers (no database access).
 *
 * Token storage: only the SHA-256 hash of an invite token is persisted in
 * WorkspaceInvite.token. The raw token is returned to the inviter exactly
 * once (for the invite link) and never stored, so a database leak does not
 * hand out live invite links. Lookups hash the presented token first and
 * fall back to the raw value so invites issued before this change (stored
 * in plaintext, short-lived) keep working until they expire.
 *
 * Revocation without a schema change: a pending invite is revoked by
 * expiring it immediately (expiresAt = now) and writing a
 * WORKSPACE_INVITE_REVOKED audit row. A dedicated revokedAt/revokedByUserId
 * column pair is the proper long-term shape — see the Slice G report.
 */
import { createHash, randomBytes } from 'node:crypto';
import { canAssignRole, normalizeTenantRole, TenantRole } from './roles';

export const INVITE_DEFAULT_EXPIRY_DAYS = 7;
export const INVITE_MAX_EXPIRY_DAYS = 14;
export const INVITE_MIN_EXPIRY_DAYS = 1;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeInviteEmail(email: string | null | undefined): string | null {
  if (!email) return null;
  const clean = email.trim().toLowerCase();
  if (clean.length > 254 || !EMAIL_RE.test(clean)) return null;
  return clean;
}

export function clampInviteExpiryDays(days: number | undefined | null): number {
  if (!days || !Number.isFinite(days)) return INVITE_DEFAULT_EXPIRY_DAYS;
  return Math.min(
    INVITE_MAX_EXPIRY_DAYS,
    Math.max(INVITE_MIN_EXPIRY_DAYS, Math.floor(days))
  );
}

export interface ValidatedInviteInput {
  email: string;
  role: TenantRole;
  expiresInDays: number;
  expiresAt: Date;
}

/**
 * Validates an invite request against the actor's privilege ceiling.
 * Throws with a caller-safe message on any violation.
 */
export function validateInviteInput(params: {
  actorRole: string | null | undefined;
  email: string;
  role: string;
  expiresInDays?: number;
  now?: Date;
}): ValidatedInviteInput {
  const email = normalizeInviteEmail(params.email);
  if (!email) throw new Error('A valid email address is required for the invite.');

  const role = normalizeTenantRole(params.role);
  if (!role) throw new Error('Unknown workspace role for invite.');

  if (!canAssignRole(params.actorRole, role)) {
    throw new Error(
      `Your role cannot invite a ${role}. Only the workspace owner can grant OWNER or ADMIN.`
    );
  }

  const expiresInDays = clampInviteExpiryDays(params.expiresInDays);
  const now = params.now ?? new Date();
  return {
    email,
    role,
    expiresInDays,
    expiresAt: new Date(now.getTime() + expiresInDays * 86_400_000),
  };
}

export function generateInviteToken(): string {
  return randomBytes(32).toString('hex');
}

export function hashInviteToken(rawToken: string): string {
  return createHash('sha256').update(rawToken.trim()).digest('hex');
}

/**
 * Candidate stored values for a presented token, most-secure first:
 * the hash (current invites), then the raw token (legacy plaintext invites).
 */
export function inviteTokenLookupCandidates(presentedToken: string): string[] {
  const raw = presentedToken.trim();
  if (!raw) return [];
  const hashed = hashInviteToken(raw);
  return hashed === raw ? [raw] : [hashed, raw];
}

export type InviteState = 'PENDING' | 'ACCEPTED' | 'EXPIRED';

export function inviteState(
  invite: { acceptedAt: Date | string | null; expiresAt: Date | string },
  now: Date = new Date()
): InviteState {
  if (invite.acceptedAt) return 'ACCEPTED';
  if (new Date(invite.expiresAt).getTime() <= now.getTime()) return 'EXPIRED';
  return 'PENDING';
}

/** True when the accepting account is the account the invite was issued to. */
export function inviteEmailMatches(
  inviteEmail: string,
  accountEmail: string | null | undefined
): boolean {
  const account = normalizeInviteEmail(accountEmail ?? '');
  const invited = normalizeInviteEmail(inviteEmail);
  return Boolean(account && invited && account === invited);
}
