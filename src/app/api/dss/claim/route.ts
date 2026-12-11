import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { db } from '@/lib/db';
import { rateLimit, clientIp } from '@/lib/rateLimit';
import { checkClaimToken, consumeClaimToken } from '@/lib/dss/account-claim';

export async function GET(req: Request) {
  const limiter = await rateLimit(`dss-claim-check:${clientIp(req)}`, 30, 15 * 60 * 1000);
  if (!limiter.allowed) {
    return NextResponse.json({ valid: false }, { status: 429 });
  }
  const token = new URL(req.url).searchParams.get('token') || '';
  const check = await checkClaimToken(db as any, token).catch(() => ({ ok: false as const, reason: 'NOT_FOUND' as const }));
  return NextResponse.json({ valid: check.ok });
}

export async function POST(req: Request) {
  const limiter = await rateLimit(`dss-claim:${clientIp(req)}`, 10, 15 * 60 * 1000);
  if (!limiter.allowed) {
    return NextResponse.json({ error: 'Too many tries. Please wait a few minutes and try again.' }, { status: 429 });
  }
  const body = await req.json().catch(() => ({}));
  const token = typeof body.token === 'string' ? body.token : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (password.length < 8 || password.length > 100) {
    return NextResponse.json({ error: 'Choose a password of at least 8 characters.' }, { status: 400 });
  }
  const passwordHash = await bcrypt.hash(password, 10);
  const result = await consumeClaimToken(db as any, { token, passwordHash }).catch(() => ({ ok: false as const, reason: 'ERROR' }));
  if (!result.ok) {
    const message = result.reason === 'EXPIRED'
      ? 'This link has expired. Contact us and we will send a fresh one — your place and payment are safe.'
      : result.reason === 'USED'
        ? 'This link was already used. Sign in with the password you set.'
        : 'This link is not valid. Check you opened the newest email from us, or contact us for a fresh link.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
  return NextResponse.json({ success: true, email: result.email });
}
