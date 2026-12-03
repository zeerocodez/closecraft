'use server';

import { z } from 'zod';
import { auth } from '@/lib/auth';
import { revalidatePath } from 'next/cache';
import {
  approveLeadRecoveryAction,
  rejectLeadRecoveryAction,
} from '@/lib/agents/lead-recovery/runtime';

/**
 * Lead Recovery Agent (AG-1) — human decision actions (Tier 3).
 *
 * The organisation always comes from the session, never from the
 * client (repo API rule). Approving executes the send immediately
 * (subject to the 08:00–20:00 send-hours guard, which queues the send
 * for the next window instead); editing preserves the agent's original
 * draft on the action record. Rejecting cancels the action and the
 * whole cadence for the lead.
 */

const ApproveSchema = z.object({
  actionId: z.string().min(1),
  editedText: z.string().max(4000).optional(),
});

const RejectSchema = z.object({
  actionId: z.string().min(1),
  reason: z.string().max(500).optional(),
});

function revalidateAgentSurfaces() {
  revalidatePath('/dashboard');
  revalidatePath('/leads');
  revalidatePath('/inbox');
  revalidatePath('/today');
}

export async function approveAgentAction(rawActionId: string, editedText?: string) {
  const session = await auth();
  const userId = session?.user?.id;
  const organizationId = (session as any)?.organizationId;
  if (!userId || !organizationId) {
    return { success: false, error: 'Unauthorized' };
  }

  const parsed = ApproveSchema.safeParse({ actionId: rawActionId, editedText });
  if (!parsed.success) {
    return { success: false, error: 'Invalid input' };
  }

  const result = await approveLeadRecoveryAction({
    organizationId,
    userId,
    actionId: parsed.data.actionId,
    editedText: parsed.data.editedText,
  });

  if (result.success) revalidateAgentSurfaces();
  return result;
}

export async function rejectAgentAction(rawActionId: string, reason?: string) {
  const session = await auth();
  const userId = session?.user?.id;
  const organizationId = (session as any)?.organizationId;
  if (!userId || !organizationId) {
    return { success: false, error: 'Unauthorized' };
  }

  const parsed = RejectSchema.safeParse({ actionId: rawActionId, reason });
  if (!parsed.success) {
    return { success: false, error: 'Invalid input' };
  }

  const result = await rejectLeadRecoveryAction({
    organizationId,
    userId,
    actionId: parsed.data.actionId,
    reason: parsed.data.reason,
  });

  if (result.success) revalidateAgentSurfaces();
  return result;
}
