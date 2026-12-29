/**
 * Audit-log writer for sensitive guardrail actions (Slice C,
 * 29 Dec 2026): integration connect/disconnect/toggle/import,
 * AI-settings and kill-switch changes.
 *
 * Failure-isolated by design, matching the ads manager's pattern:
 * the sensitive action itself has already succeeded or failed on its
 * own merits, so an audit-write failure must not turn a completed
 * disconnect into a reported failure (the client would retry against
 * already-wiped credentials). The failure is logged loudly and the
 * boolean is returned so callers can surface `auditLogged: false`
 * instead of silently claiming a trail that does not exist.
 */
import { db } from '@/lib/db';

export interface SensitiveAuditInput {
  organizationId: string;
  actorId?: string | null;
  actorType?: 'USER' | 'AI' | 'SYSTEM' | 'INTEGRATION';
  action: string;
  resourceType: string;
  resourceId: string;
  reason?: string;
  oldState?: unknown;
  newState?: unknown;
  metadata?: Record<string, unknown>;
  leadId?: string | null;
}

export async function writeSensitiveAuditLog(input: SensitiveAuditInput): Promise<boolean> {
  try {
    await db.auditLog.create({
      data: {
        organizationId: input.organizationId,
        actorId: input.actorId ?? null,
        actorType: input.actorType ?? 'USER',
        action: input.action,
        resourceType: input.resourceType,
        resourceId: input.resourceId,
        reason: input.reason ?? null,
        oldState: input.oldState === undefined ? null : JSON.stringify(input.oldState),
        newState: input.newState === undefined ? null : JSON.stringify(input.newState),
        metadata: input.metadata === undefined ? null : JSON.stringify(input.metadata),
        leadId: input.leadId ?? null,
      },
    });
    return true;
  } catch (err) {
    console.error(`[Guardrails Audit] Failed to write ${input.action} for org ${input.organizationId}:`, err);
    return false;
  }
}
