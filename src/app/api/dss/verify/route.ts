import { NextResponse } from 'next/server';
import { rateLimit, clientIp } from '@/lib/rateLimit';
import { parseBulkCertificateCodes, MAX_BULK_CODES } from '@/lib/dss/certificate';
import { verifyCertificatesBulk } from '@/lib/practice/credentials';

/**
 * Public employer certificate verification (11 Dec 2026).
 * POST { codes: string[] } or { text: string } — up to 25 codes.
 * Returns minimal-disclosure results; rate-limited per IP so the
 * endpoint cannot be used to enumerate certificates.
 */
export async function POST(req: Request) {
  const ip = clientIp(req);
  const limiter = await rateLimit(`dss-verify:${ip}`, 30, 60 * 1000);
  if (!limiter.allowed) {
    return NextResponse.json(
      { error: 'Too many checks just now. Please wait a minute and try again.' },
      { status: 429 },
    );
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Send the certificate codes to check.' }, { status: 400 });
  }

  const codes = Array.isArray(body?.codes)
    ? parseBulkCertificateCodes(body.codes.join('\n'))
    : parseBulkCertificateCodes(body?.text ?? body?.code ?? '');

  if (codes.length === 0) {
    return NextResponse.json(
      { error: `Enter at least one certificate ID (up to ${MAX_BULK_CODES} at a time).` },
      { status: 400 },
    );
  }

  const results = await verifyCertificatesBulk(codes, ip);
  return NextResponse.json({ results });
}
