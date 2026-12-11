import prisma from '@/lib/prisma';
import { recordFunnelEvent } from '@/lib/dss/cohort-service';
import { sendCertificateEmail } from '@/lib/dss/emails';
import {
  generateCertificateCode,
  normalizeCertificateCode,
  classifyCertificateCode,
  publicCertificateView,
  type PublicCertificateView,
} from '@/lib/dss/certificate';

export interface IssueCredentialInput {
  userId: string;
  organizationId?: string | null;
  capstoneEvaluationId: string;
  reviewerUserId: string;
  trackTitle: string;
}

export async function issueVerifiableCredential(input: IssueCredentialInput) {
  const { userId, organizationId, capstoneEvaluationId, reviewerUserId, trackTitle } = input;

  // Verify the capstone evaluation
  const evaluation = await prisma.practiceEvaluation.findUnique({
    where: { id: capstoneEvaluationId },
    include: {
      session: {
        include: { scenario: true },
      },
    },
  });

  if (!evaluation) {
    throw new Error('Capstone evaluation record not found.');
  }

  if (evaluation.session.userId !== userId) {
    throw new Error('Evaluation does not belong to the target user.');
  }

  if (evaluation.hasUnresolvedCriticalFlag) {
    throw new Error('Cannot issue credential with unresolved critical safety flags.');
  }

  if (evaluation.totalScore < 12) {
    throw new Error(`Capstone evaluation score (${evaluation.totalScore}/16) does not meet the minimum readiness threshold of 12/16.`);
  }

  // Check if credential already issued for this evaluation (prevent duplicate credential issuance)
  const existing = await prisma.verifiableCredential.findFirst({
    where: { capstoneEvaluationId },
  });

  if (existing) {
    return existing;
  }

  // Unguessable checksummed code: DSS-YYYY-XXXXXXXXXX-C (11 Dec 2026).
  // Retry on the vanishingly rare unique collision.
  let credential: any = null;
  for (let attempt = 0; attempt < 5 && !credential; attempt++) {
    const uniqueCode = generateCertificateCode();
    try {
      credential = await prisma.verifiableCredential.create({
        data: {
          uniqueCode,
          userId,
          organizationId: organizationId || null,
          trackTitle,
          capstoneEvaluationId,
          reviewerUserId,
          criterionVersion: evaluation.rubricVersion || 'DSS-8CRIT-V1',
          verifiedScore: evaluation.totalScore,
          status: 'ACTIVE',
          isPublicOptIn: true,
        },
        include: {
          user: { select: { id: true, name: true, email: true } },
          reviewer: { select: { id: true, name: true, email: true } },
        },
      });
    } catch (err: any) {
      if (err?.code !== 'P2002' || attempt === 4) throw err;
    }
  }

  // Funnel CERTIFY + certificate email (best-effort, fresh issue only).
  try {
    if (organizationId) {
      await recordFunnelEvent(prisma as any, {
        organizationId, event: 'DSS_FUNNEL_CERTIFY',
        resourceId: credential.id, metadata: { score: credential.verifiedScore },
      });
    }
    if ((credential as any).user?.email) {
      await sendCertificateEmail({
        email: (credential as any).user.email,
        name: (credential as any).user.name,
        programmeName: trackTitle,
        credentialId: credential.id,
      });
    }
  } catch (err) {
    console.error('[DSS certificate email/funnel]', err);
  }

  return credential;
}

export async function getVerifiableCredentialByCode(uniqueCode: string) {
  const credential = await prisma.verifiableCredential.findUnique({
    where: { uniqueCode },
    include: {
      user: { select: { id: true, name: true, email: true } },
      reviewer: { select: { id: true, name: true, email: true } },
      capstoneEvaluation: {
        include: {
          criterionScores: true,
          session: {
            include: { scenario: true },
          },
        },
      },
    },
  });

  if (!credential) {
    return null;
  }

  // If public opt-in is disabled, only return if owner
  return credential;
}

/**
 * Employer verification (11 Dec 2026). Public, minimal-disclosure:
 * name, programme, issue date, standard met, valid/revoked. Never
 * email, phone or raw score. Every check is audit-counted when the
 * credential carries an organisation.
 */
export interface EmployerVerification extends PublicCertificateView {
  verificationCount: number | null;
}

async function recordVerificationAudit(credential: any, ip?: string | null): Promise<number | null> {
  if (!credential?.organizationId) return null;
  try {
    await prisma.auditLog.create({
      data: {
        actorType: 'INTEGRATION',
        actorRole: 'EMPLOYER_VERIFICATION',
        actorIp: ip || null,
        action: 'DSS_CERTIFICATE_VERIFIED',
        resourceType: 'VerifiableCredential',
        resourceId: credential.id,
        metadata: JSON.stringify({ code: credential.uniqueCode, status: credential.status }),
        organizationId: credential.organizationId,
      },
    });
    return await prisma.auditLog.count({
      where: { action: 'DSS_CERTIFICATE_VERIFIED', resourceId: credential.id },
    });
  } catch (err) {
    console.error('[DSS certificate verification audit]', err);
    return null;
  }
}

export async function verifyCertificateForEmployer(
  rawCode: string,
  ip?: string | null,
): Promise<EmployerVerification> {
  const code = normalizeCertificateCode(rawCode);
  // Checksum failure = invented/mistyped code: answer honestly without
  // touching the database (also blunts enumeration).
  if (classifyCertificateCode(code) === 'invalid') {
    return { ...publicCertificateView(code, null), verificationCount: null };
  }
  const credential = await prisma.verifiableCredential.findUnique({
    where: { uniqueCode: code },
    select: {
      id: true, uniqueCode: true, trackTitle: true, issuedAt: true,
      status: true, isPublicOptIn: true, organizationId: true,
      user: { select: { name: true } },
    },
  }).catch(() => null);
  const view = publicCertificateView(code, credential);
  const verificationCount = credential ? await recordVerificationAudit(credential, ip) : null;
  return { ...view, verificationCount };
}

export async function verifyCertificatesBulk(
  codes: string[],
  ip?: string | null,
): Promise<EmployerVerification[]> {
  const out: EmployerVerification[] = [];
  for (const code of codes) out.push(await verifyCertificateForEmployer(code, ip));
  return out;
}

/**
 * Automatic issue (Emmanuel, 11 Dec 2026: "Students finish the course
 * and get their certificate automatically"). Called after a capstone
 * evaluation is saved; issues instantly when the standard is met.
 * Idempotent via issueVerifiableCredential's per-evaluation check.
 * The issuer of record is the platform admin (SUPER_ADMIN, else
 * OPERATOR); with none on file it logs and leaves the manual path —
 * a student's saved score is never failed by this.
 */
export async function autoIssueCertificateIfEarned(input: {
  userId: string;
  evaluationId: string;
  isCapstone: boolean;
  totalScore: number;
  hasUnresolvedCriticalFlag?: boolean;
}): Promise<{ issued: boolean; code?: string; reason?: string }> {
  if (!input.isCapstone) return { issued: false, reason: 'not-capstone' };
  if (input.totalScore < 12) return { issued: false, reason: 'below-standard' };
  if (input.hasUnresolvedCriticalFlag) return { issued: false, reason: 'critical-flag' };
  try {
    const existing = await prisma.verifiableCredential.findFirst({
      where: { capstoneEvaluationId: input.evaluationId },
      select: { uniqueCode: true },
    });
    if (existing) return { issued: true, code: existing.uniqueCode, reason: 'already-issued' };

    const issuer =
      (await prisma.user.findFirst({ where: { role: 'SUPER_ADMIN' }, select: { id: true } })) ||
      (await prisma.user.findFirst({ where: { role: 'OPERATOR' }, select: { id: true } }));
    if (!issuer) {
      console.error('[DSS auto-certificate] no platform admin on file as issuer');
      return { issued: false, reason: 'no-issuer' };
    }

    const profile = await prisma.studentProfile.findUnique({
      where: { userId: input.userId },
      select: {
        organizationId: true,
        enrollments: {
          orderBy: { enrolledAt: 'desc' },
          take: 1,
          select: { course: { select: { title: true } } },
        },
      },
    }).catch(() => null);
    const trackTitle =
      profile?.enrollments?.[0]?.course?.title ||
      'Digital Sales School — Certified Remote Sales Professional';

    const credential = await issueVerifiableCredential({
      userId: input.userId,
      organizationId: profile?.organizationId || null,
      capstoneEvaluationId: input.evaluationId,
      reviewerUserId: issuer.id,
      trackTitle,
    });
    return { issued: true, code: credential.uniqueCode };
  } catch (err) {
    console.error('[DSS auto-certificate]', err);
    return { issued: false, reason: 'error' };
  }
}

/**
 * Course-completion trigger (11 Dec 2026): student passed the
 * capstone earlier and has now finished the last lesson — issue
 * automatically. Also requires every lesson in an enrolled course
 * complete, so certificate = course finished + standard met.
 */
export async function autoIssueCertificateForCompletedCourse(userId: string) {
  try {
    const profile = await prisma.studentProfile.findUnique({
      where: { userId },
      select: {
        id: true,
        enrollments: { select: { courseId: true }, orderBy: { enrolledAt: 'desc' } },
      },
    }).catch(() => null);
    if (!profile) return { issued: false, reason: 'no-profile' };
    let courseComplete = false;
    for (const enr of profile.enrollments) {
      if (!enr.courseId) continue;
      const total = await prisma.lesson.count({ where: { module: { courseId: enr.courseId } } }).catch(() => 0);
      const done = await prisma.lessonProgress.count({
        where: { studentId: profile.id, status: 'COMPLETED', lesson: { module: { courseId: enr.courseId } } },
      }).catch(() => 0);
      if (total > 0 && done >= total) { courseComplete = true; break; }
    }
    if (!courseComplete) return { issued: false, reason: 'lessons-incomplete' };
    const evaluations = await prisma.practiceEvaluation.findMany({
      where: { session: { userId } },
      include: { session: { include: { scenario: true } } },
      orderBy: { totalScore: 'desc' }, take: 50,
    }).catch(() => []);
    const capstone = evaluations.find((e: any) =>
      e.session?.scenario?.isCapstone
      && (e.state || 'COMPLETED') === 'COMPLETED'
      && e.totalScore >= 12
      && !e.hasUnresolvedCriticalFlag);
    if (!capstone) return { issued: false, reason: 'capstone-not-passed' };
    return autoIssueCertificateIfEarned({
      userId, evaluationId: capstone.id, isCapstone: true,
      totalScore: capstone.totalScore, hasUnresolvedCriticalFlag: false,
    });
  } catch (err) {
    console.error('[DSS auto-certificate course-complete]', err);
    return { issued: false, reason: 'error' };
  }
}
