import { NextResponse } from 'next/server';
import { logApiError } from '@/lib/apiGuard';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { rateLimit } from '@/lib/rateLimit';
import { normalizeTenantRole, tenantRoleHasPermission } from '@/lib/tenancy/roles';
import { buildOwnershipExport, stripSecrets } from '@/lib/tenancy/exportData';

/**
 * Organisation data export / ownership endpoint.
 *
 * Owner/admin only (data:export), membership re-read from the database,
 * every query org-scoped. The response is an ownership manifest: counts,
 * truncation flags, lead pagination cursor, and credential material
 * stripped even if a select ever widens by mistake. Setters, closers,
 * managers and viewers can never export tenant data.
 */
export async function GET(req: Request) {
  try {
    const session = await auth();
    const organizationId = (session as any)?.organizationId;
    if (!session?.user?.id || !organizationId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const member = await db.organizationMember.findFirst({
      where: { userId: session.user.id, organizationId },
      select: { role: true },
    });
    const role = normalizeTenantRole(member?.role);
    if (!member || !role || !tenantRoleHasPermission(role, 'data:export')) {
      return NextResponse.json(
        { error: 'Forbidden: workspace owner or admin access required' },
        { status: 403 }
      );
    }
    const limiter = await rateLimit(`privacy-export:${session.user.id}`, 10, 10 * 60 * 1000);
    if (!limiter.allowed) {
      return NextResponse.json({ error: 'Too many requests. Please try again shortly.' }, { status: 429 });
    }

    const { searchParams } = new URL(req.url);
    const leadId = searchParams.get('leadId');

    // Single data-subject export, org-scoped.
    if (leadId) {
      const lead = await db.lead.findFirst({
        where: { id: leadId, organizationId },
        include: {
          conversations: { include: { messages: true } },
          deals: true,
          commitments: true,
          revenueActions: true,
          revenueSignals: true,
          intelligence: true,
        },
      });

      if (!lead) {
        return NextResponse.json({ error: 'Lead not found in this organization' }, { status: 404 });
      }

      await db.auditLog.create({
        data: {
          organizationId,
          actorId: session.user.id,
          actorType: 'USER',
          actorRole: member.role,
          action: 'DATA_SUBJECT_EXPORT_SINGLE',
          resourceType: 'Lead',
          resourceId: leadId,
          reason: 'NDPA / GDPR individual data export request',
        },
      });

      return NextResponse.json({ success: true, leadData: stripSecrets(lead) });
    }

    // Full organisation ownership export, cursor-paginated on leads so a
    // large tenant is never silently truncated at an arbitrary cap.
    const limitParam = Number(searchParams.get('limit') ?? '500');
    const limit = Math.min(1000, Math.max(1, Number.isFinite(limitParam) ? Math.floor(limitParam) : 500));
    const cursor = searchParams.get('cursor');

    const [organization, members, leads, deals, appointments, followUpTasks, auditLogs] =
      await Promise.all([
        db.organization.findUnique({
          where: { id: organizationId },
          select: {
            id: true,
            name: true,
            slug: true,
            status: true,
            plan: true,
            whatsappNumber: true,
            leadRoutingMode: true,
            createdAt: true,
            // whatsappAccessToken / metaAccessToken deliberately never selected.
          },
        }),
        db.organizationMember.findMany({
          where: { organizationId },
          select: {
            id: true,
            userId: true,
            role: true,
            isAvailable: true,
            createdAt: true,
            user: { select: { name: true, email: true } },
          },
          take: 1000,
        }),
        db.lead.findMany({
          where: { organizationId },
          include: { deals: true, commitments: true, intelligence: true },
          orderBy: { id: 'asc' },
          take: limit + 1,
          ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        }),
        db.deal.findMany({
          where: { organizationId },
          orderBy: { createdAt: 'asc' },
          take: 1001,
        }),
        db.appointment.findMany({
          where: { organizationId },
          orderBy: { scheduledAt: 'asc' },
          take: 1001,
        }),
        db.followUpTask.findMany({
          where: { organizationId },
          orderBy: { scheduledFor: 'asc' },
          take: 1001,
        }),
        db.auditLog.findMany({
          where: { organizationId },
          orderBy: { createdAt: 'desc' },
          take: 1001,
        }),
      ]);

    if (!organization) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 404 });
    }

    const leadsTruncated = leads.length > limit;
    const pageLeads = leadsTruncated ? leads.slice(0, limit) : leads;
    const nextLeadCursor = leadsTruncated ? pageLeads[pageLeads.length - 1]?.id ?? null : null;

    const payload = buildOwnershipExport({
      organization,
      exportedBy: { userId: session.user.id, role: member.role },
      members: members.map((m) => ({
        id: m.id,
        userId: m.userId,
        role: m.role,
        isAvailable: m.isAvailable,
        createdAt: m.createdAt,
        name: m.user?.name ?? null,
        email: m.user?.email ?? null,
      })),
      leads: pageLeads as unknown as Array<Record<string, unknown>>,
      deals: deals.slice(0, 1000) as unknown as Array<Record<string, unknown>>,
      appointments: appointments.slice(0, 1000) as unknown as Array<Record<string, unknown>>,
      followUpTasks: followUpTasks.slice(0, 1000) as unknown as Array<Record<string, unknown>>,
      auditLogs: auditLogs.slice(0, 1000) as unknown as Array<Record<string, unknown>>,
      truncated: {
        leads: leadsTruncated,
        deals: deals.length > 1000,
        appointments: appointments.length > 1000,
        followUpTasks: followUpTasks.length > 1000,
        auditLogs: auditLogs.length > 1000,
        members: members.length >= 1000,
      },
      nextLeadCursor,
    });

    await db.auditLog.create({
      data: {
        organizationId,
        actorId: session.user.id,
        actorType: 'USER',
        actorRole: member.role,
        action: 'DATA_EXPORT_ORGANIZATION',
        resourceType: 'Organization',
        resourceId: organizationId,
        reason: 'Organization ownership data export',
        metadata: JSON.stringify({
          counts: payload.counts,
          truncated: payload.truncated,
          cursor: cursor ?? null,
        }),
      },
    });

    return NextResponse.json({ success: true, ...payload });
  } catch (err) {
    logApiError('[Privacy Export Error]:', err);
    return NextResponse.json({ error: 'Export failed' }, { status: 500 });
  }
}
