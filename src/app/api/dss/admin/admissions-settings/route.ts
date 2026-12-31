import { NextResponse } from 'next/server';
import { logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import { requireDssAdmin, hasSession } from '@/lib/dss/admin-guard';
import {
  getAdmissionsSettings,
  saveAdmissionsSettings,
  sweepWaitingApplicants,
  type AdmissionsSettings,
} from '@/lib/dss/auto-admissions';
import { resolveDssOrganizationId } from '@/lib/dss/home-org';

/**
 * Automatic admissions settings (11 Dec 2026). Emmanuel handles
 * exceptions; the system accepts. Saving with auto-accept on runs
 * the waiting-applicant sweep immediately (idempotent).
 */
export async function GET() {
  const admin = await requireDssAdmin();
  if (!admin) return NextResponse.json({ error: 'DSS admin access is required.' }, { status: (await hasSession()) ? 403 : 401 });
  return NextResponse.json({ settings: await getAdmissionsSettings(db as any) });
}

export async function POST(req: Request) {
  const admin = await requireDssAdmin();
  if (!admin) return NextResponse.json({ error: 'DSS admin access is required.' }, { status: (await hasSession()) ? 403 : 401 });
  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Please send that again.' }, { status: 400 }); }
  const settings: AdmissionsSettings = {
    autoAccept: body?.autoAccept !== false,
    autoScholarship: body?.autoScholarship !== false,
    readinessThreshold: body?.readinessThreshold === 'READY' ? 'READY' : 'READY_WITH_SUPPORT',
  };
  const saved = await saveAdmissionsSettings(db as any, settings);
  if (!saved.ok) return NextResponse.json({ error: saved.error }, { status: 409 });
  let sweep = null;
  if (settings.autoAccept) {
    try {
      const orgId = (await resolveDssOrganizationId(db as any, admin.organizationId)) || admin.organizationId;
      sweep = await sweepWaitingApplicants(db as any, orgId);
    } catch (err) { logApiError('[dss-auto-admissions] enable sweep failed:', err); }
  }
  return NextResponse.json({
    success: true,
    settings,
    sweep,
    message: settings.autoAccept
      ? `Automatic admissions on. ${sweep ? `Sweep processed ${sweep.processed} waiting applicant(s).` : ''} You only handle exceptions now.`
      : 'Automatic admissions off — applications wait for your manual review again.',
  });
}
