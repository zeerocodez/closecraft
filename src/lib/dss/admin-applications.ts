/**
 * DSS admin Applications surface (11 Dec 2026).
 *
 * Emmanuel, phone screenshot of /dss/admin/students: "Put the tabs in a
 * hamburger etc. I can't find the new student" — a real Sprint applicant
 * (Mariam Bala) had applied, but no admin page listed applicants.
 *
 * Where applications actually live (audited 11 Dec 2026): every public
 * apply/enquiry path writes a Lead row whose source starts with "DSS":
 *  - /dss/apply server action  -> source "DSS Application Form"
 *    (+ a DssReadinessCheck row keyed by leadId/email)
 *  - POST /api/dss/apply       -> source "DSS 4-Week Sprint Application"
 *    or "DSS Referral (<code>)", plus a duplicate enquiry Lead written by
 *    recordEnquiry ("DSS Direct Website" / "DSS Referral (<code>)")
 *  - POST /api/dss/enquiry     -> recordEnquiry Lead (masterclass/clinic)
 *  - /dss/clinic               -> source "DSS Free Clinic"
 * Affiliate partner applications ("DSS Affiliate Partner Application")
 * are not students and are excluded.
 *
 * So the Applications page reads the same Lead store the apply flow
 * writes — a new applicant appears here the moment they apply. Status
 * rides on Lead.status (NEW / CONTACTED / QUALIFIED / LOST): no schema
 * change, no migration. Duplicate enquiry rows for the same email are
 * folded into one card (the application row wins) so one person is one
 * card, never two.
 *
 * The db client is injected (structural type) so this is unit-testable
 * with an in-memory fake, matching the other DSS services. Every query
 * is failure-isolated: a missing table degrades to an honest
 * "not available yet", never a crashed admin page.
 */

export type ApplicationKind = 'application' | 'masterclass' | 'clinic' | 'enquiry';

export type ApplicationStatus = 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'ACCEPTED' | 'LOST' | 'OTHER';

export type ApplicationRow = {
  leadId: string;
  name: string;
  email: string;
  phone: string | null;
  kind: ApplicationKind;
  kindLabel: string;
  programme: string;
  route: string | null;
  appliedAt: string; // ISO
  status: ApplicationStatus;
  statusLabel: string;
  needsAction: boolean;
  contactRoute: string | null;
  goal: string | null;
  experience: string | null;
  timezone: string | null;
  sponsorship: string | null;
  referral: string | null;
  message: string | null;
  readiness: {
    result: string;
    resultLabel: string;
    supportFlags: string[];
    sponsoredInterest: boolean;
  } | null;
  duplicateCount: number;
  /** True when only a readiness check exists (no Lead row was written). */
  readinessOnly: boolean;
};

const KIND_LABELS: Record<ApplicationKind, string> = {
  application: 'Application',
  masterclass: 'Free masterclass',
  clinic: 'Free clinic',
  enquiry: 'Enquiry',
};

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  NEW: 'New — needs review',
  CONTACTED: 'Contacted',
  QUALIFIED: 'Approved — next: enrolment',
  ACCEPTED: 'Accepted — enrolled',
  LOST: 'Declined',
  OTHER: 'In progress',
};

/** Plain-language readiness labels for the stored result codes. */
export function readinessLabel(result: string): string {
  switch (result) {
    case 'READY':
      return 'Ready to start';
    case 'READY_WITH_SUPPORT':
      return 'Ready, with support';
    case 'NOT_YET':
      return 'Not yet ready';
    default:
      return result;
  }
}

/**
 * Classify a Lead row. Returns null for rows that are not DSS student
 * applications/enquiries (other tenants' CRM leads, affiliate partners).
 */
export function classifyDssLead(lead: {
  source?: string | null;
  message?: string | null;
}): ApplicationKind | null {
  const source = (lead.source || '').trim();
  if (!source.startsWith('DSS')) return null;
  if (source.includes('Affiliate Partner')) return null;
  const message = lead.message || '';
  if (message.includes('Free Masterclass') || source.includes('Masterclass')) return 'masterclass';
  if (source.includes('Free Clinic')) return 'clinic';
  if (
    source.includes('Application') ||
    source.startsWith('DSS Referral') ||
    source === 'DSS Direct Website'
  ) {
    return 'application';
  }
  return 'enquiry';
}

function parseCustomData(raw: unknown): Record<string, any> {
  if (!raw) return {};
  if (typeof raw === 'object') return raw as Record<string, any>;
  try {
    const parsed = JSON.parse(String(raw));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function programmeFor(kind: ApplicationKind, custom: Record<string, any>, message: string | null): string {
  if (kind === 'masterclass') return 'Free masterclass';
  if (kind === 'clinic') return 'Free clinic';
  if (typeof custom.programme === 'string' && custom.programme) return custom.programme;
  if (message && message.includes('Flagship')) return 'DSS Four-Week Remote Sales Sprint';
  return 'Digital Sales School';
}

function normaliseStatus(status: string | null | undefined): ApplicationStatus {
  switch ((status || '').toUpperCase()) {
    case 'NEW':
      return 'NEW';
    case 'CONTACTED':
      return 'CONTACTED';
    case 'WON':
      return 'ACCEPTED';
    case 'QUALIFIED':
    case 'PROPOSAL_SENT':
      return 'QUALIFIED';
    case 'LOST':
      return 'LOST';
    default:
      return 'OTHER';
  }
}

/**
 * Shape raw Lead rows (+ readiness rows) into one card per person.
 * Duplicates (same email — the apply API writes an application Lead and
 * an enquiry Lead) fold into the richest row: application kind first,
 * then a row carrying qualification data, then the newest.
 */
export function shapeApplications(leads: any[], readinessRows: any[] = []): ApplicationRow[] {
  const readinessByLead = new Map<string, any>();
  const readinessByEmail = new Map<string, any>();
  for (const r of readinessRows) {
    if (r?.leadId) readinessByLead.set(r.leadId, r);
    const email = String(r?.email || '').toLowerCase().trim();
    if (email && !readinessByEmail.has(email)) readinessByEmail.set(email, r);
  }

  type Candidate = { lead: any; kind: ApplicationKind; rank: number };
  const byEmail = new Map<string, Candidate[]>();
  for (const lead of leads) {
    const kind = classifyDssLead(lead);
    if (!kind) continue;
    const email = String(lead.email || '').toLowerCase().trim();
    if (!email) continue;
    const custom = parseCustomData(lead.qualificationData?.customData);
    const rank =
      (kind === 'application' ? 4 : 0) +
      (lead.qualificationData ? 2 : 0) +
      (Object.keys(custom).length > 0 ? 1 : 0);
    const list = byEmail.get(email) || [];
    list.push({ lead, kind, rank });
    byEmail.set(email, list);
  }

  const rows: ApplicationRow[] = [];
  for (const [email, candidates] of byEmail) {
    candidates.sort((a, b) => {
      if (b.rank !== a.rank) return b.rank - a.rank;
      return new Date(b.lead.createdAt).getTime() - new Date(a.lead.createdAt).getTime();
    });
    const { lead, kind } = candidates[0];
    const custom = parseCustomData(lead.qualificationData?.customData);
    const status = normaliseStatus(lead.status);
    const readinessRow = readinessByLead.get(lead.id) || readinessByEmail.get(email) || null;
    let supportFlags: string[] = [];
    if (readinessRow?.supportFlags) {
      try {
        const parsed = JSON.parse(readinessRow.supportFlags);
        if (Array.isArray(parsed)) supportFlags = parsed.map(String);
      } catch {
        supportFlags = [];
      }
    }
    rows.push({
      leadId: lead.id,
      name: lead.name || 'Unnamed applicant',
      email: lead.email,
      phone: lead.phone || candidates.find((c) => c.lead.phone)?.lead.phone || null,
      kind,
      kindLabel: KIND_LABELS[kind],
      programme: programmeFor(kind, custom, lead.message),
      route: custom.route || custom.preferredRoute || null,
      appliedAt: new Date(lead.createdAt).toISOString(),
      status,
      statusLabel: APPLICATION_STATUS_LABELS[status],
      needsAction: status === 'NEW',
      contactRoute: custom.contactRoute || null,
      goal: lead.qualificationData?.need || custom.goal || null,
      experience: custom.salesExperience || null,
      timezone: custom.timezone || null,
      sponsorship: custom.companySponsorship || lead.qualificationData?.authority || null,
      referral: custom.referral || null,
      message: lead.message || null,
      readiness: readinessRow
        ? {
            result: readinessRow.result,
            resultLabel: readinessLabel(readinessRow.result),
            supportFlags,
            sponsoredInterest: Boolean(readinessRow.sponsoredInterest),
          }
        : null,
      duplicateCount: candidates.length - 1,
      readinessOnly: false,
    });
  }

  // Union: a readiness check with no matching Lead (the lead write
  // failed, or an older path recorded only the check) still surfaces
  // the person by name — nobody who applied is invisible.
  const seenEmails = new Set(rows.map((r) => r.email.toLowerCase().trim()));
  for (const r of readinessRows) {
    const email = String(r?.email || '').toLowerCase().trim();
    if (!email || seenEmails.has(email)) continue;
    seenEmails.add(email);
    let flags: string[] = [];
    try {
      const parsed = JSON.parse(r.supportFlags || '[]');
      if (Array.isArray(parsed)) flags = parsed.map(String);
    } catch { flags = []; }
    rows.push({
      leadId: `readiness:${r.id}`,
      name: r.name || 'Unnamed applicant',
      email: r.email,
      phone: null,
      kind: 'application',
      kindLabel: KIND_LABELS.application,
      programme: 'Digital Sales School',
      route: null,
      appliedAt: new Date(r.createdAt).toISOString(),
      status: 'NEW',
      statusLabel: APPLICATION_STATUS_LABELS.NEW,
      needsAction: true,
      contactRoute: 'Email',
      goal: null,
      experience: null,
      timezone: null,
      sponsorship: null,
      referral: null,
      message: null,
      readiness: {
        result: r.result,
        resultLabel: readinessLabel(r.result),
        supportFlags: flags,
        sponsoredInterest: Boolean(r.sponsoredInterest),
      },
      duplicateCount: 0,
      readinessOnly: true,
    });
  }

  // Newest first, but people still waiting on us float above handled ones
  // of a similar age only by date — keep it simple and honest: date order,
  // with NEW first within the same day is over-engineering. Date desc.
  rows.sort((a, b) => new Date(b.appliedAt).getTime() - new Date(a.appliedAt).getTime());
  return rows;
}

export type WaitingPerson = {
  name: string;
  email: string;
  phone: string | null;
  kindLabel: string;
  programme: string;
  appliedAt: string;
  readinessLabel: string | null;
};

export type ApplicationsDb = {
  lead: { findMany: (a: any) => Promise<any[]>; count: (a: any) => Promise<number> };
  dssReadinessCheck?: { findMany: (a: any) => Promise<any[]> };
};

/**
 * Lead scope for the school: the DSS source namespace, NOT the org stamp.
 *
 * Root cause of Mariam Bala's invisibility (11 Dec 2026, second time):
 * every public apply/enquiry path stamped the lead with
 * `db.organization.findFirst()` — an unordered "first organisation in
 * the table" guess — while the admin session carries the operator's
 * membership org (auth even prefers the 'apex-demo' org). In
 * production those are different organisations, so scoping reads by
 * session org (or null) excluded every real applicant while the query
 * itself succeeded — an honest-looking empty list.
 *
 * DSS-source leads are only ever written by the school's own public
 * paths (apply, enquiry, clinic, masterclass, referral); tenant CRM
 * leads never carry these sources. The Emails admin page and the
 * follow-up sequence already read this namespace unscoped by org for
 * the same reason. Write paths now stamp the deterministic DSS home
 * org (Sprint course owner), but legacy rows keep their arbitrary
 * stamp, so reads must not filter on it. The organisationId parameter
 * is retained for call-site compatibility and future tightening once
 * legacy rows are backfilled.
 */
export function dssLeadScope(_organizationId?: string) {
  return {
    source: { startsWith: 'DSS' },
  };
}

export type ApplicationsResult = {
  applications: ApplicationRow[];
  newCount: number;
  unavailable: boolean;
};

export async function listDssApplications(
  db: ApplicationsDb,
  organizationId: string,
): Promise<ApplicationsResult> {
  let leads: any[];
  try {
    leads = await db.lead.findMany({
      where: dssLeadScope(organizationId),
      orderBy: { createdAt: 'desc' },
      take: 300,
      include: { qualificationData: true },
    });
  } catch (err) {
    console.error('[dss-admin-applications] lead list unavailable:', err);
    return { applications: [], newCount: 0, unavailable: true };
  }

  // Readiness is a bonus column: if its table is not migrated yet the
  // list still renders, just without readiness results.
  let readinessRows: any[] = [];
  try {
    if (db.dssReadinessCheck) {
      // Readiness rows carry the same unreliable findFirst org stamp
      // as the leads (see dssLeadScope) — they only exist for DSS
      // applicants, so read them unscoped by org.
      readinessRows = await db.dssReadinessCheck.findMany({
        where: {},
        orderBy: { createdAt: 'desc' },
        take: 300,
      });
    }
  } catch (err) {
    console.error('[dss-admin-applications] readiness unavailable:', err);
    readinessRows = [];
  }

  const applications = shapeApplications(leads, readinessRows);
  return {
    applications,
    newCount: applications.filter((a) => a.needsAction).length,
    unavailable: false,
  };
}

/** Count of applicants still waiting (NEW), deduped by person. Guarded. */
export async function countNewDssApplications(
  db: ApplicationsDb,
  organizationId: string,
): Promise<number | null> {
  try {
    const leads = await db.lead.findMany({
      where: { ...dssLeadScope(organizationId), status: 'NEW' },
      select: { id: true, email: true, source: true, message: true, status: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: 300,
    });
    return shapeApplications(leads).filter((a) => a.needsAction).length;
  } catch (err) {
    console.error('[dss-admin-applications] new count unavailable:', err);
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Actions                                                             */
/* ------------------------------------------------------------------ */

export type ApplicationAction = 'contacted' | 'approve' | 'decline' | 'reopen';

export const APPLICATION_ACTION_STATUS: Record<ApplicationAction, string> = {
  contacted: 'CONTACTED',
  approve: 'QUALIFIED',
  decline: 'LOST',
  reopen: 'NEW',
};

export const APPLICATION_ACTION_MESSAGES: Record<ApplicationAction, string> = {
  contacted: 'Marked as contacted. Next: agree the start date and payment, then enrol them.',
  approve: 'Approved. Next: send the payment link, or grant access from Students once they have an account.',
  decline: 'Declined kindly and taken off the waiting list. You can reopen this any time.',
  reopen: 'Back on the waiting list as new.',
};

export function isApplicationAction(value: unknown): value is ApplicationAction {
  return value === 'contacted' || value === 'approve' || value === 'decline' || value === 'reopen';
}
