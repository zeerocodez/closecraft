import crypto from 'crypto';

/**
 * DSS certificate codes + employer verification view model
 * (11 Dec 2026 — Emmanuel: "Let employers have a platform to verify
 * the certificate").
 *
 * New codes: DSS-YYYY-XXXXXXXXXX-C where X are Crockford base32
 * (50 bits of randomness — unguessable) and C is a checksum character
 * so a mistyped or invented code fails before it ever hits the
 * database. Legacy codes (DSS-YYYY-XXXXXX hex, issued before this
 * change) still verify against the database.
 *
 * The public view deliberately carries NO email, phone or raw score —
 * employers see the standard met (12 of 16), not the student's marks.
 */

export const CERTIFICATE_ISSUER = 'Zeerocodes Automation Limited';
export const CERTIFICATE_STANDARD = 'Capstone standard met: at least 12 of 16';
export const MAX_BULK_CODES = 25;

// Crockford base32: no I, L, O, U (look-alikes / accidental words).
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const BODY_LENGTH = 10;

function checksumChar(body: string): string {
  let sum = 0;
  for (let i = 0; i < body.length; i++) {
    sum += ALPHABET.indexOf(body[i]) * (i + 1);
  }
  return ALPHABET[sum % 32];
}

export function generateCertificateCode(
  year: number = new Date().getFullYear(),
  randomBytes: (n: number) => Buffer = (n) => crypto.randomBytes(n),
): string {
  const bytes = randomBytes(BODY_LENGTH);
  let body = '';
  for (let i = 0; i < BODY_LENGTH; i++) body += ALPHABET[bytes[i] % 32];
  return `DSS-${year}-${body}-${checksumChar(body)}`;
}

/** Forgiving normalisation for codes typed or pasted by an employer. */
export function normalizeCertificateCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
}

export type CertificateCodeKind = 'current' | 'legacy' | 'invalid';

export function classifyCertificateCode(code: string): CertificateCodeKind {
  const current = /^DSS-(\d{4})-([0-9A-HJKMNP-TV-Z]{10})-([0-9A-HJKMNP-TV-Z])$/.exec(code);
  if (current) {
    return checksumChar(current[2]) === current[3] ? 'current' : 'invalid';
  }
  // Pre-11-Dec-2026 codes: DSS-YYYY-XXXXXX (hex). No checksum existed;
  // the database lookup is the check.
  if (/^DSS-\d{4}-[0-9A-F]{6}$/.test(code)) return 'legacy';
  return 'invalid';
}

export function isWellFormedCertificateCode(code: string): boolean {
  return classifyCertificateCode(code) !== 'invalid';
}

/** Parse a bulk paste (one per line, or comma/semicolon separated). */
export function parseBulkCertificateCodes(text: unknown, max: number = MAX_BULK_CODES): string[] {
  if (typeof text !== 'string') return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of text.split(/[\s,;]+/)) {
    const code = normalizeCertificateCode(part);
    if (!code || seen.has(code)) continue;
    seen.add(code);
    out.push(code);
    if (out.length >= max) break;
  }
  return out;
}

export interface PublicCertificateRecord {
  uniqueCode: string;
  trackTitle: string;
  issuedAt: Date | string;
  status: string;
  isPublicOptIn: boolean;
  user?: { name?: string | null } | null;
}

export type PublicCertificateStatus = 'valid' | 'revoked' | 'not_public' | 'not_found';

export interface PublicCertificateView {
  code: string;
  status: PublicCertificateStatus;
  graduateName: string | null;
  programme: string | null;
  issuedOn: string | null; // ISO date
  standard: string | null;
  issuer: string;
}

/**
 * The ONLY shape employers ever see. Revoked stays distinguishable from
 * unknown (honest states); a graduate who opted out of public listing
 * is reported as not public without leaking their details.
 */
export function publicCertificateView(
  code: string,
  record: PublicCertificateRecord | null | undefined,
): PublicCertificateView {
  const base: PublicCertificateView = {
    code,
    status: 'not_found',
    graduateName: null,
    programme: null,
    issuedOn: null,
    standard: null,
    issuer: CERTIFICATE_ISSUER,
  };
  if (!record) return base;
  if (!record.isPublicOptIn) return { ...base, status: 'not_public' };
  const issued = new Date(record.issuedAt);
  return {
    ...base,
    status: record.status === 'ACTIVE' ? 'valid' : 'revoked',
    graduateName: record.user?.name?.trim() || 'DSS graduate',
    programme: record.trackTitle,
    issuedOn: Number.isNaN(issued.getTime()) ? null : issued.toISOString().slice(0, 10),
    standard: CERTIFICATE_STANDARD,
  };
}

export function certificateVerifyUrl(baseUrl: string, code: string): string {
  return `${baseUrl.replace(/\/$/, '')}/dss/verify/${encodeURIComponent(code)}`;
}

export function certificateLinkedInShareUrl(baseUrl: string, code: string, programme: string): string {
  const url = certificateVerifyUrl(baseUrl, code);
  const text = `I earned my ${programme} certificate from Digital Sales School — assessed practice, verified standard. Check it here: ${url}`;
  return `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}&summary=${encodeURIComponent(text)}`;
}

/** What the certificate means — shown to employers, plain language. */
export const CERTIFICATE_RUBRIC_LABELS = [
  'Offer accuracy — no invented promises',
  'Buyer fit & qualification',
  'Discovery before pitching',
  'Listening & checked summaries',
  'Value explanation',
  'Objection diagnosis',
  'Decision & commercial close',
  'Records & handoff',
];

export const CERTIFICATE_MEANING = [
  'The graduate was taught first, then practised against AI buyers, then passed a scored capstone conversation.',
  'Eight criteria, each scored 0–2 by evidence from the conversation. Pass mark: 12 of 16. A compliance breach or an invented claim fails the attempt outright.',
  'Certified graduates are eligible for Stage 5 live practice and placement in front of real client work.',
  'This is an assessed professional certificate from Zeerocodes Automation Limited. It is not a university degree and it does not guarantee employment.',
];
