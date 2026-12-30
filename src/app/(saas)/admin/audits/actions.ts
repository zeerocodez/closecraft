'use server';

import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import {
  sanitizeAuditPayload,
  overallScore,
  verdict,
  buildReport,
  creditState,
  conversionMath,
  SPRINT_PRICE_NGN,
  type AuditPayload,
} from '@/lib/audits/leadLeakAudit';

/**
 * Lead Leak Teardown / Audit admin actions (30 Dec 2026).
 * SUPER_ADMIN / OPERATOR only — checked server-side on every action,
 * never trusting the page gate alone. Overall score and verdict are
 * always recomputed here from raw scores; client values are ignored.
 * The LeadLeakAudit table ships in migration
 * 20261230_lead_leak_audits; before it is applied every action fails
 * closed with a plain message instead of a stack trace.
 */

// Prisma client is regenerated at build (prebuild); the any-cast keeps
// local builds green before `prisma generate` has seen the new model,
// matching the defensive W-2 pattern in the operator console.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const audits = () => (db as any).leadLeakAudit;

const MIGRATION_HINT =
  'Audit table not found yet. Run prisma/migrations/20261230_lead_leak_audits/migration.sql and prisma/migrations/20261230_lead_leak_audit_offer_grade/migration.sql in the CloseCraft Supabase SQL editor, then retry. Nothing was saved.';

async function assertAuditOperator() {
  const session = await auth();
  if (!session?.user?.id) throw new Error('Unauthorized');
  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, role: true },
  });
  if (user?.role !== 'SUPER_ADMIN' && user?.role !== 'OPERATOR') {
    throw new Error('Access denied: SUPER_ADMIN or OPERATOR required for audits.');
  }
  return { operatorId: session.user.id };
}

function derived(payload: AuditPayload) {
  return {
    overallScore: overallScore(payload.scores),
    verdictKind: verdict(payload).kind,
  };
}

function toRow(payload: AuditPayload) {
  return {
    mode: payload.mode,
    business: payload.business,
    contact: payload.contact,
    windowLabel: payload.windowLabel,
    ticketNgn: payload.ticketNgn,
    adSpendNgn: payload.adSpendNgn,
    scores: payload.scores,
    evidence: payload.evidence,
    fitGate: payload.fitGate,
    funnel: payload.funnel,
    offerGrade: payload.offer,
    nextStep: payload.nextStep,
    ...derived(payload),
  };
}

export async function createAuditAction(formData: FormData) {
  const { operatorId } = await assertAuditOperator();
  const payload = sanitizeAuditPayload({
    mode: String(formData.get('mode') || 'TEARDOWN'),
    business: String(formData.get('business') || ''),
    contact: String(formData.get('contact') || ''),
  });
  if (!payload.business) throw new Error('Business name is required.');
  let created: { id: string };
  try {
    created = await audits().create({
      data: { ...toRow(payload), status: 'DRAFT', createdById: operatorId },
      select: { id: true },
    });
  } catch {
    throw new Error(MIGRATION_HINT);
  }
  revalidatePath('/admin/audits');
  redirect(`/admin/audits/${created.id}`);
}

/** Import the standalone checklist tool's JSON export as a new audit. */
export async function importAuditAction(jsonText: string) {
  const { operatorId } = await assertAuditOperator();
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false as const, error: 'That file is not valid JSON. Export it again from the checklist tool.' };
  }
  const payload = sanitizeAuditPayload(parsed);
  if (!payload.business) {
    return { ok: false as const, error: 'Imported audit has no business name — add it in the tool and re-export.' };
  }
  try {
    const created = await audits().create({
      data: { ...toRow(payload), status: 'IN_PROGRESS', createdById: operatorId },
      select: { id: true },
    });
    revalidatePath('/admin/audits');
    return { ok: true as const, id: created.id as string };
  } catch {
    return { ok: false as const, error: MIGRATION_HINT };
  }
}

/** Autosave from the workspace. Returns the server-recomputed score/verdict. */
export async function saveAuditAction(id: string, input: unknown) {
  await assertAuditOperator();
  const payload = sanitizeAuditPayload(input);
  if (!payload.business) return { ok: false as const, error: 'Business name is required.' };
  try {
    const existing = await audits().findUnique({
      where: { id },
      select: { status: true, deliveredAt: true, mode: true },
    });
    if (!existing) return { ok: false as const, error: 'Audit not found.' };
    // Mode is frozen once delivered: a free TEARDOWN must never be
    // flipped to a paid AUDIT to gain a credit window.
    if (existing.deliveredAt) payload.mode = existing.mode;
    const status =
      existing.status === 'DRAFT' && Object.keys(payload.scores).length > 0
        ? 'IN_PROGRESS'
        : existing.status;
    const updated = await audits().update({
      where: { id },
      data: { ...toRow(payload), status },
      select: { overallScore: true, verdictKind: true, status: true, updatedAt: true },
    });
    revalidatePath('/admin/audits');
    revalidatePath(`/admin/audits/${id}`);
    return {
      ok: true as const,
      overallScore: updated.overallScore as number | null,
      verdictKind: updated.verdictKind as string | null,
      status: updated.status as string,
      savedAt: new Date(updated.updatedAt).toISOString(),
    };
  } catch {
    return { ok: false as const, error: MIGRATION_HINT };
  }
}

/**
 * Mark delivered: snapshots the report and, for a paid AUDIT, starts
 * the 30-day ₦50,000 credit window. Idempotent — re-delivering keeps
 * the original deliveredAt so the credit clock never resets.
 */
export async function deliverAuditAction(id: string, input: unknown) {
  await assertAuditOperator();
  const payload = sanitizeAuditPayload(input);
  try {
    const existing = await audits().findUnique({
      where: { id },
      select: { deliveredAt: true, status: true, mode: true, overallScore: true },
    });
    if (!existing) return { ok: false as const, error: 'Audit not found.' };
    if (existing.deliveredAt) payload.mode = existing.mode;
    if (overallScore(payload.scores) === null) {
      return { ok: false as const, error: 'Score the zones before delivering — an unscored audit cannot start the credit window.' };
    }
    const deliveredAt = existing.deliveredAt ?? new Date();
    const updated = await audits().update({
      where: { id },
      data: {
        ...toRow(payload),
        status: existing.status === 'CONVERTED' ? 'CONVERTED' : 'DELIVERED',
        report: buildReport(payload),
        deliveredAt,
      },
      select: { deliveredAt: true, report: true },
    });
    revalidatePath('/admin/audits');
    revalidatePath(`/admin/audits/${id}`);
    const credit = creditState({
      mode: payload.mode,
      deliveredAt: updated.deliveredAt,
      creditAppliedAt: null,
    });
    return {
      ok: true as const,
      deliveredAt: new Date(updated.deliveredAt).toISOString(),
      creditStatus: credit.status,
      creditExpiresAt: credit.expiresAt ? credit.expiresAt.toISOString() : null,
      report: updated.report as string,
    };
  } catch {
    return { ok: false as const, error: MIGRATION_HINT };
  }
}

/**
 * Convert to Sprint/Pilot/Setup, applying the ₦50,000 audit credit
 * once if it is still inside its 30-day window. An expired or
 * already-applied credit converts at gross — it never stacks and is
 * never silently re-issued.
 */
export async function convertAuditAction(id: string, convertedTo: string) {
  await assertAuditOperator();
  const target = ['SPRINT', 'PILOT', 'SETUP'].includes(convertedTo) ? convertedTo : 'SPRINT';
  try {
    const existing = await audits().findUnique({
      where: { id },
      select: { mode: true, deliveredAt: true, creditAppliedAt: true, status: true, verdictKind: true },
    });
    if (!existing) return { ok: false as const, error: 'Audit not found.' };
    if (existing.status === 'CONVERTED') {
      return { ok: false as const, error: 'Already converted — the credit cannot be applied twice.' };
    }
    if (existing.status !== 'DELIVERED') {
      return { ok: false as const, error: 'Deliver the audit first — conversion and credit only follow a delivered, scored audit.' };
    }
    if (target === 'SPRINT' && existing.verdictKind !== 'SPRINT_ELIGIBLE') {
      return { ok: false as const, error: 'Verdict is not SPRINT_ELIGIBLE — the guarantee maths do not pass. Convert to Pilot/Setup without the guarantee, or close as no-fit.' };
    }
    const credit = creditState({
      mode: existing.mode,
      deliveredAt: existing.deliveredAt,
      creditAppliedAt: existing.creditAppliedAt,
    });
    const math = conversionMath(SPRINT_PRICE_NGN, credit.status);
    await audits().update({
      where: { id },
      data: {
        status: 'CONVERTED',
        convertedTo: target,
        creditAppliedAt: credit.status === 'ACTIVE' ? new Date() : existing.creditAppliedAt,
      },
    });
    revalidatePath('/admin/audits');
    revalidatePath(`/admin/audits/${id}`);
    return {
      ok: true as const,
      convertedTo: target,
      creditStatus: credit.status,
      ...math,
    };
  } catch {
    return { ok: false as const, error: MIGRATION_HINT };
  }
}

export async function closeAuditNoFitAction(id: string) {
  await assertAuditOperator();
  try {
    await audits().update({ where: { id }, data: { status: 'CLOSED_NO_FIT' } });
    revalidatePath('/admin/audits');
    revalidatePath(`/admin/audits/${id}`);
    return { ok: true as const };
  } catch {
    return { ok: false as const, error: MIGRATION_HINT };
  }
}
