import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireDssAdmin, hasSession } from '@/lib/dss/admin-guard';
import {
  listExternalClaims,
  approveExternalClaim,
  rejectExternalClaim,
  providerLabel,
} from '@/lib/dss/external-claim';
import { activatePaidEnrolment } from '@/lib/dss/paid-enrolment';
import { getDSSProduct } from '@/lib/dss/products';
import {
  sendExternalClaimApprovedEmail,
  sendExternalClaimRejectedEmail,
} from '@/lib/dss/emails';

/**
 * DSS Admin → Claims (15 Dec 2026): verify Nestuge/Selar purchases
 * against the provider sale record, then approve (enrol once + magic
 * sign-in email) or reject with a reason the buyer can act on.
 */

function serialize(claim: any) {
  return {
    id: claim.id,
    provider: claim.provider,
    providerName: providerLabel(claim.provider),
    email: claim.email,
    name: claim.name,
    orderReference: claim.orderReference,
    programmeSlug: claim.programmeSlug,
    programmeName: getDSSProduct(claim.programmeSlug)?.title || claim.programmeSlug,
    status: claim.status,
    duplicateEnrolment: Boolean(claim.duplicateEnrolment),
    rejectionReason: claim.rejectionReason,
    reviewedAt: claim.reviewedAt ? new Date(claim.reviewedAt).toISOString() : null,
    createdAt: claim.createdAt ? new Date(claim.createdAt).toISOString() : null,
  };
}

export async function GET() {
  const admin = await requireDssAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: (await hasSession()) ? 'Not authorised.' : 'Sign in required.' },
      { status: (await hasSession()) ? 403 : 401 },
    );
  }
  const claims = await listExternalClaims(db as any);
  return NextResponse.json({ claims: claims.map(serialize) });
}

export async function POST(req: Request) {
  const admin = await requireDssAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: (await hasSession()) ? 'Not authorised.' : 'Sign in required.' },
      { status: (await hasSession()) ? 403 : 401 },
    );
  }
  const body = await req.json().catch(() => ({}));
  const claimId = typeof body.claimId === 'string' ? body.claimId : '';
  const action = typeof body.action === 'string' ? body.action : '';
  if (!claimId || !['approve', 'reject'].includes(action)) {
    return NextResponse.json({ error: 'Choose a claim and an action.' }, { status: 400 });
  }

  if (action === 'reject') {
    const result = await rejectExternalClaim(db as any, {
      claimId,
      adminId: admin.userId,
      reason: typeof body.reason === 'string' ? body.reason : null,
    });
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
    const claim = result.claim;
    await sendExternalClaimRejectedEmail({
      email: claim.email,
      name: claim.name,
      programmeName: getDSSProduct(claim.programmeSlug)?.title || 'Digital Sales School',
      providerName: providerLabel(claim.provider),
      reason: claim.rejectionReason || 'We could not match this order reference to a sale.',
      claimId: claim.id,
      reviewedAt: claim.reviewedAt,
    }).catch(() => null);
    return NextResponse.json({ success: true, claim: serialize(claim) });
  }

  const result = await approveExternalClaim(
    db as any,
    { claimId, adminId: admin.userId },
    { activate: (input: any) => activatePaidEnrolment(db as any, input) },
  );
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.reason === 'NOT_FOUND' ? 404 : 400 },
    );
  }
  const claim = result.claim;
  // Email only on the approval that actually enrolled — a repeat
  // approve click must not send a second sign-in link.
  if (!result.alreadyApproved) {
    await sendExternalClaimApprovedEmail({
      email: claim.email,
      name: claim.name,
      programmeName: getDSSProduct(claim.programmeSlug)?.title || 'Digital Sales School',
      providerName: providerLabel(claim.provider),
      claimToken: result.claimToken,
      claimId: claim.id,
      alreadyEnrolled: result.alreadyEnrolled,
    }).catch(() => null);
  }
  return NextResponse.json({
    success: true,
    alreadyApproved: result.alreadyApproved,
    alreadyEnrolled: result.alreadyEnrolled,
    claim: serialize(claim),
  });
}
