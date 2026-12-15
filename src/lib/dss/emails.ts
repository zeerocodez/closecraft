/**
 * DSS email sender wiring (productization, 11 Dec 2026).
 * Every send goes through sendTransactionalEmailEvent (dedup +
 * TransactionalEmailLog = admin sent/failed visibility) and is
 * best-effort: email failure never breaks payment, enrolment,
 * feedback, certification or placement.
 */
import { sendTransactionalEmailEvent } from '@/lib/email/service';
import { emailOptOutToken, isEmailOptedOut } from './account-claim';

export const dssBaseUrl = () =>
  process.env.NEXT_PUBLIC_APP_URL || 'https://www.closecrafthq.com';

const firstName = (name?: string | null) => (name || '').trim().split(' ')[0] || 'there';

async function send(opts: Parameters<typeof sendTransactionalEmailEvent>[0]) {
  try {
    return await sendTransactionalEmailEvent(opts);
  } catch (err) {
    console.error(`[DSS email ${opts.templateId} failed]`, err);
    return null;
  }
}

export async function sendClaimWelcomeEmail(input: {
  email: string; name?: string | null; programmeName: string; claimToken: string; reference: string;
}) {
  return send({
    templateId: 'DSS-12',
    recipientEmail: input.email,
    recipientName: input.name || '',
    data: {
      first_name: firstName(input.name),
      programme_name: input.programmeName,
      claim_url: `${dssBaseUrl()}/dss/claim?token=${encodeURIComponent(input.claimToken)}`,
    },
    deduplicationKey: `dss-claim-${input.reference}`,
    sourceEvent: 'DSS_CHECKOUT_ACCOUNT_CREATED',
  });
}

export async function sendPlacementEmail(db: any, input: {
  email: string; name?: string | null; programmeName: string;
  placement: { placed: boolean; cohortId?: string; podId?: string } | null | undefined;
  reference: string;
}) {
  if (!input.placement?.placed || !input.placement.cohortId) return null;
  let cohortName = 'your DSS cohort';
  let podName: string | undefined;
  let coachName: string | undefined;
  try {
    const cohort = await db.cohort.findUnique({ where: { id: input.placement.cohortId } });
    if (cohort?.name) cohortName = cohort.name;
    if (input.placement.podId && db.dssPod) {
      const pod = await db.dssPod.findUnique({ where: { id: input.placement.podId } });
      podName = pod?.name || undefined;
      coachName = pod?.coachName || undefined;
    }
  } catch { /* names are decoration; the email still helps */ }
  return send({
    templateId: 'DSS-13',
    recipientEmail: input.email,
    recipientName: input.name || '',
    data: {
      first_name: firstName(input.name),
      programme_name: input.programmeName,
      cohort_name: cohortName,
      pod_name: podName,
      coach_name: coachName,
      dashboard_url: `${dssBaseUrl()}/dss/dashboard`,
    },
    deduplicationKey: `dss-placement-${input.reference}`,
    sourceEvent: 'DSS_COHORT_PLACED',
  });
}

export async function sendFeedbackReadyEmail(input: {
  email: string; name?: string | null; sessionId: string;
}) {
  return send({
    templateId: 'DSS-07',
    recipientEmail: input.email,
    recipientName: input.name || '',
    data: {
      first_name: firstName(input.name),
      assignment_title: 'your practice chat',
      feedback_url: `${dssBaseUrl()}/dss/dashboard`,
    },
    deduplicationKey: `dss-feedback-${input.sessionId}`,
    sourceEvent: 'DSS_COACH_FEEDBACK',
  });
}

export async function sendCertificateEmail(input: {
  email: string; name?: string | null; programmeName: string; credentialId: string;
}) {
  return send({
    templateId: 'DSS-09',
    recipientEmail: input.email,
    recipientName: input.name || '',
    data: {
      first_name: firstName(input.name),
      programme_name: input.programmeName,
      certificate_url: `${dssBaseUrl()}/dss/certificates`,
    },
    deduplicationKey: `dss-certificate-${input.credentialId}`,
    sourceEvent: 'DSS_CERTIFICATE_ISSUED',
  });
}

export async function sendPlacementMatchEmail(input: {
  email: string; name?: string | null; employerName: string; roleTitle?: string | null; placementId: string;
}) {
  return send({
    templateId: 'DSS-16',
    recipientEmail: input.email,
    recipientName: input.name || '',
    data: {
      first_name: firstName(input.name),
      employer_name: input.employerName,
      role_title: input.roleTitle || undefined,
      placement_url: `${dssBaseUrl()}/dss/placement`,
    },
    deduplicationKey: `dss-placement-match-${input.placementId}`,
    sourceEvent: 'DSS_PLACEMENT_MATCH',
  });
}

export async function sendNudgeEmail(db: any, input: {
  email: string; name?: string | null; nextLessonTitle?: string | null; dedupKey: string;
}) {
  if (await isEmailOptedOut(db, input.email)) return null;
  return send({
    templateId: 'DSS-14',
    recipientEmail: input.email,
    recipientName: input.name || '',
    data: {
      first_name: firstName(input.name),
      next_lesson_title: input.nextLessonTitle || undefined,
      dashboard_url: `${dssBaseUrl()}/dss/dashboard`,
      unsubscribe_url: `${dssBaseUrl()}/api/dss/email-optout?email=${encodeURIComponent(input.email)}&token=${emailOptOutToken(input.email)}`,
    },
    deduplicationKey: input.dedupKey,
    sourceEvent: 'DSS_INACTIVITY_NUDGE',
  });
}

/* External purchase claims (Nestuge/Selar, 15 Dec 2026). */
export async function sendExternalClaimReceivedEmail(input: {
  email: string; name?: string | null; programmeName: string; providerName: string; orderReference: string; claimId: string;
}) {
  return send({
    templateId: 'DSS-35',
    recipientEmail: input.email,
    recipientName: input.name || '',
    data: {
      first_name: firstName(input.name),
      programme_name: input.programmeName,
      provider_name: input.providerName,
      order_reference: input.orderReference,
      help_url: `${dssBaseUrl()}/dss/help`,
    },
    deduplicationKey: `dss-external-claim-received-${input.claimId}`,
    sourceEvent: 'DSS_EXTERNAL_CLAIM_SUBMITTED',
  });
}

export async function sendExternalClaimAdminAlert(input: {
  programmeName: string; providerName: string; orderReference: string; buyerEmail: string; claimId: string;
}) {
  const adminEmail = process.env.OPERATOR_ALERT_EMAIL || process.env.ADMIN_ALERT_EMAIL || 'zeerocodes@gmail.com';
  return send({
    templateId: 'DSS-38',
    recipientEmail: adminEmail,
    recipientName: 'Emmanuel',
    data: {
      first_name: 'Emmanuel',
      programme_name: input.programmeName,
      provider_name: input.providerName,
      order_reference: input.orderReference,
      buyer_email: input.buyerEmail,
      admin_url: `${dssBaseUrl()}/dss/admin/claims`,
    },
    deduplicationKey: `dss-external-claim-admin-${input.claimId}`,
    sourceEvent: 'DSS_EXTERNAL_CLAIM_SUBMITTED',
  });
}

export async function sendExternalClaimApprovedEmail(input: {
  email: string; name?: string | null; programmeName: string; providerName: string;
  claimToken: string | null; claimId: string; alreadyEnrolled?: boolean;
}) {
  return send({
    templateId: 'DSS-36',
    recipientEmail: input.email,
    recipientName: input.name || '',
    data: {
      first_name: firstName(input.name),
      programme_name: input.programmeName,
      provider_name: input.providerName,
      claim_url: input.claimToken
        ? `${dssBaseUrl()}/dss/claim?token=${encodeURIComponent(input.claimToken)}`
        : `${dssBaseUrl()}/login`,
      already_enrolled: Boolean(input.alreadyEnrolled),
    },
    deduplicationKey: `dss-external-claim-approved-${input.claimId}`,
    sourceEvent: 'DSS_EXTERNAL_CLAIM_APPROVED',
  });
}

export async function sendExternalClaimRejectedEmail(input: {
  email: string; name?: string | null; programmeName: string; providerName: string;
  reason: string; claimId: string; reviewedAt?: Date | null;
}) {
  return send({
    templateId: 'DSS-37',
    recipientEmail: input.email,
    recipientName: input.name || '',
    data: {
      first_name: firstName(input.name),
      programme_name: input.programmeName,
      provider_name: input.providerName,
      reason: input.reason,
      claim_url: `${dssBaseUrl()}/dss/claim?provider=${input.providerName.toLowerCase()}`,
    },
    // Include review time so a re-rejection after re-submission sends again.
    deduplicationKey: `dss-external-claim-rejected-${input.claimId}-${input.reviewedAt ? new Date(input.reviewedAt).getTime() : '1'}`,
    sourceEvent: 'DSS_EXTERNAL_CLAIM_REJECTED',
  });
}
