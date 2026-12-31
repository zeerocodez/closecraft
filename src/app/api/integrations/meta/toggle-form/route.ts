import { NextResponse } from 'next/server';
import { safePublicError, logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import { requireIntegrationManager } from '@/lib/integrations/whatsapp/config';
import { writeSensitiveAuditLog } from '@/lib/guardrails/audit';

export async function POST(req: Request) {
  try {
    // Integration mutation: Owner/Admin/Manager only (Slice C guardrails).
    const guard = await requireIntegrationManager();
    if (!guard.ok) {
      return NextResponse.json({ error: guard.error }, { status: guard.status });
    }
    const { organizationId, userId } = guard;

    const body = await req.json();
    const { formId, isActive, targetStage, targetAssigneeId, fieldMapping } = body;

    if (!formId) {
      return NextResponse.json({ error: 'formId is required' }, { status: 400 });
    }

    // Tenant boundary security: Verify that the form belongs to the user's organization
    const form = await db.metaLeadForm.findFirst({
      where: {
        formId,
        organizationId,
      },
    });

    if (!form) {
      return NextResponse.json({ error: 'Lead form not found or unauthorized' }, { status: 404 });
    }

    const updateData: any = {};
    if (typeof isActive === 'boolean') updateData.isActive = isActive;
    if (typeof targetStage === 'string') updateData.targetStage = targetStage;
    if (targetAssigneeId !== undefined) updateData.targetAssigneeId = targetAssigneeId || null;
    if (fieldMapping !== undefined) {
      updateData.fieldMapping = typeof fieldMapping === 'string' ? fieldMapping : JSON.stringify(fieldMapping);
    }

    const updated = await db.metaLeadForm.update({
      where: { id: form.id },
      data: updateData,
    });

    const auditLogged = await writeSensitiveAuditLog({
      organizationId,
      actorId: userId,
      action: 'META_FORM_TOGGLED',
      resourceType: 'MetaLeadForm',
      resourceId: form.id,
      reason: 'Lead form settings changed by workspace manager',
      oldState: { isActive: form.isActive, targetStage: form.targetStage },
      newState: { isActive: updated.isActive, targetStage: updated.targetStage },
      metadata: { formId: form.formId, formName: form.formName },
    });

    return NextResponse.json({ success: true, form: updated, auditLogged });
  } catch (err: any) {
    logApiError('[Meta Lead Form Toggle] Error:', err);
    return NextResponse.json({ error: safePublicError(err, 'Internal Server Error', 500) }, { status: 500 });
  }
}
