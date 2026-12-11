import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireDssAdmin, hasSession } from '@/lib/dss/admin-guard';
import { generateCertificateCode, normalizeCertificateCode } from '@/lib/dss/certificate';

const plain = (msg: string, status = 400) => NextResponse.json({ error: msg }, { status });

/**
 * Admin certificate register actions (11 Dec 2026): list issued
 * certificates with verification counts; revoke / reinstate with a
 * recorded reason. Revoked certificates show as revoked to employers
 * immediately — the register is the source of truth.
 */
export async function GET() {
  const admin = await requireDssAdmin();
  if (!admin) return plain((await hasSession()) ? 'Admin access needed.' : 'Please sign in.', (await hasSession()) ? 403 : 401);
  const d = db as any;
  const credentials = await d.verifiableCredential.findMany({
    orderBy: { issuedAt: 'desc' },
    take: 200,
    select: {
      id: true, uniqueCode: true, trackTitle: true, issuedAt: true,
      status: true, revocationReason: true, isPublicOptIn: true,
      user: { select: { name: true, email: true } },
    },
  }).catch(() => []);
  const counts = await d.auditLog.groupBy({
    by: ['resourceId'],
    where: { action: 'DSS_CERTIFICATE_VERIFIED', resourceId: { in: credentials.map((c: any) => c.id) } },
    _count: { _all: true },
  }).catch(() => []);
  const byId = new Map(counts.map((c: any) => [c.resourceId, c._count._all]));
  return NextResponse.json({
    certificates: credentials.map((c: any) => ({ ...c, verificationCount: byId.get(c.id) ?? 0 })),
  });
}

export async function POST(req: Request) {
  const admin = await requireDssAdmin();
  if (!admin) return plain((await hasSession()) ? 'Admin access needed.' : 'Please sign in.', (await hasSession()) ? 403 : 401);
  let body: any;
  try { body = await req.json(); } catch { return plain('Send the certificate code and action.'); }
  const code = normalizeCertificateCode(body?.code);
  const action = body?.action;
  if (!code || !['revoke', 'reinstate', 'reissue'].includes(action)) {
    return plain('Send a certificate code and action "revoke", "reinstate" or "reissue".');
  }
  if (action === 'revoke' && !String(body?.reason || '').trim()) {
    return plain('A revocation needs a recorded reason.');
  }
  const d = db as any;
  const credential = await d.verifiableCredential.findUnique({ where: { uniqueCode: code } }).catch(() => null);
  if (!credential) return plain('No certificate with that code.', 404);
  if (action === 'reissue') {
    // Name correction / lost certificate: revoke old ID, issue fresh
    // code against the same capstone record, audit both.
    if (credential.status === 'ACTIVE') {
      await d.verifiableCredential.update({
        where: { id: credential.id },
        data: { status: 'REVOKED', revocationReason: 'Reissued' },
      });
    }
    const fresh = await d.verifiableCredential.create({
      data: {
        uniqueCode: generateCertificateCode(),
        userId: credential.userId,
        organizationId: credential.organizationId,
        trackTitle: credential.trackTitle,
        capstoneEvaluationId: credential.capstoneEvaluationId,
        reviewerUserId: (admin as any).userId || credential.reviewerUserId,
        criterionVersion: credential.criterionVersion,
        verifiedScore: credential.verifiedScore,
        status: 'ACTIVE', isPublicOptIn: true,
      },
    });
    if (credential.organizationId) {
      await d.auditLog.create({
        data: {
          actorId: (admin as any).userId || null, actorType: 'USER',
          action: 'DSS_CERTIFICATE_REISSUED',
          resourceType: 'VerifiableCredential', resourceId: fresh.id,
          organizationId: credential.organizationId,
          metadata: JSON.stringify({ from: credential.uniqueCode, to: fresh.uniqueCode }),
        },
      }).catch(() => null);
    }
    return NextResponse.json({ code: fresh.uniqueCode, status: fresh.status, reissuedFrom: credential.uniqueCode });
  }
  const updated = await d.verifiableCredential.update({
    where: { id: credential.id },
    data: action === 'revoke'
      ? { status: 'REVOKED', revocationReason: String(body.reason).trim() }
      : { status: 'ACTIVE', revocationReason: null },
  });
  if (credential.organizationId) {
    await d.auditLog.create({
      data: {
        actorId: (admin as any).userId || null,
        actorType: 'USER',
        action: action === 'revoke' ? 'DSS_CERTIFICATE_REVOKED' : 'DSS_CERTIFICATE_REINSTATED',
        reason: action === 'revoke' ? String(body.reason).trim() : null,
        resourceType: 'VerifiableCredential',
        resourceId: credential.id,
        organizationId: credential.organizationId,
      },
    }).catch(() => null);
  }
  return NextResponse.json({ code: updated.uniqueCode, status: updated.status });
}
