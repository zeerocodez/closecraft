/**
 * The Revenue Engine's AI-qualification gate (AI-3b).
 *
 * Before the engine spends an AI call on a new lead, two things must
 * allow it: the workspace's own `qualification` toggle, and the plan's
 * AI_QUALIFICATIONS entitlement. This gate + the Revenue Engine are
 * the only qualification path (the dead adapter was removed
 * 30 Dec 2026 so it cannot invite a second, divergent one).
 *
 * This gate NEVER throws. A "no" is not an error — the caller falls
 * back to the extractor's deterministic analysis, so lead ingestion
 * (webhooks included) can never be broken by a toggle, a limit, or a
 * lapsed trial. The reason is returned so the caller can log/audit
 * the skip truthfully.
 */
import { parseAiSettings } from './settings';

export type QualificationGateResult =
  | { run: true }
  | { run: false; reason: string };

export async function shouldRunAiQualification(
  organizationId: string,
  rawAiSettings?: unknown
): Promise<QualificationGateResult> {
  const settings = parseAiSettings(rawAiSettings);
  if (settings.automationPaused) {
    return {
      run: false,
      reason: 'Automation is paused for this workspace (kill switch on); deterministic analysis used instead.',
    };
  }
  if (!settings.qualification) {
    return { run: false, reason: 'AI qualification is turned off for this workspace (Settings → AI).' };
  }

  try {
    const { assertEntitlementLimit } = await import('@/lib/billing/entitlements');
    await assertEntitlementLimit(organizationId, 'AI_QUALIFICATIONS');
    return { run: true };
  } catch (err) {
    return {
      run: false,
      reason: err instanceof Error ? err.message : 'AI qualification entitlement check failed.',
    };
  }
}
