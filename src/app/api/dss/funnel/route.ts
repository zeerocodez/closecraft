import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { rateLimit, clientIp } from '@/lib/rateLimit';
import { resolveDssOrganizationId } from '@/lib/dss/home-org';
import { recordFunnelEvent } from '@/lib/dss/cohort-service';

/** Anonymous funnel VIEW beacon (once per browser session, client-side). */
export async function POST(req: Request) {
  const limiter = await rateLimit(`dss-funnel:${clientIp(req)}`, 30, 60 * 1000);
  if (!limiter.allowed) return NextResponse.json({ ok: true });
  const body = await req.json().catch(() => ({}));
  const page = typeof body.page === 'string' ? body.page.slice(0, 80) : '/dss';
  try {
    const organizationId = await resolveDssOrganizationId(db as any, null);
    if (organizationId) {
      await recordFunnelEvent(db as any, {
        organizationId, event: 'DSS_FUNNEL_VIEW',
        resourceId: page, metadata: { page },
      });
    }
  } catch { /* analytics never breaks the page */ }
  return NextResponse.json({ ok: true });
}
