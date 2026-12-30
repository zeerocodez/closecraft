const { describe, it: test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const {
  validateWhatsAppMedia,
  plainWhatsAppMediaError,
  catalogueCaption,
  formatFileSize,
} = require(path.join(ROOT, 'src/lib/whatsapp/media.ts'));

const MB = 1024 * 1024;

describe('WhatsApp media limits: plain errors with fixes', () => {
  test('image 5MB ok, 6MB rejected with fix', () => {
    assert.equal(validateWhatsAppMedia({ mimeType: 'image/jpeg', sizeBytes: 5 * MB }).ok, true);
    const big = validateWhatsAppMedia({ fileName: 'a.jpg', mimeType: 'image/jpeg', sizeBytes: 6 * MB });
    assert.equal(big.ok, false);
    assert.match(big.error, /too large/);
    assert.match(big.error, /5\.0 MB|5 MB/);
  });
  test('video MP4 16MB ok, MOV rejected by type', () => {
    assert.equal(validateWhatsAppMedia({ mimeType: 'video/mp4', sizeBytes: 16 * MB }).kind, 'video');
    const mov = validateWhatsAppMedia({ fileName: 'clip.mov', mimeType: 'video/quicktime', sizeBytes: MB });
    assert.equal(mov.ok, false);
    assert.match(mov.error, /MP4 video \(max 16 MB\)/);
  });
  test('document PDF 100MB, caption cap 1024', () => {
    assert.equal(validateWhatsAppMedia({ mimeType: 'application/pdf', sizeBytes: 100 * MB }).ok, true);
    const cap = validateWhatsAppMedia({ mimeType: 'image/png', sizeBytes: MB, caption: 'x'.repeat(1025) });
    assert.equal(cap.ok, false);
    assert.match(cap.error, /1,024|1024/);
  });
  test('empty file and unknown type fail plainly', () => {
    assert.match(validateWhatsAppMedia({ mimeType: 'image/png', sizeBytes: 0 }).error, /empty/);
    assert.match(validateWhatsAppMedia({ mimeType: 'application/zip', sizeBytes: MB }).error, /cannot send/);
  });
  test('Meta error codes map to fixes', () => {
    assert.match(plainWhatsAppMediaError('131052 media too large'), /compress/);
    assert.match(plainWhatsAppMediaError('131053 unsupported media type'), /JPEG\/PNG/);
    assert.match(plainWhatsAppMediaError('131047 re-engagement'), /24-hour/);
    assert.match(plainWhatsAppMediaError('media expired'), /Re-upload/);
  });
  test('catalogue caption carries name + price, capped', () => {
    const cap = catalogueCaption({ name: 'Implant consult', price: 150000, currency: 'NGN', description: 'Includes X-ray' });
    assert.match(cap, /Implant consult/);
    assert.match(cap, /NGN 150,000/);
    assert.ok(catalogueCaption({ name: 'x'.repeat(2000) }).length <= 1024);
    assert.equal(formatFileSize(1536), '2 KB');
  });
});

describe('Catalogue + media wiring: tenant-scoped, clear setup location', () => {
  test('catalogue API is session + organization scoped, writes role-gated', () => {
    const api = read('src/app/api/catalogue/route.ts');
    assert.ok(api.includes('session.organizationId'));
    assert.ok(api.includes('canManage'));
    assert.ok(api.includes('Settings → Catalogue'));
    assert.ok(api.includes('setupRequired'));
  });
  test('media API validates, uploads with tenant token, sends catalogue', () => {
    const api = read('src/app/api/inbox/media/route.ts');
    assert.ok(api.includes('validateWhatsAppMedia'));
    assert.ok(api.includes('/media`'));
    assert.ok(api.includes('catalogueCaption'));
    assert.ok(api.includes('canSendToLead'));
    assert.ok(api.includes('plainWhatsAppMediaError'));
  });
  test('dispatch supports image/video/document payloads + window gate', () => {
    const wa = read('src/lib/whatsapp.ts');
    assert.ok(wa.includes("'image' | 'video' | 'document'"));
    assert.ok(wa.includes('payload[messageType]'));
    assert.ok(wa.includes("messageType !== 'template'"), 'media obeys 24h window');
  });
  test('setup location is Settings → Catalogue; inbox picker links there', () => {
    const settings = read('src/app/(saas)/settings/page.tsx');
    assert.ok(settings.includes('id="catalogue"'));
    assert.ok(settings.includes('CatalogueSettingsCard'));
    const inbox = read('src/app/(saas)/inbox/InboxClient.tsx');
    assert.ok(inbox.includes('/settings#catalogue'));
    assert.ok(inbox.includes('Photo / video'));
    assert.ok(inbox.includes('image max 5 MB'));
    assert.ok(inbox.includes('tap to send'));
  });
  test('schema + migration define tenant catalogue', () => {
    assert.ok(read('prisma/schema.prisma').includes('model CatalogueItem'));
    const sql = read('prisma/migrations/20261230_tenant_catalogue/migration.sql');
    assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS "CatalogueItem"'));
    assert.ok(sql.includes('ROW LEVEL SECURITY'));
  });
});
