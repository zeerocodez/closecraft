import { NextResponse } from 'next/server';
import { logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import { rateLimit, clientIp } from '@/lib/rateLimit';
import { submitExternalClaim, providerLabel } from '@/lib/dss/external-claim';
import { getDSSProduct } from '@/lib/dss/products';
import {
  sendExternalClaimReceivedEmail,
  sendExternalClaimAdminAlert,
} from '@/lib/dss/emails';

/**
 * Public Nestuge/Selar purchase claim (15 Dec 2026). Free-plan
 * marketplaces have no webhook into DSS, so the buyer registers the
 * purchase here and an admin verifies it against the provider sale
 * record before enrolment. This endpoint never enrols and never
 * charges — it only creates/returns the pending claim.
 */
export async function POST(req: Request) {
  const limiter = await rateLimit(`dss-external-claim:${clientIp(req)}`, 10, 15 * 60 * 1000);
  if (!limiter.allowed) {
    return NextResponse.json(
      { error: 'Too many tries. Please wait a few minutes and try again.' },
      { status: 429 },
    );
  }
  const body = await req.json().catch(() => ({}));
  const result = await submitExternalClaim(db as any, {
    provider: typeof body.provider === 'string' ? body.provider : '',
    email: typeof body.email === 'string' ? body.email : '',
    name: typeof body.name === 'string' ? body.name : null,
    orderReference: typeof body.orderReference === 'string' ? body.orderReference : '',
    programmeSlug: typeof body.programmeSlug === 'string' ? body.programmeSlug : '',
  }).catch((err) => {
    logApiError('[DSS external claim submit failed]', err);
    return {
      ok: false as const,
      reason: 'UNAVAILABLE' as const,
      error: 'We could not register your claim just now. Your purchase is safe — please try again in a few minutes, or contact us with your receipt.',
    };
  });

  if (!result.ok) {
    const status = result.reason === 'INVALID' ? 400 : result.reason === 'CONFLICT' ? 409 : 503;
    return NextResponse.json({ error: result.error }, { status });
  }

  const claim = result.claim;
  const programmeName = getDSSProduct(claim.programmeSlug)?.title || 'Digital Sales School';
  const providerName = providerLabel(claim.provider);

  // Notifications only for a genuinely new/re-opened claim — a repeat
  // submit must not re-email the buyer or the admin.
  if (!result.duplicate) {
    await Promise.allSettled([
      sendExternalClaimReceivedEmail({
        email: claim.email, name: claim.name, programmeName, providerName,
        orderReference: claim.orderReference, claimId: claim.id,
      }),
      sendExternalClaimAdminAlert({
        programmeName, providerName, orderReference: claim.orderReference,
        buyerEmail: claim.email, claimId: claim.id,
      }),
    ]);
  }

  return NextResponse.json({
    success: true,
    status: claim.status,
    duplicate: result.duplicate,
    message:
      claim.status === 'APPROVED'
        ? 'This purchase is already confirmed and enrolled. Check your email for your sign-in link, or sign in with the email you paid with. Do not pay again.'
        : 'Claim received. We will match it to your payment and email your sign-in link. You do not need to enrol or pay again.',
  });
}
