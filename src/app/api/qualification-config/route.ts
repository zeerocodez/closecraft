import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireIntegrationManager } from '@/lib/integrations/whatsapp/config';
import { getQualificationConfig, type CaptureDb } from '@/lib/capture/service';
import {
  serializeQualificationConfig,
  validateQualificationConfig,
} from '@/lib/capture/scoring';

/**
 * Tenant knowledge-base / fit / disqualifier config (Slice A).
 * Stored in the existing Organization.qualificationPolicy column as
 * marked JSON — no schema change. Owners/Admins/Managers only;
 * organization always from the session.
 */
export async function GET() {
  const guard = await requireIntegrationManager();
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });

  const config = await getQualificationConfig(db as unknown as CaptureDb, guard.organizationId);
  return NextResponse.json({ config });
}

export async function PUT(req: Request) {
  const guard = await requireIntegrationManager();
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });

  const body = await req.json().catch(() => null);
  const validation = validateQualificationConfig(body?.config ?? body);
  if (!validation.ok || !validation.config) {
    return NextResponse.json({ error: validation.error || 'Invalid config.' }, { status: 400 });
  }

  await db.organization.update({
    where: { id: guard.organizationId },
    data: { qualificationPolicy: serializeQualificationConfig(validation.config) },
  });

  return NextResponse.json({ config: validation.config });
}
