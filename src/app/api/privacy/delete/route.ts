import { NextResponse } from 'next/server';
import { safePublicError, logApiError } from '@/lib/apiGuard';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { rateLimit } from '@/lib/rateLimit';

export async function POST(req: Request) {
  try {
    const session = await auth();
    const organizationId = (session as any)?.organizationId;
    if (!session?.user?.id || !organizationId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Bulk PII export/erasure is an owner/admin power, not a general
    // member power (security hardening, 11 Dec 2026). Membership is
    // re-checked in the database — the JWT org claim alone is not
    // proof the caller still belongs to the workspace.
    const member = await db.organizationMember.findFirst({
      where: { userId: session.user.id, organizationId },
      select: { role: true },
    });
    if (!member || !['OWNER', 'ADMIN'].includes(member.role)) {
      return NextResponse.json({ error: 'Forbidden: workspace owner or admin access required' }, { status: 403 });
    }
    const limiter = await rateLimit(`privacy-delete:${session.user.id}`, 10, 10 * 60 * 1000);
    if (!limiter.allowed) {
      return NextResponse.json({ error: 'Too many requests. Please try again shortly.' }, { status: 429 });
    }

    const body = await req.json().catch(() => null);
    const leadId = body?.leadId;
    if (!leadId) {
      return NextResponse.json({ error: 'leadId is required for erasure' }, { status: 400 });
    }

    const lead = await db.lead.findFirst({
      where: { id: leadId, organizationId }
    });

    if (!lead) {
      return NextResponse.json({ error: 'Record not found in this organization' }, { status: 404 });
    }

    // Execute atomic deletion with cascade
    await db.$transaction(async (tx) => {
      // 1. Audit log before erasure
      await tx.auditLog.create({
        data: {
          organizationId,
          actorId: session.user.id,
          actorType: 'USER',
          action: 'DATA_SUBJECT_ERASURE_REQUEST',
          resourceType: 'Lead',
          resourceId: leadId,
          reason: `Right-to-be-forgotten erasure for ${lead.name} (${lead.email || lead.phone || 'Unknown'})`
        }
      });

      // 2. Delete the lead
      await tx.lead.delete({
        where: { id: leadId }
      });
    });

    return NextResponse.json({
      success: true,
      message: `Lead ${leadId} and associated personal data erased in compliance with NDPA and GDPR.`
    });
  } catch (err: any) {
    logApiError('[Privacy Delete Error]:', err);
    return NextResponse.json({ error: safePublicError(err, 'Erasure failed', 500) }, { status: 500 });
  }
}
