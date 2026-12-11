import { NextRequest, NextResponse } from 'next/server';
import { readFile } from 'fs/promises';
import path from 'path';
import { db } from '@/lib/db';
import { rateLimit, clientIp } from '@/lib/rateLimit';
import { certificatePdf, certificateSvg } from '@/lib/dss/certificate-render';
import {
  classifyCertificateCode, normalizeCertificateCode, certificateVerifyUrl,
} from '@/lib/dss/certificate';

export const dynamic = 'force-dynamic';

/**
 * Certificate download by ID (unguessable + checksum). The ID is the
 * credential: anyone holding it can already verify publicly, and the
 * certificate shows only public verification facts.
 * ?format=pdf (default) | svg
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  // Enumeration / render-cost defence, matching the verify surfaces.
  const limiter = await rateLimit(`cert-download:${clientIp(req)}`, 30, 10 * 60 * 1000);
  if (!limiter.allowed) {
    return NextResponse.json({ error: 'Too many downloads just now. Please wait a few minutes.' }, { status: 429 });
  }
  const { code: raw } = await params;
  const code = normalizeCertificateCode(decodeURIComponent(raw));
  if (classifyCertificateCode(code) === 'invalid') {
    return NextResponse.json({ error: 'Certificate not found.' }, { status: 404 });
  }
  const cred = await (db as any).verifiableCredential.findUnique({
    where: { uniqueCode: code },
    include: { user: { select: { name: true } } },
  }).catch(() => null);
  if (!cred || cred.isPublicOptIn === false) {
    return NextResponse.json({ error: 'Certificate not found.' }, { status: 404 });
  }
  const base = process.env.NEXT_PUBLIC_APP_URL || 'https://www.closecrafthq.com';
  const cert = {
    studentName: cred.user?.name || 'DSS Graduate',
    programmeTitle: cred.trackTitle,
    issuedAt: new Date(cred.issuedAt),
    score: cred.verifiedScore,
    code: cred.uniqueCode,
    verifyUrl: certificateVerifyUrl(base, cred.uniqueCode),
    status: cred.status,
  };
  const format = req.nextUrl.searchParams.get('format') || 'pdf';
  if (format === 'svg') {
    let logo: string | undefined;
    try {
      const buf = await readFile(path.join(process.cwd(), 'public/images/dss-logo.png'));
      logo = `data:image/png;base64,${buf.toString('base64')}`;
    } catch { /* text fallback in SVG */ }
    return new NextResponse(certificateSvg(cert, logo), {
      headers: {
        'Content-Type': 'image/svg+xml',
        'Content-Disposition': `attachment; filename="DSS-Certificate-${code}.svg"`,
      },
    });
  }
  return new NextResponse(new Uint8Array(certificatePdf(cert)), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="DSS-Certificate-${code}.pdf"`,
    },
  });
}
