/**
 * Job-event notifications (Phase W-1).
 *
 * Until now the fulfilment system emailed only at intake and proposal
 * time: a partner could be assigned a project, or a staff member a
 * delivery task, and hear nothing; a worker could submit a deliverable
 * and the client would only find out by logging in. These helpers
 * close those four gaps:
 *
 *   partner assigned a concierge project  -> email the partner
 *   staff member assigned a delivery task -> email the staff member
 *   delivery task submitted for review    -> email the client org owner
 *   project milestone submitted           -> email the client
 *
 * Every function is best-effort by design: a mail failure must never
 * fail the assignment or submission that triggered it, so each one
 * swallows and logs its own errors.
 */
import { db } from '@/lib/db';
import { sendTransactionalEmail } from '@/lib/email';

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://www.closecrafthq.com';

function htmlFromText(text: string): string {
  const paragraphs = text
    .split(/\n\n+/)
    .map((p) => `<p style="margin:0 0 12px;line-height:1.6;">${p.replace(/\n/g, '<br/>')}</p>`)
    .join('');
  return `<div style="font-family:Arial,sans-serif;color:#111827;max-width:560px;">${paragraphs}</div>`;
}

async function sendQuietly(to: string | null | undefined, subject: string, text: string, tag: string) {
  if (!to) {
    console.warn(`[JobEvents] ${tag}: no recipient email, skipping`);
    return;
  }
  try {
    await sendTransactionalEmail({ to, subject, text, html: htmlFromText(text) });
  } catch (err) {
    console.warn(`[JobEvents] ${tag}: send failed:`, err instanceof Error ? err.message : err);
  }
}

async function orgOwnerContact(organizationId: string): Promise<{ email: string | null; name: string | null }> {
  const owner = await db.organizationMember
    .findFirst({
      where: { organizationId, role: 'OWNER' },
      include: { user: { select: { email: true, name: true } } },
    })
    .catch(() => null);
  return { email: owner?.user?.email ?? null, name: owner?.user?.name ?? null };
}

export async function notifyPartnerAssigned(params: {
  partnerEmail: string | null | undefined;
  partnerName: string;
  projectReference: string;
  services: string[];
  businessName?: string | null;
}): Promise<void> {
  const text =
    `Hello ${params.partnerName},\n\n` +
    `You have been assigned a new CloseCraft client project (${params.projectReference})` +
    `${params.businessName ? ` for ${params.businessName}` : ''}.\n\n` +
    `Services: ${params.services.join(', ') || 'See the project brief'}\n\n` +
    `Open your partner hub to read the brief and start the consultation: ${APP_URL}/rep/growth`;
  await sendQuietly(params.partnerEmail, `New project assigned: ${params.projectReference}`, text, 'partner-assigned');
}

export async function notifyPartnerMilestoneAssigned(params: {
  partnerEmail: string | null | undefined;
  partnerName: string;
  projectReference: string;
  milestoneTitle: string;
}): Promise<void> {
  const text =
    `Hello ${params.partnerName},\n\n` +
    `A milestone on project ${params.projectReference} has been assigned to you: "${params.milestoneTitle}".\n\n` +
    `Open your partner hub to view it: ${APP_URL}/rep/growth`;
  await sendQuietly(params.partnerEmail, `Milestone assigned: ${params.milestoneTitle}`, text, 'partner-milestone-assigned');
}

export async function notifyStaffTaskAssigned(params: {
  assignedStaffId: string;
  taskTitle: string;
  category: string;
  dueDate?: Date | null;
}): Promise<void> {
  const staff = await db.staffProfile
    .findUnique({
      where: { id: params.assignedStaffId },
      include: { user: { select: { email: true, name: true } } },
    })
    .catch(() => null);
  const text =
    `Hello ${staff?.user?.name || 'there'},\n\n` +
    `A delivery task has been assigned to you: "${params.taskTitle}" (${params.category}).\n\n` +
    `${params.dueDate ? `Due: ${params.dueDate.toDateString()}\n\n` : ''}` +
    `Open the Operator Console workforce board to view it: ${APP_URL}/operator`;
  await sendQuietly(staff?.user?.email, `New task assigned: ${params.taskTitle}`, text, 'staff-task-assigned');
}

export async function notifyOperatorJobClaimed(params: {
  organizationId: string;
  claimerName: string;
  jobKind: 'DELIVERY_TASK' | 'PROJECT_REQUEST';
  jobTitle: string;
}): Promise<void> {
  // W-3: a worker self-claiming a job is news the operator/org owner
  // should hear without watching the board — the assignment is no
  // longer operator-initiated, so the system speaks instead.
  const owner = await orgOwnerContact(params.organizationId).catch(() => ({ email: null, name: null }));
  const text =
    `Hello ${owner.name || 'there'},\n\n` +
    `${params.claimerName} has claimed ${params.jobKind === 'DELIVERY_TASK' ? 'a delivery task' : 'a concierge project'} from the CloseCraft claim board: "${params.jobTitle}".\n\n` +
    `The work is now assigned to them and flows through the usual submit → review → pay lifecycle. You can reassign it from the Operator Console if needed: ${APP_URL}/operator`;
  await sendQuietly(owner.email, `Job claimed: ${params.jobTitle}`, text, 'operator-job-claimed');
}

export async function notifyClientTaskSubmitted(params: {
  organizationId: string;
  taskTitle: string;
  serviceName?: string | null;
}): Promise<void> {
  const owner = await orgOwnerContact(params.organizationId);
  const text =
    `Hello ${owner.name || 'there'},\n\n` +
    `A deliverable on your CloseCraft service${params.serviceName ? ` (${params.serviceName})` : ''} has been submitted and is ready for your review: "${params.taskTitle}".\n\n` +
    `Review and approve it here: ${APP_URL}/services`;
  await sendQuietly(owner.email, `Deliverable ready for review: ${params.taskTitle}`, text, 'client-task-submitted');
}

export async function notifyClientMilestoneSubmitted(params: {
  projectRequestId: string;
  projectReference: string;
  milestoneTitle: string;
}): Promise<void> {
  const request = await db.projectRequest
    .findUnique({
      where: { id: params.projectRequestId },
      include: { requestedBy: { select: { email: true, name: true } } },
    })
    .catch(() => null);
  const text =
    `Hello ${request?.requestedBy?.name || 'there'},\n\n` +
    `A milestone on your project ${params.projectReference} has been submitted and is ready for your review: "${params.milestoneTitle}".\n\n` +
    `Review it here: ${APP_URL}/growth/projects`;
  await sendQuietly(request?.requestedBy?.email, `Milestone ready for review: ${params.milestoneTitle}`, text, 'client-milestone-submitted');
}
