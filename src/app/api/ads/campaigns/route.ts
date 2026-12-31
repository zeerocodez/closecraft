import { NextResponse } from 'next/server';
import { safePublicError, logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import { requireIntegrationManager } from '@/lib/integrations/whatsapp/config';
import { decryptToken } from '@/lib/integrations/meta/crypto';
import { liveMetaAdsClient, MetaAdsError } from '@/lib/integrations/meta/adsClient';
import {
  AdsActionFailure, getAccountCampaigns, loadAdsContext, parseAdsRange, type AdsDb,
} from '@/lib/ads/adsManager';

const adsDb = db as unknown as AdsDb;

/** Campaigns for one connected ad account (tenant-checked). */
export async function GET(req: Request) {
  const guard = await requireIntegrationManager();
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });

  const url = new URL(req.url);
  const adAccountId = String(url.searchParams.get('adAccountId') || '').trim();
  if (!/^act_\d{5,25}$/.test(adAccountId)) {
    return NextResponse.json({ error: 'A valid Meta ad account id (act_…) is required.' }, { status: 400 });
  }
  const range = parseAdsRange(url.searchParams.get('range'));
  const ctx = await loadAdsContext(adsDb, guard.organizationId, guard.userId, decryptToken);
  try {
    const result = await getAccountCampaigns(adsDb, liveMetaAdsClient, ctx, adAccountId, range);
    return NextResponse.json({
      adAccountId,
      accountName: result.account.name,
      currency: result.currency,
      range,
      campaigns: result.campaigns,
      setupRequired: result.setupRequired,
    });
  } catch (err) {
    if (err instanceof AdsActionFailure) {
      return NextResponse.json({ error: safePublicError(err, 'Something went wrong. Please try again.', err.status), setupRequired: err.setupRequired }, { status: err.status });
    }
    if (err instanceof MetaAdsError) {
      return NextResponse.json({ error: safePublicError(err, 'Something went wrong. Please try again.', 502) }, { status: 502 });
    }
    logApiError('[AdsManager] campaigns failed:', err);
    return NextResponse.json({ error: 'Campaigns could not be loaded. Try again.' }, { status: 500 });
  }
}
