/** Certificate QR/PDF/SVG download + admin register (11 Dec 2026). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('tsx/cjs');
const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const { certificateSvg, certificatePdf } = require('../src/lib/dss/certificate-render.ts');
const { generateCertificateCode } = require('../src/lib/dss/certificate.ts');

test('premium certificate renders SVG + PDF with QR, ID, issuer', () => {
  const code = generateCertificateCode(2026);
  const cert = {
    studentName: 'Adaeze Okafor', programmeTitle: 'Remote Sales Career Sprint',
    issuedAt: new Date('2026-12-11T12:00:00Z'), score: 14, code,
    verifyUrl: `https://www.closecrafthq.com/dss/verify/${code}`, status: 'ACTIVE',
  };
  const svg = certificateSvg(cert);
  assert.match(svg, /Certificate of Completion/);
  assert.match(svg, /Adaeze Okafor/);
  assert.match(svg, /#0A2E6E/);
  assert.match(svg, /#036DFF/);
  assert.ok(svg.includes(code));
  assert.match(svg, /Zeerocodes Automation Limited/);
  assert.match(svg, /Scan to verify/);
  assert.doesNotMatch(svg, /Founder & Head/); // must be &amp; escaped
  assert.match(svg, /Founder &amp; Head Coach/);
  const pdf = certificatePdf(cert);
  assert.equal(pdf.subarray(0, 8).toString(), '%PDF-1.4');
  assert.match(pdf.toString('binary'), /%%EOF/);
});

test('wiring: download route, admin page/nav, reissue, lesson hook', () => {
  assert.match(read('src/app/api/dss/certificate/[code]/route.ts'), /certificatePdf/);
  assert.match(read('src/app/api/dss/admin/certificates/route.ts'), /reissue/);
  assert.match(read('src/app/dss/admin/certificates/page.tsx'), /Reissue/);
  assert.match(read('src/app/dss/admin/DSSAdminNav.tsx'), /admin\/certificates/);
  assert.match(read('src/app/dss/(trainee)/module/[id]/page.tsx'), /autoIssueCertificateForCompletedCourse/);
  assert.match(read('src/app/dss/(trainee)/certificates/page.tsx'), /Download PDF \(with QR\)/);
});
