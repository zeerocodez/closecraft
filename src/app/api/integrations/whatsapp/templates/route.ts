import { NextResponse } from 'next/server';
import { logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import { requireIntegrationManager } from '@/lib/integrations/whatsapp/config';
import {
  listTemplates,
  validateTemplateInput,
  isRegistryTableMissing,
  type WhatsAppTemplateDb,
} from '@/lib/whatsapp/templates';

// Structural delegate type from the registry module, so this route
// type-checks independently of the generated Prisma client's vintage.
const registryDb = db as unknown as WhatsAppTemplateDb;

/**
 * WhatsApp approved-template registry — admin CRUD.
 *
 * Workspace Owners/Admins/Managers (the integration-manager guard)
 * register the Meta-approved templates for their WhatsApp Business
 * Account. Only APPROVED + LEAD_RECOVERY rows whose WABA matches the
 * connected account are ever used by the Lead Recovery Agent for
 * out-of-24h touches. Every query is organization-scoped from the
 * session; an organization id from the browser is never trusted.
 *
 * Until the registry migration runs in production the table may not
 * exist: GET then reports setupRequired (Settings shows the setup
 * notice) and writes answer 503 with the same flag — never a 500,
 * never a silent success.
 */

const SETUP_MESSAGE =
  'The template registry table has not been created yet. Run the WhatsAppTemplate SQL ' +
  '(prisma/migrations/20261213_whatsapp_template_registry) in Supabase, then reload this page.';

function setupResponse() {
  return NextResponse.json({ error: SETUP_MESSAGE, setupRequired: true }, { status: 503 });
}

function serialize(t: any) {
  return {
    id: t.id,
    wabaId: t.wabaId,
    name: t.name,
    language: t.language,
    category: t.category,
    status: t.status,
    purpose: t.purpose,
    bodyText: t.bodyText ?? null,
    bodyParams: t.bodyParams ?? [],
    metaTemplateId: t.metaTemplateId ?? null,
    rawMetaStatus: t.rawMetaStatus ?? null,
    rejectionReason: t.rejectionReason ?? null,
    syncSource: t.syncSource ?? 'MANUAL',
    lastSyncedAt: t.lastSyncedAt ? new Date(t.lastSyncedAt).toISOString() : null,
    createdAt: t.createdAt ? new Date(t.createdAt).toISOString() : null,
    updatedAt: t.updatedAt ? new Date(t.updatedAt).toISOString() : null,
  };
}

export async function GET() {
  try {
    const guard = await requireIntegrationManager();
    if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });
    const { organizationId } = guard;

    const org = await db.organization.findUnique({
      where: { id: organizationId },
      select: { whatsappBusinessAccountId: true, whatsappPhoneNumberId: true },
    });
    const { templates, setupRequired } = await listTemplates(registryDb, organizationId);
    const serialized = templates.map(serialize);
    const lastSyncedAt = serialized
      .map((t) => t.lastSyncedAt)
      .filter(Boolean)
      .sort()
      .pop() ?? null;

    return NextResponse.json({
      templates: serialized,
      setupRequired,
      connectedWabaId: org?.whatsappBusinessAccountId ?? null,
      whatsappConnected: Boolean(org?.whatsappPhoneNumberId),
      sync: {
        approved: serialized.filter((t) => t.status === 'APPROVED').length,
        pending: serialized.filter((t) => t.status === 'PENDING').length,
        rejected: serialized.filter((t) => t.status === 'REJECTED').length,
        agentReady: serialized.filter(
          (t) =>
            t.status === 'APPROVED' &&
            t.purpose === 'LEAD_RECOVERY' &&
            org?.whatsappBusinessAccountId &&
            t.wabaId === org.whatsappBusinessAccountId
        ).length,
        lastSyncedAt,
      },
    });
  } catch (err: any) {
    logApiError('[WhatsApp Templates] GET error:', err);
    return NextResponse.json({ error: 'Could not load the template registry.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const guard = await requireIntegrationManager();
    if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });
    const { organizationId, userId } = guard;

    const body = await req.json().catch(() => ({}));
    const validated = validateTemplateInput(body);
    if (!validated.ok) return NextResponse.json({ error: validated.error }, { status: 400 });

    const existing = await registryDb.whatsAppTemplate.findFirst({
      where: {
        organizationId,
        wabaId: validated.value.wabaId,
        name: validated.value.name,
        language: validated.value.language,
      },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json(
        { error: 'That template (name + language) is already registered for this WhatsApp Business Account. Edit the existing row instead.' },
        { status: 409 }
      );
    }

    const created = await registryDb.whatsAppTemplate.create({
      data: {
        organizationId,
        ...validated.value,
        syncSource: 'MANUAL',
        createdByUserId: userId,
      },
    });
    return NextResponse.json({ template: serialize(created) }, { status: 201 });
  } catch (err: any) {
    if (isRegistryTableMissing(err)) return setupResponse();
    logApiError('[WhatsApp Templates] POST error:', err);
    return NextResponse.json({ error: 'Could not register the template.' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const guard = await requireIntegrationManager();
    if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });
    const { organizationId } = guard;

    const body = await req.json().catch(() => ({}));
    const id = String(body.id ?? '').trim();
    if (!id) return NextResponse.json({ error: 'Missing template id.' }, { status: 400 });

    const existing = await registryDb.whatsAppTemplate.findFirst({ where: { id, organizationId } });
    if (!existing) return NextResponse.json({ error: 'Template not found in this workspace.' }, { status: 404 });

    const validated = validateTemplateInput({
      wabaId: body.wabaId ?? existing.wabaId,
      name: body.name ?? existing.name,
      language: body.language ?? existing.language,
      category: body.category ?? existing.category,
      status: body.status ?? existing.status,
      purpose: body.purpose ?? existing.purpose,
      bodyText: body.bodyText !== undefined ? body.bodyText : existing.bodyText,
      bodyParams: body.bodyParams !== undefined ? body.bodyParams : existing.bodyParams,
    });
    if (!validated.ok) return NextResponse.json({ error: validated.error }, { status: 400 });

    const clash = await registryDb.whatsAppTemplate.findFirst({
      where: {
        organizationId,
        wabaId: validated.value.wabaId,
        name: validated.value.name,
        language: validated.value.language,
        NOT: { id },
      },
      select: { id: true },
    });
    if (clash) {
      return NextResponse.json(
        { error: 'Another registered template already uses that name + language on this WhatsApp Business Account.' },
        { status: 409 }
      );
    }

    const updated = await registryDb.whatsAppTemplate.update({
      where: { id },
      data: { ...validated.value },
    });
    return NextResponse.json({ template: serialize(updated) });
  } catch (err: any) {
    if (isRegistryTableMissing(err)) return setupResponse();
    logApiError('[WhatsApp Templates] PATCH error:', err);
    return NextResponse.json({ error: 'Could not update the template.' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const guard = await requireIntegrationManager();
    if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });
    const { organizationId } = guard;

    const { searchParams } = new URL(req.url);
    const body = await req.json().catch(() => ({}));
    const id = String(searchParams.get('id') ?? body.id ?? '').trim();
    if (!id) return NextResponse.json({ error: 'Missing template id.' }, { status: 400 });

    const deleted = await registryDb.whatsAppTemplate.deleteMany({ where: { id, organizationId } });
    if (deleted.count === 0) {
      return NextResponse.json({ error: 'Template not found in this workspace.' }, { status: 404 });
    }
    return NextResponse.json({ deleted: true });
  } catch (err: any) {
    if (isRegistryTableMissing(err)) return setupResponse();
    logApiError('[WhatsApp Templates] DELETE error:', err);
    return NextResponse.json({ error: 'Could not delete the template.' }, { status: 500 });
  }
}
