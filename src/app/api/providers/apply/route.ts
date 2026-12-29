import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { rateLimit, clientIp } from '@/lib/rateLimit';
import { validateProviderApplication } from '@/lib/providers/application';

export const dynamic = 'force-dynamic';

/**
 * POST /api/providers/apply — public service-provider application for
 * CloseCraft foundation services. Rate-limited, honeypot-guarded,
 * fully validated server-side. Creates no account and guarantees no
 * work, trial, or payment. One open application per email+category.
 */
export async function POST(req: NextRequest) {
  const ip = clientIp(req);
  const limiter = await rateLimit(`provider-apply:${ip}`, 5, 60 * 60 * 1000);
  if (!limiter.allowed) {
    return NextResponse.json(
      { error: 'Too many applications from this connection. Please try again later.' },
      { status: 429 },
    );
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid application.' }, { status: 400 });
  }

  // Honeypot: bots fill hidden fields; answer as if accepted, store nothing.
  if ((body as Record<string, unknown>).hpField || (body as Record<string, unknown>).website) {
    return NextResponse.json({ success: true, message: 'Application received.' });
  }

  const result = validateProviderApplication(body);
  if (!result.ok) {
    return NextResponse.json({ error: result.errors[0], errors: result.errors }, { status: 400 });
  }
  const value = result.value;

  try {
    const open = await db.serviceProviderApplication.findFirst({
      where: {
        email: value.email,
        category: value.category,
        status: { notIn: ['REJECTED', 'REMOVED'] },
      },
      select: { id: true },
    });
    if (open) {
      return NextResponse.json(
        { error: 'You already have an open application in this category. We will review it as submitted.' },
        { status: 409 },
      );
    }
    const created = await db.serviceProviderApplication.create({
      data: { ...value, status: 'PENDING' },
      select: { id: true },
    });
    return NextResponse.json({
      success: true,
      reference: created.id,
      message:
        'Application received. Applying does not guarantee work or a trial. Shortlisted providers are contacted for screening, calibration and a paid trial.',
    });
  } catch {
    // Fail closed without leaking internals (e.g. migration not yet applied).
    return NextResponse.json(
      { error: 'Applications are temporarily unavailable. Please try again later.' },
      { status: 503 },
    );
  }
}
