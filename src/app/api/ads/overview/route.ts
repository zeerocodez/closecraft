import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireIntegrationManager } from '@/lib/integrations/whatsapp/config';
import { decryptToken } from '@/lib/integrations/meta/crypto';
import { liveMetaAdsClient } from '@/lib/integrations/meta/adsClient';
import {
  getAdsOverview, listActionLog, loadAdsContext, parseAdsRange, type AdsDb,
} from '@/lib/ads/adsManager';

const adsDb = db as unknown as AdsDb;

/**
 * Ads Manager Phase 1 overview: every connected Meta ad account in
 * this workspace, attention-sorted, spend/leads/CPL with the honest
 * Meta-vs-pipeline gap. Owners/Admins/Managers only; organization
 * always from the session. Failure-isolated until the Phase 1 SQL
 * runs (setupRequired flag, live Meta reads still work).
 */
export async function GET(req: Request) {
  const guard = await requireIntegrationManager();
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });

  const range = parseAdsRange(new URL(req.url).searchParams.get('range'));
  const ctx = await loadAdsContext(adsDb, guard.organizationId, guard.userId, decryptToken);
  const [overview, log] = await Promise.all([
    getAdsOverview(adsDb, liveMetaAdsClient, ctx, range),
    listActionLog(adsDb, guard.organizationId, 20),
  ]);

  return NextResponse.json({
    ...overview,
    setupRequired: overview.setupRequired || log.setupRequired,
    recentActions: log.rows.map((r: any) => ({
      id: r.id, action: r.action, status: r.status,
      adAccountId: r.adAccountId, campaignId: r.campaignId,
      campaignName: r.campaignName, before: r.before, after: r.after,
      errorMessage: r.errorMessage,
      createdAt: r.createdAt ? new Date(r.createdAt).toISOString() : null,
      executedAt: r.executedAt ? new Date(r.executedAt).toISOString() : null,
    })),
  });
}
