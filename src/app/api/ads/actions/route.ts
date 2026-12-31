import { NextResponse } from 'next/server';
import { safePublicError, logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import { requireIntegrationManager } from '@/lib/integrations/whatsapp/config';
import { decryptToken } from '@/lib/integrations/meta/crypto';
import { liveMetaAdsClient } from '@/lib/integrations/meta/adsClient';
import {
  AdsActionFailure, executeCampaignAction, loadAdsContext, validateActionInput, type AdsDb,
} from '@/lib/ads/adsManager';

const adsDb = db as unknown as AdsDb;

/**
 * Ads Manager writes: PAUSE / RESUME / BUDGET_EDIT.
 * Confirm-gated (confirm: true from the confirm sheet, showing
 * old -> new), Owners/Admins/Managers only, tenant-checked against
 * the workspace's connected accounts and re-verified against Meta,
 * audit-logged in AdsActionLog. Spend-increasing actions fail closed
 * when the audit table is missing. A failed Meta call changes
 * nothing and says why in plain language.
 */
export async function POST(req: Request) {
  const guard = await requireIntegrationManager();
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });

  const body = await req.json().catch(() => ({}));
  const validated = validateActionInput(body && typeof body === 'object' ? body : {});
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: validated.status });
  }

  const ctx = await loadAdsContext(adsDb, guard.organizationId, guard.userId, decryptToken);
  try {
    const result = await executeCampaignAction(adsDb, liveMetaAdsClient, ctx, validated.value);
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof AdsActionFailure) {
      return NextResponse.json({ error: safePublicError(err, 'Something went wrong. Please try again.', err.status), setupRequired: err.setupRequired }, { status: err.status });
    }
    logApiError('[AdsManager] action failed:', err);
    return NextResponse.json({ error: 'The action could not be completed. Nothing was changed.' }, { status: 500 });
  }
}
