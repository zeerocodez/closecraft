'use server';

import { auth } from '@/lib/auth';
import { revalidatePath } from 'next/cache';
import { claimDeliveryTask, claimProjectRequest } from '@/lib/services/workerHome';

/**
 * Claim-board actions (Phase W-3). The session is the only source of
 * identity: the profile being claimed for is resolved from the
 * signed-in user inside the claim functions, never from the request.
 * Losing a claim race is a normal outcome, not an exception — it
 * returns an honest message the board can show.
 */
export async function claimDeliveryTaskAction(taskId: string) {
  const session = await auth();
  if (!session?.user?.id) throw new Error('Unauthorized');

  const result = await claimDeliveryTask(session.user.id, taskId);
  revalidatePath('/work');
  if (!result.claimed) {
    return {
      success: false,
      message:
        result.reason === 'already-claimed'
          ? 'That task was just claimed by someone else.'
          : result.reason === 'not-eligible'
            ? 'Your staff profile is not active, so you cannot claim tasks right now.'
            : 'That task could not be claimed.',
    };
  }
  return { success: true, message: 'Task claimed — it is now in your work list.' };
}

export async function claimProjectRequestAction(projectRequestId: string) {
  const session = await auth();
  if (!session?.user?.id) throw new Error('Unauthorized');

  const result = await claimProjectRequest(session.user.id, projectRequestId);
  revalidatePath('/work');
  revalidatePath('/rep/growth');
  if (!result.claimed) {
    return {
      success: false,
      message:
        result.reason === 'already-claimed'
          ? 'That project was just claimed by someone else.'
          : result.reason === 'not-eligible'
            ? 'Your partner profile is not pool-approved yet, so you cannot claim projects.'
            : 'That project could not be claimed.',
    };
  }
  return { success: true, message: 'Project claimed — find it in your Growth Hub to start the consultation.' };
}
