import { NextResponse } from 'next/server';
import { logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import { updateSubscriberPreference } from '@/lib/marketing/welcomeSequence';
import { rateLimit, clientIp } from '@/lib/rateLimit';
import { verifyEmailActionToken } from '@/lib/security';

/**
 * Marketing email preferences (security hardening, 11 Dec 2026).
 *
 * Previously anyone who knew an email address could read that
 * subscriber's status/track and change their preference — no proof
 * of owning the mailbox. Both verbs now require the signed,
 * purpose-bound token embedded in the preference link we email
 * (same pattern as the DSS email opt-out), and are rate limited.
 * A missing/invalid token gets the same response whether or not the
 * address is subscribed, so the endpoint cannot enumerate subscribers.
 */
const TOKEN_PURPOSE = 'marketing-preferences';

function forbidden() {
  return NextResponse.json(
    { error: 'This preferences link is not valid. Please use the link from your most recent email from us.' },
    { status: 403 }
  );
}

export async function GET(req: Request) {
  const limiter = await rateLimit(`marketing-prefs:${clientIp(req)}`, 30, 10 * 60 * 1000);
  if (!limiter.allowed) {
    return NextResponse.json({ error: 'Too many requests. Please try again shortly.' }, { status: 429 });
  }
  try {
    const url = new URL(req.url);
    const email = url.searchParams.get('email')?.trim().toLowerCase();
    const token = url.searchParams.get('token') || '';

    if (!email || !verifyEmailActionToken(TOKEN_PURPOSE, email, token)) {
      return forbidden();
    }

    const subscriber = await db.marketingSubscriber.findUnique({
      where: { email },
      select: {
        email: true,
        status: true,
        trackPreference: true,
        activeTrack: true,
        confirmedAt: true,
      },
    });

    if (!subscriber) {
      return NextResponse.json({ error: 'Subscriber not found' }, { status: 404 });
    }

    return NextResponse.json({
      subscriber,
      options: [
        { value: 'BUSINESS', label: 'Business Track: Lead follow-up & Next Best Action' },
        { value: 'LEARNING', label: 'Learning Track (DSS): Remote appointment setting & closing' },
        { value: 'BOTH', label: 'Both (Defaults to Business track first)' },
      ],
    });
  } catch (error) {
    logApiError('[Marketing Preferences GET Error]:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const limiter = await rateLimit(`marketing-prefs:${clientIp(req)}`, 30, 10 * 60 * 1000);
  if (!limiter.allowed) {
    return NextResponse.json({ error: 'Too many requests. Please try again shortly.' }, { status: 429 });
  }
  try {
    const body = await req.json().catch(() => ({}));
    const { email, preference, token } = body;

    if (!email || typeof email !== 'string') {
      return NextResponse.json({ error: 'Valid email address is required' }, { status: 400 });
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!verifyEmailActionToken(TOKEN_PURPOSE, cleanEmail, token)) {
      return forbidden();
    }

    if (!['BUSINESS', 'LEARNING', 'BOTH'].includes(preference)) {
      return NextResponse.json(
        { error: 'Invalid preference. Must be BUSINESS, LEARNING, or BOTH.' },
        { status: 400 }
      );
    }

    const result = await updateSubscriberPreference(cleanEmail, preference);

    return NextResponse.json({
      success: true,
      result,
    });
  } catch (error) {
    logApiError('[Marketing Preferences POST Error]:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
