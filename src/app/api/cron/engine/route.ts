import { NextResponse } from 'next/server';
import { safePublicError, logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import { sendTransactionalEmail } from '@/lib/email';
import { verifyCronAuth } from '@/lib/apiSecurity';
import { runLeadRecoveryTick } from '@/lib/agents/lead-recovery/runtime';

export async function GET(request: Request) {
  const cronCheck = verifyCronAuth(request);
  if (!cronCheck.authorized) {
    return cronCheck.response || new NextResponse('Unauthorized', { status: 401 });
  }

  // Lead Recovery Agent (AG-1) executor tick: materialise due follow-up
  // touches into approval actions, expire stale approvals, send
  // approved actions whose send window has opened, resume paused ones.
  // Failure-isolated — the agent tick can never fail the engine tick.
  const leadRecovery = await runLeadRecoveryTick();

  try {
 console.log('[RevenueEngine Cron] Starting automation tick...');

 // 1. Fetch pending automation actions
 const pendingActions = await db.revenueAction.findMany({
 where: {
 status: 'PENDING',
 recommendedActor: { in: ['AUTOMATION', 'SYSTEM'] }
 },
 include: {
 lead: true,
 organization: true
 },
 take: 10 // Batch size
 });

 if (pendingActions.length === 0) {
 return NextResponse.json({ success: true, message: 'No pending actions', leadRecovery });
 }

 console.log(`[RevenueEngine Cron] Found ${pendingActions.length} pending actions`);

 for (const action of pendingActions) {
 // Check subscription operational status per Section 6 (expired trials cannot execute automated outreach)
 const { getOrCreateWorkspaceSubscription } = await import('@/lib/payments/subscription');
 const sub = await getOrCreateWorkspaceSubscription(action.organizationId);
 if (!sub.isOperational) {
 await db.revenueAction.update({
 where: { id: action.id },
 data: { 
 status: 'PAUSED',
 result: 'Automation paused: Workspace trial expired. Choose a plan in Billing to resume.'
 }
 });
 continue;
 }

 // Mark as executing
 await db.revenueAction.update({
 where: { id: action.id },
 data: { status: 'EXECUTING' }
 });

 try {
 if (action.type === 'SEND_NURTURE_SEQUENCE') {
 // Execute automated email
 await sendTransactionalEmail({
 to: action.lead.email,
 subject: 'Can we help with your Revenue Engine?',
 html: `
 <p>Hi ${action.lead.name.split(' ')[0]},</p>
 <p>I saw you requested some information from ${action.organization.name}. We help companies scale their sales operations using AI-driven qualification.</p>
 <p>Are you open to a quick chat this week?</p>
 <p>Thanks!</p>
 `
 });

 // Mark completed
 await db.revenueAction.update({
 where: { id: action.id },
 data: { 
 status: 'COMPLETED',
 executedAt: new Date(),
 result: 'Nurture email sent successfully'
 }
 });
 } else {
 // Unsupported action type
 await db.revenueAction.update({
 where: { id: action.id },
 data: { 
 status: 'FAILED',
 result: 'Unsupported action type for AUTOMATION'
 }
 });
 }
 } catch (error) {
 logApiError(`[RevenueEngine Cron] Failed to execute action ${action.id}:`, error);
 await db.revenueAction.update({
 where: { id: action.id },
 data: { 
 status: 'FAILED',
 result: safePublicError(error, 'Unknown error', 500)
 }
 });
 }
 }

 return NextResponse.json({ success: true, processed: pendingActions.length, leadRecovery });
 } catch (error) {
 logApiError('[RevenueEngine Cron] Tick failed:', error);
 return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
 }
}
