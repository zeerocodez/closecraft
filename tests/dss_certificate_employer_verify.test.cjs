/**
 * DSS certificate + employer verification (11 Dec 2026).
 * Emmanuel: "Build a professional certificate... Students finish the
 * course and get their certificate automatically" + "Let employers
 * have a platform to verify the certificate".
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('tsx/cjs');
const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const {
  generateCertificateCode, normalizeCertificateCode, classifyCertificateCode,
  parseBulkCertificateCodes, publicCertificateView, certificateVerifyUrl,
  MAX_BULK_CODES,
} = require('../src/lib/dss/certificate.ts');

test('new codes are unguessable, checksummed and round-trip', () => {
  const codes = new Set();
  for (let i = 0; i < 200; i++) {
    const code = generateCertificateCode(2027);
    assert.match(code, /^DSS-2027-[0-9A-HJKMNP-TV-Z]{10}-[0-9A-HJKMNP-TV-Z]$/);
    assert.equal(classifyCertificateCode(code), 'current');
    codes.add(code);
  }
  assert.equal(codes.size, 200);
});

test('tampered or invented codes fail the checksum', () => {
  const code = generateCertificateCode(2027);
  const flipped = code.slice(0, -1) + (code.endsWith('0') ? '1' : '0');
  assert.equal(classifyCertificateCode(flipped), 'invalid');
  assert.equal(classifyCertificateCode('DSS-2027-AAAAAAAAAA-A'), 'invalid');
  assert.equal(classifyCertificateCode('hello'), 'invalid');
  assert.equal(classifyCertificateCode(''), 'invalid');
});

test('legacy codes still verify; typing is forgiving', () => {
  assert.equal(classifyCertificateCode('DSS-2026-A79AB9'), 'legacy');
  assert.equal(normalizeCertificateCode('  dss-2027-7k9qx2m4pd-8 '), 'DSS-2027-7K9QX2M4PD-8');
  // Look-alike letters an employer might type: O->0, I/L->1.
  assert.equal(normalizeCertificateCode('DSS-2027-OIL'), 'DSS-2027-011');
});

test('bulk parse dedupes, splits and caps', () => {
  const many = Array.from({ length: 40 }, (_, i) => `DSS-2027-CODE${i}`).join('\n');
  assert.equal(parseBulkCertificateCodes(many).length, MAX_BULK_CODES);
  assert.deepEqual(
    parseBulkCertificateCodes('DSS-2026-AAAAAA, DSS-2026-AAAAAA; DSS-2026-BBBBBB'),
    ['DSS-2026-AAAAAA', 'DSS-2026-BBBBBB'],
  );
  assert.deepEqual(parseBulkCertificateCodes(''), []);
  assert.deepEqual(parseBulkCertificateCodes(null), []);
});

const record = (over = {}) => ({
  uniqueCode: 'DSS-2027-7K9QX2M4PD-8',
  trackTitle: 'Career Sprint',
  issuedAt: new Date('2027-02-15T10:00:00Z'),
  status: 'ACTIVE',
  isPublicOptIn: true,
  verifiedScore: 14,
  user: { name: 'Adaeze Okafor', email: 'adaeze@example.com' },
  ...over,
});

test('valid view: graduate/programme/date/standard, no score or email', () => {
  const view = publicCertificateView('DSS-2027-7K9QX2M4PD-8', record());
  assert.equal(view.status, 'valid');
  assert.equal(view.graduateName, 'Adaeze Okafor');
  assert.equal(view.programme, 'Career Sprint');
  assert.equal(view.issuedOn, '2027-02-15');
  assert.match(view.standard, /12 of 16/);
  assert.equal(view.issuer, 'Zeerocodes Automation Limited');
  const serialised = JSON.stringify(view);
  assert.doesNotMatch(serialised, /adaeze@example\.com/);
  assert.doesNotMatch(serialised, /14/);
});

test('revoked is honest and distinct; unknown and opted-out leak nothing', () => {
  assert.equal(publicCertificateView('X', record({ status: 'REVOKED' })).status, 'revoked');
  const unknown = publicCertificateView('DSS-2027-0000000000-0', null);
  assert.equal(unknown.status, 'not_found');
  assert.equal(unknown.graduateName, null);
  const optedOut = publicCertificateView('X', record({ isPublicOptIn: false }));
  assert.equal(optedOut.status, 'not_public');
  assert.equal(optedOut.graduateName, null);
  assert.equal(optedOut.programme, null);
});

test('verify URL is the public employer page', () => {
  assert.equal(
    certificateVerifyUrl('https://www.closecrafthq.com/', 'DSS-2027-7K9QX2M4PD-8'),
    'https://www.closecrafthq.com/dss/verify/DSS-2027-7K9QX2M4PD-8',
  );
});

test('auto-issue is wired into capstone finish, idempotent and non-blocking', () => {
  const actions = read('src/app/(saas)/practice-actions.ts');
  assert.match(actions, /autoIssueCertificateIfEarned/);
  assert.match(actions, /isCapstone: Boolean\(scenario\.isCapstone\)/);
  const creds = read('src/lib/practice/credentials.ts');
  assert.match(creds, /generateCertificateCode\(\)/);
  assert.match(creds, /already-issued/);
  assert.match(creds, /totalScore < 12/);
  // Employer lookup selects no email/score and audit-counts checks.
  assert.match(creds, /DSS_CERTIFICATE_VERIFIED/);
  const employerFn = creds.slice(creds.indexOf('verifyCertificateForEmployer'));
  assert.doesNotMatch(employerFn.slice(0, 1600), /email: true|verifiedScore: true/);
});

test('public API is rate-limited and bulk-capped; admin revoke needs a reason', () => {
  const api = read('src/app/api/dss/verify/route.ts');
  assert.match(api, /rateLimit\(`dss-verify:/);
  assert.match(api, /parseBulkCertificateCodes/);
  const admin = read('src/app/api/dss/admin/certificates/route.ts');
  assert.match(admin, /requireDssAdmin/);
  assert.match(admin, /revocation needs a recorded reason/);
});

test('employer pages: light design, bulk tab, meaning, placement CTA', () => {
  const page = read('src/app/dss/verify/page.tsx');
  assert.match(page, /bg-student-canvas/); // re-pinned 11 Dec 2026: raw hex -> student token (phase2 scan)
  assert.match(page, /What this certificate means/);
  assert.match(page, /Talk to DSS placement/);
  const client = read('src/app/dss/verify/VerifyClient.tsx');
  assert.match(client, /Bulk check \(hiring teams\)/);
  assert.match(client, /Revoked — do not rely/);
  assert.doesNotMatch(client, /verifiedScore|user\?\.email/);
  const doc = read('src/app/dss/verify/[code]/certificate/page.tsx');
  assert.match(doc, /Certificate of Assessed Competence/);
  assert.match(doc, /Print \/ save as PDF|PrintButton/);
});
