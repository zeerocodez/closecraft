import { NextResponse } from 'next/server';
import { requireIntegrationManager } from '@/lib/integrations/whatsapp/config';
import { getAiSettings, updateAiSettings, type AiSettings } from '@/lib/ai/settings';

/**
 * Per-workspace AI feature toggles (AI-3b).
 *
 * GET   -> { settings } for the caller's workspace.
 * PATCH -> accepts any subset of { qualification, draftReplies,
 *          leadBriefs, leadRecoveryAgent } as booleans and returns
 *          the merged settings. Setting leadRecoveryAgent to false is
 *          the Lead Recovery Agent's kill switch: every pending agent
 *          action for the workspace is cancelled, with the reason
 *          recorded (Agentic Platform Plan §5.4).
 *
 * The organisation comes from the session via the shared
 * integration-manager guard (Owner / Admin / Manager / SUPER_ADMIN) —
 * the same guard that protects the WhatsApp connection settings.
 * Tenant isolation: the guard resolves the org from the session,
 * never from the request.
 */
export async function GET() {
  const guard = await requireIntegrationManager();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }
  const settings = await getAiSettings(guard.organizationId);
  return NextResponse.json({ settings });
}

export async function PATCH(request: Request) {
  const guard = await requireIntegrationManager();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  const patch: Partial<AiSettings> = {};
  for (const key of ['qualification', 'draftReplies', 'leadBriefs', 'leadRecoveryAgent'] as const) {
    if (key in body) {
      if (typeof body[key] !== 'boolean') {
        return NextResponse.json({ error: `${key} must be true or false` }, { status: 400 });
      }
      patch[key] = body[key];
    }
  }
  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: 'No AI settings supplied' }, { status: 400 });
  }

  try {
    const settings = await updateAiSettings(guard.organizationId, patch);
    if (patch.leadRecoveryAgent === false) {
      // Kill switch: cancel all pending Lead Recovery Agent actions
      // for this workspace (failure-isolated; the setting itself has
      // already been saved and stays authoritative).
      const { cancelLeadRecoveryForOrg } = await import('@/lib/agents/lead-recovery/runtime');
      await cancelLeadRecoveryForOrg(guard.organizationId);
    }
    return NextResponse.json({ settings });
  } catch (err) {
    console.error('[settings/ai] update failed', err);
    return NextResponse.json(
      { error: 'Saving AI settings failed. If this persists, the aiSettings database migration may not have been applied yet.' },
      { status: 500 }
    );
  }
}
