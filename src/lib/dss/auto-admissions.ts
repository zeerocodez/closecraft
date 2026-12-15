/**
 * Automatic DSS admissions (Emmanuel, 11 Dec 2026: "Shouldn't the
 * flow be automatic? I shouldn't have to manually verify all
 * application").
 *
 * Digital-product principle: the system runs, Emmanuel handles
 * exceptions. Pipeline:
 *   Apply → instant confirmation (DSS-01, existing)
 *         → readiness check (in the apply form; if not taken, an
 *           automated invite DSS-29 + the follow-up sequence)
 *   READY / READY_WITH_SUPPORT → auto-accept: claim-flow account,
 *           enrolment into cohort/pod, welcome email. Scholarship
 *           drive open with seats → auto-award 50% (full/pay/saved
 *           email, honest seat decrement, checkout applies the
 *           half). Seats full/closed → auto-accept at published
 *           tuition with an honest scholarship-waitlist email.
 *   NOT_YET → never a rejection: supportive email (DSS-28) with the
 *           Starter/masterclass path + re-check invite, and the
 *           person lands in Emmanuel's exception queue.
 *   Exceptions only: NOT_YET, disposable-email flags, sponsored
 *           full-seat requests, scholarship-seat overrides. Manual
 *           accept/scholarship/decline buttons remain as override.
 *
 * Guards: same-email dedupe (accept + award are idempotent),
 * disposable domains flagged to exceptions (never auto-blocked on
 * that evidence alone), payment amount verification untouched.
 * Settings (auto-accept / auto-scholarship / readiness threshold)
 * default ON; stored on PlatformSettings, failure-isolated so a
 * pre-migration database still runs the pipeline on defaults.
 */

import { listDssApplications, type ApplicationRow } from './admin-applications';
import { programmeForApplicant, PROGRAMME_LABELS, type AcceptProgramme } from './admin-accept-shared';
import { scholarshipPriceFor } from './scholarship';

export type AdmissionsSettings = {
  autoAccept: boolean;
  autoScholarship: boolean;
  /** Minimum readiness result that auto-accepts. */
  readinessThreshold: 'READY' | 'READY_WITH_SUPPORT';
};

export const DEFAULT_ADMISSIONS_SETTINGS: AdmissionsSettings = {
  autoAccept: true,
  autoScholarship: true,
  readinessThreshold: 'READY_WITH_SUPPORT',
};

export async function getAdmissionsSettings(db: any): Promise<AdmissionsSettings> {
  try {
    const row = await db.platformSettings.findUnique({
      where: { id: 'singleton' },
      select: { dssAutoAccept: true, dssAutoScholarship: true, dssReadinessThreshold: true },
    });
    if (!row) return { ...DEFAULT_ADMISSIONS_SETTINGS };
    return {
      autoAccept: row.dssAutoAccept !== false,
      autoScholarship: row.dssAutoScholarship !== false,
      readinessThreshold: row.dssReadinessThreshold === 'READY' ? 'READY' : 'READY_WITH_SUPPORT',
    };
  } catch {
    return { ...DEFAULT_ADMISSIONS_SETTINGS };
  }
}

export async function saveAdmissionsSettings(
  db: any,
  settings: AdmissionsSettings,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await db.platformSettings.upsert({
      where: { id: 'singleton' },
      create: {
        id: 'singleton',
        dssAutoAccept: settings.autoAccept,
        dssAutoScholarship: settings.autoScholarship,
        dssReadinessThreshold: settings.readinessThreshold,
      },
      update: {
        dssAutoAccept: settings.autoAccept,
        dssAutoScholarship: settings.autoScholarship,
        dssReadinessThreshold: settings.readinessThreshold,
      },
    });
    return { ok: true };
  } catch (err) {
    console.error('[dss-auto-admissions] settings save failed:', err);
    return {
      ok: false,
      error: 'Settings could not save yet — the admissions settings columns may not be in the database. Run the SQL Zeero sent, then try again. The pipeline keeps running on defaults meanwhile.',
    };
  }
}

/* ---------------- Fraud / duplicate guards ---------------- */

const DISPOSABLE_DOMAINS = new Set([
  'mailinator.com', 'guerrillamail.com', 'guerrillamail.net', '10minutemail.com',
  'tempmail.com', 'temp-mail.org', 'throwawaymail.com', 'yopmail.com',
  'sharklasers.com', 'getnada.com', 'dispostable.com', 'maildrop.cc',
  'fakeinbox.com', 'trashmail.com', 'mintemail.com', 'mohmal.com',
]);

export function isDisposableEmail(email: string): boolean {
  const domain = String(email || '').toLowerCase().trim().split('@')[1] || '';
  return DISPOSABLE_DOMAINS.has(domain);
}

/* ---------------- Decision (pure) ---------------- */

export type AdmissionDecision =
  | 'AUTO_ACCEPT'
  | 'INVITE_READINESS'
  | 'NOT_YET_SUPPORT'
  | 'EXCEPTION_DISPOSABLE'
  | 'EXCEPTION_SPONSORED'
  | 'EXCEPTION_BELOW_THRESHOLD'
  | 'DISABLED';

export function decideAdmission(input: {
  email: string;
  readinessResult: string | null;
  sponsoredInterest?: boolean;
  settings: AdmissionsSettings;
}): AdmissionDecision {
  if (!input.settings.autoAccept) return 'DISABLED';
  if (isDisposableEmail(input.email)) return 'EXCEPTION_DISPOSABLE';
  if (input.sponsoredInterest) return 'EXCEPTION_SPONSORED';
  if (!input.readinessResult) return 'INVITE_READINESS';
  if (input.readinessResult === 'NOT_YET') return 'NOT_YET_SUPPORT';
  if (input.readinessResult === 'READY') return 'AUTO_ACCEPT';
  if (input.readinessResult === 'READY_WITH_SUPPORT') {
    return input.settings.readinessThreshold === 'READY'
      ? 'EXCEPTION_BELOW_THRESHOLD'
      : 'AUTO_ACCEPT';
  }
  return 'INVITE_READINESS';
}

export const productSlugForProgramme = (programme: AcceptProgramme) =>
  programme === 'SPRINT' ? 'dss-career-sprint' : 'dss-both-routes';

/* ---------------- Pipeline ---------------- */

export type AdmissionDeps = {
  accept: (db: any, input: any) => Promise<any>;
  award: (db: any, input: any) => Promise<any>;
  sendEmail: (opts: any) => Promise<any>;
};

async function defaultDeps(): Promise<AdmissionDeps> {
  const [{ acceptApplication }, { awardScholarship }, { sendTransactionalEmailEvent }] =
    await Promise.all([
      import('./admin-accept'),
      import('./scholarship'),
      import('@/lib/email/service'),
    ]);
  return {
    accept: acceptApplication as any,
    award: awardScholarship as any,
    sendEmail: sendTransactionalEmailEvent as any,
  };
}

const baseUrl = () => process.env.NEXT_PUBLIC_APP_URL || 'https://www.closecrafthq.com';
const firstName = (name?: string | null) => (name || '').trim().split(' ')[0] || 'there';

async function audit(db: any, input: {
  organizationId: string; leadId: string; action: string; reason: string; metadata?: any;
}) {
  try {
    await db.auditLog.create({
      data: {
        organizationId: input.organizationId,
        actorId: 'dss-auto-admissions',
        actorType: 'SYSTEM',
        actorRole: 'SYSTEM',
        action: input.action,
        resourceType: 'Lead',
        resourceId: input.leadId,
        reason: input.reason,
        leadId: input.leadId,
        metadata: input.metadata ? JSON.stringify(input.metadata) : null,
      },
    });
  } catch (err) {
    console.error('[dss-auto-admissions] audit failed:', err);
  }
}

async function alreadyAudited(db: any, leadId: string, action: string): Promise<boolean> {
  try {
    const row = await db.auditLog.findFirst({ where: { leadId, action } });
    return Boolean(row);
  } catch {
    return false;
  }
}

export type AdmissionOutcome = {
  outcome: AdmissionDecision | 'ACCEPTED_SCHOLARSHIP' | 'ACCEPTED_STANDARD' | 'ALREADY_ACCEPTED' | 'FAILED';
  message: string;
  scholarship?: boolean;
};

export async function processApplicant(
  db: any,
  input: {
    lead: { id: string; name: string; email: string };
    organizationId: string;
    programme?: AcceptProgramme;
    readinessResult: string | null;
    sponsoredInterest?: boolean;
    settings?: AdmissionsSettings;
  },
  depsOverride?: AdmissionDeps,
): Promise<AdmissionOutcome> {
  const settings = input.settings || (await getAdmissionsSettings(db));
  const programme = input.programme || 'SPRINT';
  const decision = decideAdmission({
    email: input.lead.email,
    readinessResult: input.readinessResult,
    sponsoredInterest: input.sponsoredInterest,
    settings,
  });

  if (decision === 'DISABLED') {
    return { outcome: 'DISABLED', message: 'Auto-accept is off — applicant waits for manual review.' };
  }

  const deps = depsOverride || (await defaultDeps());
  const send = async (opts: any) => {
    try { return await deps.sendEmail(opts); }
    catch (err) { console.error('[dss-auto-admissions] email failed:', err); return null; }
  };

  if (decision === 'EXCEPTION_DISPOSABLE' || decision === 'EXCEPTION_SPONSORED' || decision === 'EXCEPTION_BELOW_THRESHOLD') {
    const reason =
      decision === 'EXCEPTION_DISPOSABLE'
        ? 'Disposable email domain — flagged for Emmanuel, not auto-blocked.'
        : decision === 'EXCEPTION_SPONSORED'
          ? 'Sponsored full-seat request — manual decision.'
          : 'Readiness below the auto-accept threshold — manual decision.';
    if (!(await alreadyAudited(db, input.lead.id, 'DSS_AUTO_EXCEPTION'))) {
      await audit(db, { organizationId: input.organizationId, leadId: input.lead.id, action: 'DSS_AUTO_EXCEPTION', reason, metadata: { decision, email: input.lead.email } });
    }
    return { outcome: decision, message: reason };
  }

  if (decision === 'INVITE_READINESS') {
    if (await alreadyAudited(db, input.lead.id, 'DSS_AUTO_READINESS_INVITED')) {
      return { outcome: 'INVITE_READINESS', message: 'Readiness invite already sent — follow-up sequence keeps nudging.' };
    }
    await send({
      templateId: 'DSS-29',
      recipientEmail: input.lead.email,
      recipientName: input.lead.name,
      data: { first_name: firstName(input.lead.name), apply_url: `${baseUrl()}/dss/apply` },
      deduplicationKey: `dss-readiness-invite-${input.lead.id}`,
      sourceEvent: 'DSS_AUTO_READINESS_INVITE',
      organizationId: input.organizationId,
    });
    await audit(db, {
      organizationId: input.organizationId, leadId: input.lead.id,
      action: 'DSS_AUTO_READINESS_INVITED',
      reason: 'Application received without readiness check — invite sent automatically.',
      metadata: { email: input.lead.email },
    });
    return { outcome: 'INVITE_READINESS', message: 'Readiness invite sent automatically.' };
  }

  if (decision === 'NOT_YET_SUPPORT') {
    if (!(await alreadyAudited(db, input.lead.id, 'DSS_AUTO_NOT_YET'))) {
      await send({
        templateId: 'DSS-28',
        recipientEmail: input.lead.email,
        recipientName: input.lead.name,
        data: {
          first_name: firstName(input.lead.name),
          cta_url: `${baseUrl()}/dss/masterclass`,
          apply_url: `${baseUrl()}/dss/apply`,
        },
        deduplicationKey: `dss-not-yet-${input.lead.id}`,
        sourceEvent: 'DSS_AUTO_NOT_YET',
        organizationId: input.organizationId,
      });
      await audit(db, {
        organizationId: input.organizationId, leadId: input.lead.id,
        action: 'DSS_AUTO_NOT_YET',
        reason: 'Readiness NOT_YET — supportive path emailed, exception queue for Emmanuel. No rejection.',
        metadata: { email: input.lead.email },
      });
    }
    return { outcome: 'NOT_YET_SUPPORT', message: 'Supportive next-step email sent; in exception queue.' };
  }

  // AUTO_ACCEPT: scholarship first (seat honesty), then enrolment.
  const productSlug = productSlugForProgramme(programme);
  const price = scholarshipPriceFor(productSlug);
  let scholarship = false;
  let scholarshipNote = '';
  if (settings.autoScholarship) {
    const award = await deps.award(db, {
      learnerEmail: input.lead.email,
      learnerName: input.lead.name,
      productSlug,
      decidedBy: 'dss-auto-admissions',
    }).catch((err: unknown) => ({ ok: false, error: String(err) }));
    if (award?.ok) {
      scholarship = true;
    } else {
      scholarshipNote = award?.error || 'Scholarship drive closed or full.';
    }
  } else {
    scholarshipNote = 'Auto-scholarship is off.';
  }

  const result = await deps.accept(db, {
    lead: input.lead,
    organizationId: input.organizationId,
    actorUserId: 'dss-auto-admissions',
    actorRole: 'SYSTEM',
    actorType: 'SYSTEM',
    programme,
    mode: scholarship ? 'scholarship-50' : 'standard',
    reason: scholarship
      ? 'Auto-accepted with first-cohort scholarship, locked rate (readiness passed)'
      : 'Auto-accepted (readiness passed)',
  }).catch((err: unknown) => ({ ok: false, message: String(err) }));

  if (!result?.ok) {
    await audit(db, {
      organizationId: input.organizationId, leadId: input.lead.id,
      action: 'DSS_AUTO_EXCEPTION',
      reason: `Auto-accept failed: ${result?.message || 'unknown'} — manual decision.`,
      metadata: { email: input.lead.email, scholarship },
    });
    return { outcome: 'FAILED', message: result?.message || 'Auto-accept failed; in exception queue.' };
  }
  if (result.alreadyAccepted) {
    return { outcome: 'ALREADY_ACCEPTED', message: result.message, scholarship };
  }

  const claimUrl = result.accountCreated && result.claimToken
    ? `${baseUrl()}/dss/claim?token=${encodeURIComponent(result.claimToken)}`
    : null;
  await send({
    templateId: scholarship ? 'DSS-26' : 'DSS-27',
    recipientEmail: input.lead.email,
    recipientName: input.lead.name,
    data: {
      first_name: firstName(input.lead.name),
      programme_name: PROGRAMME_LABELS[programme],
      cohort_name: result.cohortName || 'your DSS cohort',
      price_line: price?.line || '',
      full_tuition: price ? `₦${price.fullTuitionNGN.toLocaleString('en-NG')}` : '',
      claim_line: claimUrl
        ? 'Your student account is ready — set your password with the button below (link works once, expires in 7 days), then complete payment at checkout with this same email and your scholarship half applies automatically.'
        : 'Sign in with this email, then complete payment at checkout — use this same email so your place and any scholarship apply automatically.',
      cta_url: claimUrl || `${baseUrl()}/dss/dashboard`,
    },
    deduplicationKey: `dss-auto-accept-${input.lead.id}`,
    sourceEvent: scholarship ? 'DSS_AUTO_ACCEPTED_SCHOLARSHIP' : 'DSS_AUTO_ACCEPTED',
    organizationId: input.organizationId,
  });
  await audit(db, {
    organizationId: input.organizationId, leadId: input.lead.id,
    action: scholarship ? 'DSS_AUTO_ACCEPTED_SCHOLARSHIP' : 'DSS_AUTO_ACCEPTED',
    reason: scholarship
      ? `Auto-accepted with first-cohort scholarship (locked rate). ${price?.line || ''}`
      : `Auto-accepted at published tuition. ${scholarshipNote} Scholarship waitlist noted.`,
    metadata: { email: input.lead.email, programme, scholarship, cohortId: result.cohortId, podId: result.podId },
  });
  return {
    outcome: scholarship ? 'ACCEPTED_SCHOLARSHIP' : 'ACCEPTED_STANDARD',
    message: result.message,
    scholarship,
  };
}

/* ---------------- Sweep: existing waiting applicants ---------------- */

export async function sweepWaitingApplicants(
  db: any,
  organizationId: string,
  depsOverride?: AdmissionDeps,
): Promise<{ processed: number; outcomes: Record<string, number> }> {
  const settings = await getAdmissionsSettings(db);
  const outcomes: Record<string, number> = {};
  if (!settings.autoAccept) return { processed: 0, outcomes };
  const { applications } = await listDssApplications(db, organizationId);
  let processed = 0;
  for (const app of applications) {
    if (app.kind !== 'application' || app.readinessOnly) continue;
    if (app.status !== 'NEW' && app.status !== 'CONTACTED') continue;
    const result = await processApplicant(db, {
      lead: { id: app.leadId, name: app.name, email: app.email },
      organizationId,
      programme: programmeForApplicant(app.route, app.programme),
      readinessResult: app.readiness?.result || null,
      sponsoredInterest: app.readiness?.sponsoredInterest || false,
      settings,
    }, depsOverride).catch((err) => {
      console.error('[dss-auto-admissions] sweep item failed:', err);
      return { outcome: 'FAILED' as const, message: String(err) };
    });
    processed += 1;
    outcomes[result.outcome] = (outcomes[result.outcome] || 0) + 1;
  }
  return { processed, outcomes };
}

/* ---------------- Admin: exceptions + activity ---------------- */

export type AdmissionException = {
  leadId: string; name: string; email: string; reason: string; appliedAt: string;
};

export function admissionExceptions(applications: ApplicationRow[]): AdmissionException[] {
  const out: AdmissionException[] = [];
  for (const app of applications) {
    if (app.kind !== 'application') continue;
    if (app.status !== 'NEW' && app.status !== 'CONTACTED') continue;
    let reason: string | null = null;
    if (app.readiness?.result === 'NOT_YET') reason = 'Readiness: not yet — supportive path sent, your call on next step.';
    else if (app.readiness?.sponsoredInterest) reason = 'Sponsored full-seat request — manual decision.';
    else if (isDisposableEmail(app.email)) reason = 'Disposable email domain — flagged, not blocked.';
    if (reason) out.push({ leadId: app.leadId, name: app.name, email: app.email, reason, appliedAt: app.appliedAt });
  }
  return out;
}

export async function getAutoAdmissionsAdmin(db: any, organizationId: string) {
  const settings = await getAdmissionsSettings(db);
  const { applications, unavailable } = await listDssApplications(db, organizationId);
  let activity: any[] = [];
  try {
    activity = await db.auditLog.findMany({
      where: { action: { startsWith: 'DSS_AUTO' } },
      orderBy: { createdAt: 'desc' },
      take: 30,
      select: { id: true, action: true, reason: true, createdAt: true, leadId: true, metadata: true },
    });
  } catch { activity = []; }
  // Scholarship-seat overrides: auto-accepted at full tuition while
  // wanting a seat — Emmanuel may override manually.
  const seatOverrides = activity
    .filter((a) => a.action === 'DSS_AUTO_ACCEPTED')
    .map((a) => {
      let email = '';
      try { email = JSON.parse(a.metadata || '{}').email || ''; } catch { /* ignore */ }
      return { leadId: a.leadId, email, reason: a.reason, at: a.createdAt };
    });
  return {
    settings,
    unavailable,
    exceptions: admissionExceptions(applications),
    seatOverrides,
    activity: activity.map((a) => ({
      id: a.id, action: a.action, reason: a.reason,
      at: new Date(a.createdAt).toISOString(),
    })),
  };
}
