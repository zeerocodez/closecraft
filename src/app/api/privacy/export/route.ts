import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { rateLimit } from '@/lib/rateLimit';

export async function GET(req: Request) {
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
    const limiter = await rateLimit(`privacy-export:${session.user.id}`, 10, 10 * 60 * 1000);
    if (!limiter.allowed) {
      return NextResponse.json({ error: 'Too many requests. Please try again shortly.' }, { status: 429 });
    }

    const { searchParams } = new URL(req.url);
    const leadId = searchParams.get('leadId');

    // If specific lead requested, export that lead's full data
    if (leadId) {
      const lead = await db.lead.findFirst({
        where: { id: leadId, organizationId },
        include: {
          conversations: { include: { messages: true } },
          deals: true,
          commitments: true,
          revenueActions: true,
          revenueSignals: true,
          intelligence: true
        }
      });

      if (!lead) {
        return NextResponse.json({ error: 'Lead not found in this organization' }, { status: 404 });
      }

      await db.auditLog.create({
        data: {
          organizationId,
          actorId: session.user.id,
          actorType: 'USER',
          action: 'DATA_SUBJECT_EXPORT_SINGLE',
          resourceType: 'Lead',
          resourceId: leadId,
          reason: 'NDPA / GDPR individual data export request'
        }
      });

      return NextResponse.json({ success: true, leadData: lead });
    }

    // Otherwise export organization's customer archive. The page cap
    // is reported honestly (totalCount + truncated) — an export that
    // silently drops records past 200 would break the client-owns-
    // their-data promise (Slice C guardrails).
    const EXPORT_LIMIT = 200;
    const [totalCount, leads] = await Promise.all([
      db.lead.count({ where: { organizationId } }),
      db.lead.findMany({
        where: { organizationId },
        include: {
          deals: true,
          commitments: true,
          intelligence: true
        },
        orderBy: { createdAt: 'asc' },
        take: EXPORT_LIMIT
      }),
    ]);
    const truncated = totalCount > leads.length;

    await db.auditLog.create({
      data: {
        organizationId,
        actorId: session.user.id,
        actorType: 'USER',
        action: 'DATA_SUBJECT_EXPORT_ALL',
        resourceType: 'Organization',
        resourceId: organizationId,
        reason: truncated
        ? `Organization data export archive (truncated: ${leads.length} of ${totalCount} leads)`
        : 'Organization complete data export archive'
      }
    });

    return NextResponse.json({
      success: true,
      exportTimestamp: new Date().toISOString(),
      recordCount: leads.length,
      totalCount,
      truncated,
      ...(truncated
        ? {
            truncationNote: `Export capped at ${EXPORT_LIMIT} leads per request (${leads.length} of ${totalCount} included, oldest first). Contact support for a full archive export.`,
          }
        : {}),
      data: leads
    });
  } catch (err: any) {
    console.error('[Privacy Export Error]:', err);
    return NextResponse.json({ error: err.message || 'Export failed' }, { status: 500 });
  }
}
