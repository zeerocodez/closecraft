import QRCode from 'qrcode';

/**
 * Certificate rendering (11 Dec 2026): premium A4-landscape SVG/PDF
 * with vector QR to the employer verification page. Complements the
 * printable HTML certificate; downloads work offline.
 */
export const CERT_PASS_MARK = 12;
export const CERT_MAX_SCORE = 16;
export const CERT_ISSUER = 'Zeerocodes Automation Limited';
export const CERT_SIGNATORY = 'Emmanuel Effiong';
export const CERT_SIGNATORY_TITLE = 'Founder & Head Coach, Digital Sales School';

export interface CertificateData {
  studentName: string;
  programmeTitle: string;
  issuedAt: Date;
  score: number;
  code: string;
  verifyUrl: string;
  status: string;
}

export function formatCertDate(d: Date): string {
  return new Date(d).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Lagos',
  });
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** QR module matrix for vector rendering (SVG + PDF). */
export function qrModules(text: string): boolean[][] {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const size = qr.modules.size;
  const data = qr.modules.data as unknown as ArrayLike<number>;
  const rows: boolean[][] = [];
  for (let y = 0; y < size; y++) {
    const row: boolean[] = [];
    for (let x = 0; x < size; x++) row.push(Boolean(data[y * size + x]));
    rows.push(row);
  }
  return rows;
}

/**
 * Premium A4-landscape certificate as standalone SVG (1754x1240).
 * Almost-clear canvas, navy #0A2E6E + electric #036DFF, DSS logo.
 * logoDataUri optional (embedded for standalone downloads).
 */
export function certificateSvg(cert: CertificateData, logoDataUri?: string): string {
  const W = 1754, H = 1240;
  const modules = qrModules(cert.verifyUrl);
  const qrSize = 190;
  const cell = qrSize / modules.length;
  const qrX = W - 150 - qrSize, qrY = H - 150 - qrSize;
  let qrRects = '';
  modules.forEach((row, y) => row.forEach((on, x) => {
    if (on) qrRects += `<rect x="${(qrX + x * cell).toFixed(1)}" y="${(qrY + y * cell).toFixed(1)}" width="${cell.toFixed(1)}" height="${cell.toFixed(1)}"/>`;
  }));
  const logo = logoDataUri
    ? `<rect x="${W / 2 - 170}" y="92" width="340" height="190" rx="24" fill="#0A2E6E"/><image href="${logoDataUri}" x="${W / 2 - 150}" y="102" width="300" height="170" preserveAspectRatio="xMidYMid meet"/>`
    : `<text x="${W / 2}" y="200" text-anchor="middle" font-family="Georgia,serif" font-size="54" font-weight="bold" fill="#0A2E6E">DSS</text>`;
  const revoked = cert.status !== 'ACTIVE'
    ? `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" font-family="Helvetica,Arial,sans-serif" font-size="120" font-weight="bold" fill="#C0392B" opacity="0.25" transform="rotate(-18 ${W / 2} ${H / 2})">REVOKED</text>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="#F7FAFC"/>
<rect x="36" y="36" width="${W - 72}" height="${H - 72}" fill="none" stroke="#0A2E6E" stroke-width="5"/>
<rect x="56" y="56" width="${W - 112}" height="${H - 112}" fill="none" stroke="#036DFF" stroke-width="1.6"/>
<rect x="36" y="36" width="${W - 72}" height="14" fill="#036DFF"/>
${logo}
<text x="${W / 2}" y="352" text-anchor="middle" font-family="Helvetica,Arial,sans-serif" font-size="30" letter-spacing="8" fill="#036DFF" font-weight="bold">DIGITAL SALES SCHOOL</text>
<text x="${W / 2}" y="440" text-anchor="middle" font-family="Georgia,serif" font-size="76" fill="#0A2E6E">Certificate of Completion</text>
<text x="${W / 2}" y="508" text-anchor="middle" font-family="Helvetica,Arial,sans-serif" font-size="28" fill="#4A5B6B">This is to certify that</text>
<text x="${W / 2}" y="610" text-anchor="middle" font-family="Georgia,serif" font-size="84" font-style="italic" fill="#0A2E6E">${esc(cert.studentName)}</text>
<line x1="${W / 2 - 420}" y1="646" x2="${W / 2 + 420}" y2="646" stroke="#036DFF" stroke-width="2"/>
<text x="${W / 2}" y="712" text-anchor="middle" font-family="Helvetica,Arial,sans-serif" font-size="28" fill="#4A5B6B">has completed the programme</text>
<text x="${W / 2}" y="778" text-anchor="middle" font-family="Georgia,serif" font-size="48" fill="#12212F">${esc(cert.programmeTitle)}</text>
<text x="${W / 2}" y="844" text-anchor="middle" font-family="Helvetica,Arial,sans-serif" font-size="27" fill="#4A5B6B">and met the assessed standard of ${CERT_PASS_MARK} of ${CERT_MAX_SCORE} in the final capstone evaluation (score ${cert.score} of ${CERT_MAX_SCORE}).</text>
<text x="170" y="1010" font-family="Georgia,serif" font-size="36" font-style="italic" fill="#0A2E6E">${esc(CERT_SIGNATORY)}</text>
<line x1="170" y1="1032" x2="560" y2="1032" stroke="#0A2E6E" stroke-width="1.6"/>
<text x="170" y="1072" font-family="Helvetica,Arial,sans-serif" font-size="24" fill="#4A5B6B">${esc(CERT_SIGNATORY_TITLE)}</text>
<text x="170" y="1110" font-family="Helvetica,Arial,sans-serif" font-size="24" fill="#4A5B6B">Issued by ${esc(CERT_ISSUER)} · ${formatCertDate(cert.issuedAt)}</text>
<g fill="#0A2E6E">${qrRects}</g>
<text x="${qrX + qrSize / 2}" y="${qrY + qrSize + 38}" text-anchor="middle" font-family="Helvetica,Arial,sans-serif" font-size="21" fill="#4A5B6B">Scan to verify</text>
<text x="${W / 2}" y="${H - 92}" text-anchor="middle" font-family="Courier,monospace" font-size="26" fill="#0A2E6E">Certificate ID: ${esc(cert.code)}</text>
${revoked}
</svg>`;
}

function pdfEsc(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
    .replace(/[^\x20-\x7E]/g, '');
}

/** A4 landscape PDF (842x595pt), hand-built, vector QR included. */
export function certificatePdf(cert: CertificateData): Buffer {
  const W = 842, H = 595;
  const parts: string[] = [];
  const navy = '0.039 0.180 0.431', blue = '0.012 0.427 1', grey = '0.29 0.36 0.42', ink = '0.07 0.13 0.18';
  parts.push(`0.969 0.980 0.988 rg 0 0 ${W} ${H} re f`);
  parts.push(`${navy} RG 2.4 w 18 18 ${W - 36} ${H - 36} re S`);
  parts.push(`${blue} RG 0.8 w 27 27 ${W - 54} ${H - 54} re S`);
  parts.push(`${blue} rg 18 ${H - 25} ${W - 36} 7 re f`);
  const text = (s: string, x: number, y: number, font: string, size: number, color: string, center = false) => {
    const approx = center ? x - (s.length * size * 0.28) : x;
    parts.push(`BT /${font} ${size} Tf ${color} rg ${approx.toFixed(1)} ${y} Td (${pdfEsc(s)}) Tj ET`);
  };
  text('DIGITAL SALES SCHOOL', W / 2, H - 92, 'F2', 13, blue, true);
  text('Certificate of Completion', W / 2, H - 138, 'F3', 36, navy, true);
  text('This is to certify that', W / 2, H - 172, 'F1', 13, grey, true);
  text(cert.studentName, W / 2, H - 222, 'F4', 40, navy, true);
  parts.push(`${blue} RG 1 w ${W / 2 - 200} ${H - 238} m ${W / 2 + 200} ${H - 238} l S`);
  text('has completed the programme', W / 2, H - 268, 'F1', 13, grey, true);
  text(cert.programmeTitle, W / 2, H - 302, 'F3', 23, ink, true);
  text(`and met the assessed standard of ${CERT_PASS_MARK} of ${CERT_MAX_SCORE} in the final capstone evaluation (score ${cert.score} of ${CERT_MAX_SCORE}).`,
    W / 2, H - 334, 'F1', 12.5, grey, true);
  text(CERT_SIGNATORY, 82, 128, 'F4', 18, navy);
  parts.push(`${navy} RG 0.8 w 82 118 m 270 118 l S`);
  text(CERT_SIGNATORY_TITLE, 82, 100, 'F1', 11, grey);
  text(`Issued by ${esc(CERT_ISSUER)} - ${formatCertDate(cert.issuedAt)}`, 82, 82, 'F1', 11, grey);
  // QR vector
  const modules = qrModules(cert.verifyUrl);
  const qrSize = 92, cell = qrSize / modules.length;
  const qrX = W - 82 - qrSize, qrY = 82;
  parts.push(`${navy} rg`);
  modules.forEach((row, y) => row.forEach((on, x) => {
    if (on) parts.push(`${(qrX + x * cell).toFixed(2)} ${(qrY + qrSize - (y + 1) * cell).toFixed(2)} ${cell.toFixed(2)} ${cell.toFixed(2)} re f`);
  }));
  text('Scan to verify', qrX + qrSize / 2, 64, 'F1', 10, grey, true);
  text(`Certificate ID: ${cert.code}`, W / 2, 44, 'F5', 12, navy, true);
  if (cert.status !== 'ACTIVE') text('REVOKED', W / 2, H / 2, 'F2', 64, '0.75 0.22 0.17', true);

  const stream = parts.join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R /F3 7 0 R /F4 8 0 R /F5 9 0 R >> >> >>`,
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Times-Italic >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((obj, i) => {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  });
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((o) => { pdf += `${String(o).padStart(10, '0')} 00000 n \n`; });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, 'binary');
}

