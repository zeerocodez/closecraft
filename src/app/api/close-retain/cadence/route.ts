import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { createCadenceDrafts } from '@/lib/close-retain/service';

// Creates approval-gated follow-up DRAFTS only. Nothing is sent to the
// prospect from this route; a human approves and sends each step.
// STOP / opted-out leads are suppressed and create nothing.
export async function POST(req: Request) {
  try {
    const session = await auth();
    const organizationId = (session as { organizationId?: string } | null)?.organizationId;
    if (!session?.user?.id || !organizationId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const body = await req.json().catch(() => null);
    const leadId = body?.leadId;
    if (!leadId || typeof leadId !== 'string') {
      return NextResponse.json({ error: 'leadId is required' }, { status: 400 });
    }
    const result = await createCadenceDrafts(organizationId, leadId);
    if (!result) {
      return NextResponse.json({ error: 'Lead not found in this workspace' }, { status: 404 });
    }
    return NextResponse.json({
      success: true,
      created: result.created,
      suppressed: result.plan.suppressed,
      reason: result.plan.reason,
      note: 'Drafts only — each step needs human approval before sending.',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to create cadence drafts';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
