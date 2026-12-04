/**
 * Signal Automations (AG-2) — evaluation service.
 *
 * The Inngest shell lives in ./engine.ts; this module holds the actual
 * rule evaluation so it can be driven by acceptance tests with a fake db
 * (the repo's AG-1 style: dependency-injected, no live database).
 *
 * Truthfulness contract (Agentic Platform Plan §2 item 9, §3 AG-2, §6.6):
 *
 * - There is NO WorkflowRule model in the schema — the pre-AG-2 engine
 *   admitted in its own comment that rules were never fetched, evaluated
 *   hard-coded thresholds against the raw event payload, and created
 *   deals carrying an invented five-million-naira amount. The rules below are
 *   the platform's two native signal rules (the same pair the
 *   Automations page documents: intent ≥ 80 → create the pipeline deal;
 *   intent < 30 → mark the lead NURTURE). Same triggers, same actions,
 *   same thresholds — AG-2 changes what the rules READ, not what they do.
 *
 * - Every evaluation starts by loading the real Lead record, scoped to
 *   the organization the event names. An event that names a lead outside
 *   that organization (or a lead that does not exist) writes nothing at
 *   all — tenant isolation is enforced on the read, not trusted from the
 *   payload.
 *
 * - The intent that drives the rules is the intent recorded on the Lead
 *   (Lead.buyingIntent, persisted by the Revenue Engine when it evaluates
 *   the lead). The event payload's buyingIntent is only a fallback for a
 *   lead whose record carries none — the record outranks the payload.
 *
 * - A created Deal carries the value recorded on the source Lead
 *   (Lead.estimatedValue) and the Lead's currency. A high-intent lead
 *   with no recorded value gets NO deal: Deal.amount is a required
 *   figure that feeds pipeline totals, so writing 0 or any placeholder
 *   would fabricate a number. The skip is audit-logged instead, so the
 *   decision stays traceable.
 *
 * - Every action the engine takes is written to AuditLog with
 *   actorType 'SYSTEM' (AG-2 success metric: agent actions traceable).
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Structural db surface — the subset of Prisma the service uses. */
export type SignalAutomationDb = {
  lead: {
    findFirst: (args: any) => Promise<any>;
    update: (args: any) => Promise<any>;
  };
  deal: {
    findFirst: (args: any) => Promise<any>;
    create: (args: any) => Promise<any>;
  };
  auditLog: {
    create: (args: any) => Promise<any>;
  };
};

export interface SignalAutomationInput {
  leadId: string;
  organizationId: string;
  /** Intent carried by the triggering event — fallback only (see header). */
  buyingIntent?: number | null;
}

export interface SignalAutomationResult {
  evaluated: boolean;
  /** Why nothing was evaluated, when evaluated is false. */
  reason: 'LEAD_NOT_FOUND_IN_ORGANIZATION' | 'NO_INTENT_RECORDED' | null;
  leadId: string;
  organizationId: string;
  /** The intent the rules were evaluated against (null when none exists). */
  intent: number | null;
  intentSource: 'LEAD_RECORD' | 'EVENT_PAYLOAD' | null;
  dealCreated: boolean;
  dealId: string | null;
  dealAlreadyExisted: boolean;
  /** High intent but no recorded Lead.estimatedValue — no deal invented. */
  dealSkippedNoRecordedValue: boolean;
  nurtured: boolean;
}

// ---------------------------------------------------------------------------
// The platform's native signal rules (thresholds unchanged from the
// pre-AG-2 engine and the Automations page that documents them).
// ---------------------------------------------------------------------------

export const HIGH_INTENT_DEAL_THRESHOLD = 80;
export const LOW_INTENT_NURTURE_THRESHOLD = 30;

function isRecordedNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

// ---------------------------------------------------------------------------
// Evaluation
// ---------------------------------------------------------------------------

export async function evaluateSignalAutomations(
  db: SignalAutomationDb,
  input: SignalAutomationInput
): Promise<SignalAutomationResult> {
  const { leadId, organizationId } = input;

  const result: SignalAutomationResult = {
    evaluated: false,
    reason: null,
    leadId,
    organizationId,
    intent: null,
    intentSource: null,
    dealCreated: false,
    dealId: null,
    dealAlreadyExisted: false,
    dealSkippedNoRecordedValue: false,
    nurtured: false,
  };

  // 1. Load the real record the rules target — tenant-scoped. An event
  //    naming another tenant's lead (or no lead) produces zero writes.
  const lead = await db.lead.findFirst({
    where: { id: leadId, organizationId },
  });
  if (!lead) {
    result.reason = 'LEAD_NOT_FOUND_IN_ORGANIZATION';
    return result;
  }

  // 2. Resolve the intent from the record first; the event payload is
  //    only a fallback for a record that carries none.
  if (isRecordedNumber(lead.buyingIntent)) {
    result.intent = lead.buyingIntent;
    result.intentSource = 'LEAD_RECORD';
  } else if (isRecordedNumber(input.buyingIntent)) {
    result.intent = input.buyingIntent;
    result.intentSource = 'EVENT_PAYLOAD';
  }
  if (result.intent === null) {
    result.reason = 'NO_INTENT_RECORDED';
    return result;
  }
  result.evaluated = true;
  const intent = result.intent;

  // 3. High intent: ensure an OPPORTUNITY deal exists for this lead in
  //    this organization, carrying the lead's recorded value.
  if (intent >= HIGH_INTENT_DEAL_THRESHOLD) {
    const existingDeal = await db.deal.findFirst({
      where: { leadId: lead.id, organizationId, stage: 'OPPORTUNITY' },
    });

    if (existingDeal) {
      result.dealAlreadyExisted = true;
    } else if (isRecordedNumber(lead.estimatedValue) && lead.estimatedValue > 0) {
      const deal = await db.deal.create({
        data: {
          organizationId,
          leadId: lead.id,
          stage: 'OPPORTUNITY',
          amount: lead.estimatedValue,
          currency: lead.currency || 'NGN',
        },
      });
      result.dealCreated = true;
      result.dealId = deal.id;
      await db.auditLog.create({
        data: {
          organizationId,
          leadId: lead.id,
          actorType: 'SYSTEM',
          action: 'AUTOMATION_DEAL_CREATED',
          resourceType: 'Deal',
          resourceId: deal.id,
          newState: JSON.stringify({
            amount: lead.estimatedValue,
            currency: lead.currency || 'NGN',
            stage: 'OPPORTUNITY',
            buyingIntent: intent,
            intentSource: result.intentSource,
            valueSource: 'Lead.estimatedValue',
          }),
        },
      });
    } else {
      // No recorded value: never invent one. The skip itself is logged
      // so a human can see why a hot lead has no deal yet.
      result.dealSkippedNoRecordedValue = true;
      await db.auditLog.create({
        data: {
          organizationId,
          leadId: lead.id,
          actorType: 'SYSTEM',
          action: 'AUTOMATION_DEAL_SKIPPED_NO_RECORDED_VALUE',
          resourceType: 'Lead',
          resourceId: lead.id,
          reason:
            'High buying intent, but the lead has no recorded estimatedValue; the automation never invents a deal amount.',
          newState: JSON.stringify({
            buyingIntent: intent,
            intentSource: result.intentSource,
            estimatedValue: lead.estimatedValue ?? null,
          }),
        },
      });
    }
  }

  // 4. Low intent: mark the (verified, tenant-owned) lead as NURTURE.
  if (intent < LOW_INTENT_NURTURE_THRESHOLD) {
    const previousStatus = lead.status;
    await db.lead.update({
      where: { id: lead.id },
      data: { status: 'NURTURE' },
    });
    result.nurtured = true;
    await db.auditLog.create({
      data: {
        organizationId,
        leadId: lead.id,
        actorType: 'SYSTEM',
        action: 'AUTOMATION_LEAD_MARKED_NURTURE',
        resourceType: 'Lead',
        resourceId: lead.id,
        oldState: JSON.stringify({ status: previousStatus }),
        newState: JSON.stringify({
          status: 'NURTURE',
          buyingIntent: intent,
          intentSource: result.intentSource,
        }),
      },
    });
  }

  return result;
}
