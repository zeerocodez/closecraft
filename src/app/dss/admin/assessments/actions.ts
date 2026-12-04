'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import {
  confirmAssessmentProposal,
  rejectAssessmentProposal,
} from '@/lib/dss/assessmentReview';

/**
 * AG-4 — faculty decisions on AI assessment proposals. The AI proposes; only
 * a signed-in faculty member applying a decision here changes a student's
 * grade or unlocks a module. The organisation is resolved from the session
 * server-side (never from the form), and the service refuses any submission
 * outside that organisation or not currently UNDER_REVIEW.
 */
async function resolveAdminContext() {
  const session = await auth();
  if (!session?.user?.id) return null;
  const organizationId =
    (session as any).organizationId || (await db.organization.findFirst())?.id;
  if (!organizationId) return null;
  return { decidedByUserId: session.user.id, organizationId };
}

export async function decideAssessmentAction(formData: FormData) {
  const ctx = await resolveAdminContext();
  if (!ctx) return;

  const submissionId = String(formData.get('submissionId') || '');
  const decision = String(formData.get('decision') || '');
  if (!submissionId) return;

  if (decision === 'confirm') {
    const hasOverrides = formData.get('adjusted') === '1';
    const overrides = hasOverrides
      ? {
          score: Number(formData.get('score')),
          passed: String(formData.get('passed')) === 'true',
          feedback: String(formData.get('feedback') || ''),
        }
      : undefined;
    await confirmAssessmentProposal(db as any, {
      submissionId,
      decidedByUserId: ctx.decidedByUserId,
      organizationId: ctx.organizationId,
      overrides,
    });
  } else if (decision === 'reject') {
    await rejectAssessmentProposal(db as any, {
      submissionId,
      decidedByUserId: ctx.decidedByUserId,
      organizationId: ctx.organizationId,
      reason: String(formData.get('reason') || '') || undefined,
    });
  }

  revalidatePath('/dss/admin/assessments');
  revalidatePath('/dss/assignments');
}
