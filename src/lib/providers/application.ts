/**
 * Service-provider applications for CloseCraft foundation services
 * (29 Dec 2026). Pure validation shared by the public apply route,
 * the admin review route and tests. No database access here.
 *
 * Highest-standards bar: proof/portfolio, references, paid trial,
 * calibration, confidentiality, SLA, rate/availability, tools,
 * conflicts, data handling, no client poaching, probation/QA/removal.
 * Applying never guarantees work, a trial, or payment.
 */

export const PROVIDER_CATEGORIES = [
  { id: 'meta-ads-buyer', label: 'Meta ads buyer' },
  { id: 'creative-design-video', label: 'Creative designer / video editor' },
  { id: 'landing-funnel-builder', label: 'Landing page / funnel builder' },
  { id: 'copywriter', label: 'Copywriter' },
  { id: 'whatsapp-setter', label: 'WhatsApp setter / qualifier' },
  { id: 'closer', label: 'Closer' },
  { id: 'crm-automation', label: 'CRM / automation specialist' },
  { id: 'dss-mentor-coach', label: 'DSS mentor / coach' },
  { id: 'client-success', label: 'Client success' },
  { id: 'qa', label: 'Quality assurance (QA)' },
] as const;

export type ProviderCategoryId = (typeof PROVIDER_CATEGORIES)[number]['id'];

export const PROVIDER_STATUSES = [
  'PENDING', // received, awaiting review
  'SCREENING', // proof/references being checked
  'CALIBRATION', // skills calibration / scored exercise
  'PAID_TRIAL', // paid trial task in progress
  'PROBATION', // approved for limited work under QA
  'APPROVED_BENCH', // vetted bench, eligible for assignments
  'WAITLIST', // qualified, no current slot
  'REJECTED',
  'REMOVED', // was approved/probation, removed for cause
] as const;

export type ProviderStatus = (typeof PROVIDER_STATUSES)[number];

/** Scorecard dimensions, each 0–5. Approval needs total >= 32/40 and no 0. */
export const SCORECARD_DIMENSIONS = [
  'proofQuality',
  'references',
  'calibration',
  'communication',
  'reliabilitySla',
  'confidentialityData',
  'toolsProcess',
  'valuesFit',
] as const;

export const APPROVAL_MIN_TOTAL = 32;

export interface ProviderApplicationInput {
  fullName?: unknown;
  email?: unknown;
  whatsapp?: unknown;
  country?: unknown;
  city?: unknown;
  timezone?: unknown;
  category?: unknown;
  secondaryCategories?: unknown;
  yearsExperience?: unknown;
  portfolioUrl?: unknown;
  proofSummary?: unknown;
  bestResult?: unknown;
  references?: unknown;
  tools?: unknown;
  rateExpectation?: unknown;
  availabilityHoursPerWeek?: unknown;
  startAvailability?: unknown;
  conflicts?: unknown;
  dataHandling?: unknown;
  agreements?: unknown;
  consent?: unknown;
}

export interface CleanProviderApplication {
  fullName: string;
  email: string;
  whatsapp: string;
  country: string;
  city: string | null;
  timezone: string;
  category: string;
  secondaryCategories: string;
  yearsExperience: number;
  portfolioUrl: string;
  proofSummary: string;
  bestResult: string;
  referencesText: string;
  tools: string;
  rateExpectation: string;
  availabilityHoursPerWeek: number;
  startAvailability: string;
  conflicts: string;
  dataHandling: string;
}

const CATEGORY_IDS = new Set<string>(PROVIDER_CATEGORIES.map((c) => c.id));

function str(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

function isHttpUrl(v: string): boolean {
  try {
    const u = new URL(v);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export const REQUIRED_AGREEMENTS = [
  'confidentiality', // keep client data/conversations private
  'noPoaching', // never solicit CloseCraft clients directly
  'dataHandling', // least-privilege, no exporting client lists
  'paidTrial', // understands first step may be a paid trial + calibration
  'probationQa', // probation, QA scorecards, removal for cause
  'honestProof', // portfolio/results are theirs and truthful
] as const;

export function validateProviderApplication(
  input: ProviderApplicationInput,
): { ok: true; value: CleanProviderApplication } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const fullName = str(input.fullName, 120);
  const email = str(input.email, 200).toLowerCase();
  const whatsapp = str(input.whatsapp, 30);
  const country = str(input.country, 80);
  const city = str(input.city, 80) || null;
  const timezone = str(input.timezone, 60);
  const category = str(input.category, 60);
  const secondary = Array.isArray(input.secondaryCategories)
    ? input.secondaryCategories.filter(
        (c): c is string => typeof c === 'string' && CATEGORY_IDS.has(c) && c !== category,
      ).slice(0, 3)
    : [];
  const yearsExperience = Number(input.yearsExperience);
  const portfolioUrl = str(input.portfolioUrl, 500);
  const proofSummary = str(input.proofSummary, 2000);
  const bestResult = str(input.bestResult, 1000);
  const referencesText = str(input.references, 1500);
  const tools = str(input.tools, 800);
  const rateExpectation = str(input.rateExpectation, 300);
  const availabilityHoursPerWeek = Number(input.availabilityHoursPerWeek);
  const startAvailability = str(input.startAvailability, 200);
  const conflicts = str(input.conflicts, 1000);
  const dataHandling = str(input.dataHandling, 1000);

  if (fullName.length < 2) errors.push('Full name is required.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('A valid email is required.');
  if (whatsapp.replace(/\D/g, '').length < 7) errors.push('A valid WhatsApp number (with country code) is required.');
  if (!country) errors.push('Country is required.');
  if (!timezone) errors.push('Timezone is required.');
  if (!CATEGORY_IDS.has(category)) errors.push('Choose a valid service category.');
  if (!Number.isFinite(yearsExperience) || yearsExperience < 0 || yearsExperience > 60)
    errors.push('Years of experience must be between 0 and 60.');
  if (!isHttpUrl(portfolioUrl)) errors.push('A portfolio/proof link (https://…) is required.');
  if (proofSummary.length < 80)
    errors.push('Proof summary is too short — describe real work, scope and outcomes (80+ characters).');
  if (bestResult.length < 30) errors.push('Describe your best measurable result (30+ characters).');
  if (referencesText.length < 20)
    errors.push('Add at least one reference (name, role/company, contact) we may verify.');
  if (tools.length < 10) errors.push('List the tools you work in.');
  if (!rateExpectation) errors.push('State your rate expectation (per hour/project/month, with currency).');
  if (!Number.isFinite(availabilityHoursPerWeek) || availabilityHoursPerWeek < 1 || availabilityHoursPerWeek > 80)
    errors.push('Weekly availability must be between 1 and 80 hours.');
  if (!startAvailability) errors.push('When can you start?');
  if (!conflicts) errors.push('Declare conflicts of interest, or write “None”.');
  if (dataHandling.length < 30)
    errors.push('Explain how you handle client data and confidentiality (30+ characters).');

  const agreements = (input.agreements ?? {}) as Record<string, unknown>;
  for (const key of REQUIRED_AGREEMENTS) {
    if (agreements[key] !== true) errors.push(`You must agree to: ${key}.`);
  }
  if (input.consent !== true)
    errors.push('Consent to store and review this application is required.');

  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      fullName, email, whatsapp, country, city, timezone, category,
      secondaryCategories: secondary.join(','),
      yearsExperience: Math.round(yearsExperience),
      portfolioUrl, proofSummary, bestResult, referencesText, tools,
      rateExpectation,
      availabilityHoursPerWeek: Math.round(availabilityHoursPerWeek),
      startAvailability, conflicts, dataHandling,
    },
  };
}

export function scorecardTotal(scorecard: unknown): number | null {
  if (!scorecard || typeof scorecard !== 'object') return null;
  const s = scorecard as Record<string, unknown>;
  let total = 0;
  for (const dim of SCORECARD_DIMENSIONS) {
    const v = Number(s[dim]);
    if (!Number.isFinite(v) || v < 0 || v > 5) return null;
    total += v;
  }
  return total;
}

/** Bench approval gate: complete scorecard, >=32/40, no zero dimension. */
export function canApproveToBench(scorecard: unknown): boolean {
  const total = scorecardTotal(scorecard);
  if (total === null || total < APPROVAL_MIN_TOTAL) return false;
  const s = scorecard as Record<string, unknown>;
  return SCORECARD_DIMENSIONS.every((dim) => Number(s[dim]) > 0);
}

export function isProviderStatus(v: unknown): v is ProviderStatus {
  return typeof v === 'string' && (PROVIDER_STATUSES as readonly string[]).includes(v);
}
