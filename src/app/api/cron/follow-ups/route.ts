import { NextResponse } from 'next/server';
import { logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import { verifyCronAuth } from '@/lib/apiSecurity';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import { runLeadRecoveryTick } from '@/lib/agents/lead-recovery/runtime';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const isTest = url.searchParams.get('test') === 'true' && process.env.NODE_ENV !== 'production';

  // Secure this endpoint by verifying the cron secret
  if (!isTest) {
    const cronCheck = verifyCronAuth(request);
    if (!cronCheck.authorized) {
      return cronCheck.response || new NextResponse('Unauthorized', { status: 401 });
    }
  }

  try {
    // Lead Recovery Agent executor tick. This cron runs at 09:00 UTC
    // (10:00 Lagos) — inside the agent's 08:00–20:00 send window —
    // while the engine cron ticks at 01:00 Lagos, outside it. Ticking
    // here too is what lets approved waiting-window sends actually
    // leave in-window and due follow-ups materialise the same morning.
    // Failure-isolated inside runLeadRecoveryTick; never in test mode.
    const leadRecovery = isTest ? null : await runLeadRecoveryTick();

    // Appointment reminders / no-show recovery: dispatched by the
    // Inngest sweep every 15 minutes; this daily cron is the backstop
    // if Inngest is down. The processor claims tasks atomically and
    // re-validates appointment state, opt-out and tenant at dispatch,
    // so racing the sweep cannot double-send. Never in test mode.
    let bookingReminders = null;
    if (!isTest) {
      try {
        const { processDueBookingTasks } = await import('@/lib/booking/reminders');
        bookingReminders = await processDueBookingTasks();
      } catch (err) {
        logApiError('[Follow-Up Engine] Booking reminder dispatch failed:', err);
      }
    }

    // 1. Process explicit scheduled follow-up tasks.
    // AGENT_TOUCH tasks are cadence timers owned by the Lead Recovery
    // Agent executor — they are approval-gated and must never be sent
    // directly from here, so they are excluded explicitly below.
    // APPOINTMENT_* tasks are owned by the booking dispatcher above
    // (their reason is a JSON payload, not sendable text) and are
    // likewise excluded from this generic sender.
    const scheduledTasks = await db.followUpTask.findMany({
      where: {
        status: 'PENDING',
        actionType: { notIn: ['AGENT_TOUCH', 'APPOINTMENT_REMINDER', 'APPOINTMENT_NO_SHOW_RECOVERY'] },
        scheduledFor: {
          lte: new Date()
        }
      },
      include: {
        lead: true
      }
    });

    let executedTaskCount = 0;

    for (const task of scheduledTasks) {
      if (task.lead.optedOutOfMarketing) {
        await db.followUpTask.update({
          where: { id: task.id },
          data: { status: 'CANCELLED', reason: 'Prospect opted out of communications' }
        });
        continue;
      }

      let deliveryStatus = 'EXECUTED';

      if (task.actionType === 'SEND_WHATSAPP' && task.lead.phone) {
        const dispatchResult = await sendWhatsAppMessage({
          organizationId: task.organizationId,
          leadId: task.leadId,
          recipientPhone: task.lead.phone,
          text: task.reason || 'Following up on your commercial sales inquiry with CloseCraft.',
        });
        deliveryStatus = dispatchResult.deliveryStatus;
      }

      await db.followUpTask.update({
        where: { id: task.id },
        data: { status: deliveryStatus }
      });
      executedTaskCount++;
    }

    // 2. Identify active conversations requiring follow-up outreach
    if (process.env.PILOT_AUTOPILOT_CRON_ENABLED !== 'true' && !isTest) {
      return NextResponse.json({
        success: true,
        message: 'Unattended background follow-up delivery is in Pilot Safe Mode. Outreach logged to audit trail.',
        pilotMode: true,
        processedTasks: executedTaskCount,
        leadRecovery,
        bookingReminders,
      });
    }

    const thresholdDate = new Date(Date.now() - (isTest ? 60 * 1000 : 24 * 60 * 60 * 1000));

    const staleConversations = await db.conversation.findMany({
      where: {
        status: 'ACTIVE',
        updatedAt: {
          lt: thresholdDate
        },
        lead: {
          status: {
            in: ['NEW', 'ENGAGED', 'QUALIFYING']
          },
          optedOutOfMarketing: false,
        }
      },
      include: {
        lead: true
      }
    });

    console.log(`[Follow-Up Engine] Found ${staleConversations.length} active conversations for follow-up evaluation.`);

    let processedCount = 0;

    for (const conversation of staleConversations) {
      const lead = conversation.lead;

      if (!lead.organizationId || !lead.phone) {
        continue;
      }

      // Check workspace operational subscription status (expired trials cannot dispatch messages)
      const { getOrCreateWorkspaceSubscription } = await import('@/lib/payments/subscription');
      const sub = await getOrCreateWorkspaceSubscription(lead.organizationId);
      if (!sub.isOperational) {
        continue;
      }

      // Determine prescriptive next outreach text
      let followUpText = "Hi there, following up to see if you had any questions regarding your inquiry with CloseCraft?";
      
      if (lead.buyingIntent && lead.buyingIntent >= 80) {
        followUpText = `Hi ${lead.name.split(' ')[0]}, checking in on your project requirements. Would you like our sales specialist to connect with you today for a brief walkthrough?`;
      } else if (lead.status === 'NEW') {
        followUpText = `Hi ${lead.name.split(' ')[0]}, we received your note. Could you share what primary outcome you are looking to achieve so we can prepare the right solution?`;
      }

      // Dispatch via WhatsApp Outbound Engine (enforces window, consent, and explicit delivery state)
      const dispatchResult = await sendWhatsAppMessage({
        organizationId: lead.organizationId,
        leadId: lead.id,
        recipientPhone: lead.phone,
        text: followUpText,
        conversationId: conversation.id,
      });

      // Update timestamps to reset the inactivity clock
      await db.conversation.update({
        where: { id: conversation.id },
        data: { updatedAt: new Date() }
      });

      await db.lead.update({
        where: { id: lead.id },
        data: { updatedAt: new Date() }
      });

      console.log(`[Follow-Up Engine] Evaluated follow-up for lead ${lead.id}: DeliveryStatus = ${dispatchResult.deliveryStatus}`);
      processedCount++;
    }

    return NextResponse.json({ 
      success: true, 
      processedConversations: processedCount, 
      processedTasks: executedTaskCount,
      leadRecovery,
      bookingReminders
    }, { status: 200 });

  } catch (error) {
    logApiError('[Follow-Up Engine] Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
