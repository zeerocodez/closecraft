import { db } from '@/lib/db';
import { extractLeadQualificationData, deterministicAnalyze } from '../ai/extractor';
import { shouldRunAiQualification } from '../ai/qualificationGate';
import { planBulkAssignment } from '../inbox/bulkAssign';

export const RevenueEngine = {
  
  /**
   * Evaluates a newly created lead.
   * Derives standardized signals (Intent, Fit, Urgency, Value),
   * calculates priority, attaches pipeline deal & conversation, and sets the Next Best Action.
   */
  async processNewLead(leadId: string) {
    console.log(`[RevenueEngine] Processing new lead: ${leadId}`);
    
    const lead = await db.lead.findUnique({
      where: { id: leadId },
      include: { 
        qualificationData: true,
        deals: true,
        conversations: true,
        organization: true
      }
    });

    if (!lead || !lead.organizationId) {
      console.error(`[RevenueEngine] Lead ${leadId} not found or missing organizationId`);
      return;
    }

    // 1. Generate Signals using AI Extractor (enforcing tenant qualificationPolicy).
    // AI-3b gate: the workspace's qualification toggle and the plan's
    // AI_QUALIFICATIONS entitlement decide whether the AI model runs.
    // On a "no" the lead is still fully processed with the extractor's
    // deterministic analysis — ingestion never breaks over a toggle, a
    // limit, or a lapsed trial, and the skip is logged and audited.
    const gate = await shouldRunAiQualification(
      lead.organizationId,
      (lead.organization as { aiSettings?: unknown } | null)?.aiSettings
    );
    // Qualify on the conversation, not only the first enquiry:
    // follow-up answers (budget, location, timeline) are where
    // qualification actually happens. Latest prospect messages win.
    const recentProspect = await db.message.findMany({
      where: { conversation: { leadId: lead.id, organizationId: lead.organizationId }, senderType: 'PROSPECT' },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: { content: true },
    }).catch(() => [] as { content: string }[]);
    const qualificationText = [
      lead.message || '',
      ...recentProspect.map((m) => m.content).reverse(),
    ].filter(Boolean).join('\n');
    const aiData = gate.run
      ? await extractLeadQualificationData(
          qualificationText,
          lead.qualificationData?.customData,
          lead.buyingIntent ?? undefined,
          lead.organization?.qualificationPolicy
        )
      : deterministicAnalyze(
          qualificationText,
          lead.qualificationData?.customData,
          lead.buyingIntent ?? undefined,
          lead.organization?.qualificationPolicy
        );

    if (gate.run) {
      // Meter the AI qualification on the engine path (previously only
      // the uncalled adapter metered it). Best-effort, like the adapter.
      const { recordMeteredUsage } = await import('@/lib/billing/entitlements');
      await recordMeteredUsage({
        organizationId: lead.organizationId,
        type: 'AI_QUALIFICATION',
        units: 1,
        estimatedProviderCostUsd: 0.002,
      }).catch(() => {});
    } else {
      console.log(`[RevenueEngine] AI qualification skipped for lead ${leadId}: ${gate.reason}`);
      await db.auditLog.create({
        data: {
          organizationId: lead.organizationId,
          leadId: lead.id,
          actorType: 'SYSTEM',
          action: 'AI_QUALIFICATION_SKIPPED',
          resourceType: 'LEAD',
          resourceId: lead.id,
          newState: JSON.stringify({ reason: gate.reason }),
        },
      }).catch(() => {});
    }

    // 2. Persist Standardized Signals in DB
    await db.$transaction([
      // Intent Signal
      db.revenueSignal.create({
        data: {
          organizationId: lead.organizationId,
          leadId: lead.id,
          type: 'INTENT',
          value: aiData.intentScore,
          source: 'AI',
          evidence: aiData.intentEvidence
        }
      }),
      // Fit Signal
      db.revenueSignal.create({
        data: {
          organizationId: lead.organizationId,
          leadId: lead.id,
          type: 'FIT',
          value: aiData.fitScore,
          source: 'AI',
          evidence: aiData.fitEvidence
        }
      }),
      // Urgency Signal
      db.revenueSignal.create({
        data: {
          organizationId: lead.organizationId,
          leadId: lead.id,
          type: 'URGENCY',
          value: aiData.urgencyScore,
          source: 'AI',
          evidence: aiData.urgencyEvidence
        }
      }),
      // Value Signal (0-100 normalized score)
      db.revenueSignal.create({
        data: {
          organizationId: lead.organizationId,
          leadId: lead.id,
          type: 'VALUE',
          value: aiData.estimatedValue > 0 ? Math.min(100, Math.max(10, Math.round(aiData.estimatedValue / 150000))) : 20,
          source: 'SYSTEM',
          evidence: aiData.estimatedValue > 0 ? `Estimated Deal Value: ₦${(aiData.estimatedValue / 1000000).toFixed(1)}M` : 'Deal Value: Unspecified (Pending Discovery)'
        }
      })
    ]);

    // 3. Update Lead Status, AI Assessment & Prescriptive Next Steps
    const updatedStatus = aiData.intentScore >= 80 ? 'OPPORTUNITY' : (aiData.intentScore >= 50 ? 'ENGAGED' : 'NEW');
    
    // ONE assignment engine: inbound auto-assign uses the same
    // planner as bulk-assign (available responders incl. MEMBER,
    // least-open, capacity-capped, longest-since-last tie-break), so
    // a lead landing from Meta ads and a manager bulk-assigning 100
    // follow identical rules. OWNER_MANUAL routing opts out.
    const routingMode = lead.organization?.leadRoutingMode || 'OPEN_POOL';
    let assignedUserId = lead.assignedUserId;
    let assignedRole = lead.assignedRole || aiData.targetRole;
    let claimedAt = lead.claimedAt;
    let newlyAssigned = false;

    if (!assignedUserId && routingMode !== 'OWNER_MANUAL') {
      const [members, openAssigned] = await Promise.all([
        db.organizationMember.findMany({
          where: { organizationId: lead.organizationId },
          select: { userId: true, role: true, isAvailable: true },
        }),
        db.lead.findMany({
          where: {
            organizationId: lead.organizationId,
            assignedUserId: { not: null },
            status: { notIn: ['WON', 'LOST', 'DISQUALIFIED', 'CLOSED'] },
            isArchived: false,
          },
          select: { assignedUserId: true, claimedAt: true },
        }),
      ]);
      const openCounts = new Map<string, number>();
      const lastAssigned = new Map<string, number>();
      for (const l of openAssigned) {
        if (!l.assignedUserId) continue;
        openCounts.set(l.assignedUserId, (openCounts.get(l.assignedUserId) ?? 0) + 1);
        const t = l.claimedAt ? new Date(l.claimedAt).getTime() : 0;
        if (t > (lastAssigned.get(l.assignedUserId) ?? 0)) lastAssigned.set(l.assignedUserId, t);
      }
      const plan = planBulkAssignment({
        leads: [{ id: lead.id, waitingMinutes: 0 }],
        members: members.map((m) => ({
          userId: m.userId, role: m.role, isAvailable: m.isAvailable,
          openCount: openCounts.get(m.userId) ?? 0,
          lastAssignedAt: lastAssigned.get(m.userId) ? new Date(lastAssigned.get(m.userId)!) : null,
        })),
        strategy: routingMode === 'ROUND_ROBIN' ? 'round-robin' : 'least-open',
      });
      const chosen = plan.assignments[0];
      if (chosen) {
        // Atomic: only assign if still unassigned — a teammate who
        // claimed meanwhile is never overwritten (sole responder).
        const now = new Date();
        const won = await db.lead.updateMany({
          where: { id: lead.id, organizationId: lead.organizationId, assignedUserId: null },
          data: { assignedUserId: chosen.userId, assignedRole: chosen.role, claimedAt: now },
        });
        if (won.count === 1) {
          assignedUserId = chosen.userId;
          assignedRole = chosen.role;
          claimedAt = now;
          newlyAssigned = true;
        } else {
          const current = await db.lead.findUnique({
            where: { id: lead.id },
            select: { assignedUserId: true, assignedRole: true, claimedAt: true },
          });
          assignedUserId = current?.assignedUserId ?? null;
          assignedRole = current?.assignedRole || assignedRole;
          claimedAt = current?.claimedAt ?? claimedAt;
        }
      }
    }

    await db.lead.update({
      where: { id: lead.id },
      data: {
        buyingIntent: aiData.intentScore,
        // Monotonic: NEW -> ENGAGED -> OPPORTUNITY as intent rises;
        // never downgrade, never touch terminal/human-set states.
        status: (() => {
          const rank: Record<string, number> = { NEW: 0, ENGAGED: 1, OPPORTUNITY: 2 };
          const cur = rank[lead.status];
          if (cur === undefined) return lead.status;
          return rank[updatedStatus] > cur ? updatedStatus : lead.status;
        })(),
        aiAssessment: aiData.aiAssessment,
        nextStepsRecommendation: aiData.nextStepsRecommendation,
        assignedRole,
        assignedUserId,
        claimedAt
      }
    });
    
    // 4. Update or Create Qualification Data
    if (lead.qualificationData) {
      await db.qualificationData.update({
        where: { id: lead.qualificationData.id },
        data: {
          budget: aiData.budget || lead.qualificationData.budget,
          authority: aiData.authority || lead.qualificationData.authority,
          need: aiData.need || lead.qualificationData.need,
          timeline: aiData.timeline || lead.qualificationData.timeline,
        }
      });
    } else {
      await db.qualificationData.create({
        data: {
          leadId: lead.id,
          budget: aiData.budget,
          authority: aiData.authority,
          need: aiData.need,
          timeline: aiData.timeline,
        }
      });
    }

    // 5. Cancel any stale PENDING actions for this lead
    await db.revenueAction.updateMany({
      where: {
        leadId: lead.id,
        status: 'PENDING',
        NOT: [{ source: 'LEAD_RECOVERY_AGENT' }],
      },
      data: {
        status: 'CANCELLED',
        cancellationReason: 'Superseded by fresh Revenue Engine evaluation'
      }
    });

    // 6. Determine & Create Next Best Action
    await db.revenueAction.create({
      data: {
        organizationId: lead.organizationId,
        leadId: lead.id,
        type: aiData.nextActionType,
        reason: aiData.actionReason,
        priority: aiData.priority,
        recommendedActor: aiData.recommendedActor,
        status: 'PENDING',
        source: 'REVENUE_ENGINE',
        assignedUserId: assignedUserId || null,
      }
    });

    // 7. Ensure Pipeline Opportunity Deal exists
    if (!lead.deals || lead.deals.length === 0) {
      await db.deal.create({
        data: {
          organizationId: lead.organizationId,
          leadId: lead.id,
          amount: aiData.estimatedValue,
          currency: 'NGN',
          stage: 'OPPORTUNITY',
        }
      });
    }

    // 8. Ensure Triage Conversation exists for the Inbox
    if (!lead.conversations || lead.conversations.length === 0) {
      const conv = await db.conversation.create({
        data: {
          organizationId: lead.organizationId,
          leadId: lead.id,
          channel: 'WHATSAPP',
          status: 'ACTIVE',
        }
      });

      // Add inbound message from prospect
      await db.message.create({
        data: {
          conversationId: conv.id,
          senderType: 'PROSPECT',
          providerMessageId: `enquiry-seed:${lead.id}`,
          content: lead.message || 'Inbound inquiry from prospect. Ready to discuss requirements.',
        }
      });
    }

    // 9. Record in Audit Log
    await db.auditLog.create({
      data: {
        organizationId: lead.organizationId,
        leadId: lead.id,
        actorType: 'AI',
        action: 'REVENUE_ENGINE_PROCESSED_LEAD',
        resourceType: 'Lead',
        resourceId: lead.id,
        newState: JSON.stringify({
          intentScore: aiData.intentScore,
          nextActionType: aiData.nextActionType,
          recommendedActor: aiData.recommendedActor,
          priority: aiData.priority,
          dealAmount: aiData.estimatedValue
        })
      }
    });

    // 10. Lead Recovery Agent (AG-1): in the same run as qualification,
    // queue a Tier-3 first response for human approval when the
    // workspace has the agent enabled. Fully failure-isolated — the
    // agent can never break lead processing.
    try {
      const { maybeStartLeadRecoveryForLead } = await import('@/lib/agents/lead-recovery/runtime');
      await maybeStartLeadRecoveryForLead(lead.id);
    } catch (err) {
      console.error('[RevenueEngine] Lead Recovery Agent hook failed (non-fatal):', err);
    }

    console.log(`[RevenueEngine] Completed processing lead: ${leadId}. Generated Action: ${aiData.nextActionType} assigned to ${aiData.recommendedActor}`);
    return { assignedUserId, assignedRole, newlyAssigned };
  },

  /**
   * Processes a newly scheduled appointment.
   * Cancels pending human outreach actions and queues a post-meeting action.
   */
  async processAppointmentScheduled(appointmentId: string) {
    console.log(`[RevenueEngine] Processing appointment: ${appointmentId}`);
    
    const appointment = await db.appointment.findUnique({
      where: { id: appointmentId },
      include: { lead: true }
    });

    if (!appointment || !appointment.leadId) return;

    // 1. Cancel existing pending outreach actions for this lead
    await db.revenueAction.updateMany({
      where: { 
        leadId: appointment.leadId,
        status: 'PENDING',
        type: { in: ['RESPOND', 'SEND_NURTURE_SEQUENCE'] }
      },
      data: {
        status: 'CANCELLED',
        result: `Superseded by appointment ${appointment.id}`
      }
    });

    // 2. Set lead status to SCHEDULED
    await db.lead.update({
      where: { id: appointment.leadId },
      data: { status: 'SCHEDULED' }
    });

    // 3. Queue a Post-Meeting action assigned to HUMAN
    await db.revenueAction.create({
      data: {
        organizationId: appointment.organizationId,
        leadId: appointment.leadId,
        type: 'SEND_PROPOSAL',
        reason: 'Appointment scheduled. Human must conduct the demo and send proposal.',
        priority: 90,
        recommendedActor: 'HUMAN',
        status: 'PENDING',
        source: 'REVENUE_ENGINE',
      }
    });

    console.log(`[RevenueEngine] Appointment processed. Post-meeting action queued.`);
  },

  /**
   * Reprocesses all leads for an organization using the active Qualification Policy
   */
  async reprocessAllLeads(organizationId: string) {
    console.log(`[RevenueEngine] Reprocessing all leads for organization: ${organizationId}`);
    const leads = await db.lead.findMany({
      where: { organizationId },
      select: { id: true }
    });
    for (const l of leads) {
      try {
        await this.processNewLead(l.id);
      } catch (err) {
        console.error(`[RevenueEngine] Error reprocessing lead ${l.id}:`, err);
      }
    }
    return { count: leads.length };
  }
};
