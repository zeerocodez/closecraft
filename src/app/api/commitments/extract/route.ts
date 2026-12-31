import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireWorkspaceMember, MUTATING_MEMBER_ROLES, logApiError } from '@/lib/apiGuard';
import { auth } from '@/lib/auth';
import { extractCommitmentsWithSource } from '@/lib/commitments/commitmentService';
import { rateLimit } from '@/lib/rateLimit';

export async function POST(req: Request) {
  try {
    const session = await auth();
    const organizationId = (session as any)?.organizationId;
    if (!session?.user?.id || !organizationId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    // Membership re-read (security phase 2): the JWT organisation claim
    // alone must not authorise access — a removed/demoted member loses
    // access immediately, not at token expiry.
    const guard = await requireWorkspaceMember(db, session, MUTATING_MEMBER_ROLES);
    if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });

    const limiter = await rateLimit(`commitments-extract:${session.user.id}`, 20, 5 * 60 * 1000);
    if (!limiter.allowed) {
      return NextResponse.json({ error: 'Too many requests. Please wait a moment.' }, { status: 429 });
    }

    const body = await req.json().catch(() => null);
    if (!body || !body.text || typeof body.text !== 'string' || !body.text.trim()) {
      return NextResponse.json({ error: 'Conversation or note text is required' }, { status: 400 });
    }
    if (body.text.length > 8000) {
      return NextResponse.json({ error: 'Text is too long. Please shorten it to 8,000 characters or less.' }, { status: 400 });
    }

    // AI spend cap (Slice C guardrails): extraction draws from the
    // same monthly AI-operations pool as qualification/drafting.
    // Allowance exhausted (or subscription inactive) -> deterministic
    // fallback, never unmetered spend past the cap.
    const { assertEntitlementLimit, recordMeteredUsage } = await import('@/lib/billing/entitlements');
    let allowAi = true;
    try {
      await assertEntitlementLimit(organizationId, 'AI_REQUESTS');
    } catch {
      allowAi = false;
    }

    const { commitments: suggestions, source } = await extractCommitmentsWithSource(body.text, { allowAi });

    if (source === 'AI') {
      await recordMeteredUsage({
        organizationId,
        type: 'AI_REQUEST',
        units: 1,
        estimatedProviderCostUsd: 0.002,
      }).catch(() => {});
    }

    return NextResponse.json({
      success: true,
      suggestions,
      source,
      ...(allowAi
        ? {}
        : { notice: 'Monthly AI allowance exhausted — suggestions were produced with the rules-based extractor. No AI spend was incurred.' }),
    });
  } catch (err: any) {
    logApiError('[API /commitments/extract Error]:', err);
    return NextResponse.json({ error: 'Failed to extract commitments' }, { status: 500 });
  }
}
