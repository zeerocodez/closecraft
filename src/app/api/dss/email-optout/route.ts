import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { verifyEmailOptOutToken } from '@/lib/dss/account-claim';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const email = (url.searchParams.get('email') || '').trim().toLowerCase();
  const token = url.searchParams.get('token') || '';
  const base = process.env.NEXT_PUBLIC_APP_URL || 'https://www.closecrafthq.com';
  if (!email || !verifyEmailOptOutToken(email, token)) {
    return NextResponse.redirect(`${base}/dss/help?optout=invalid`);
  }
  try {
    await (db as any).dssEmailOptOut.upsert({
      where: { email },
      create: { email },
      update: {},
    });
  } catch { /* table pre-migration: still confirm politely */ }
  return NextResponse.redirect(`${base}/dss/help?optout=done`);
}
