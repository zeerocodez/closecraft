const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const route = fs.readFileSync(path.join(root, 'src/app/api/admin/whatsapp/phone/route.ts'), 'utf8');
const connect = fs.readFileSync(path.join(root, 'src/app/api/integrations/whatsapp/connect/route.ts'), 'utf8');

test('operator phone lookup/disconnect is SUPER_ADMIN/OPERATOR gated', () => {
  assert.match(route, /requireSuperAdmin/);
  assert.match(route, /export async function GET/);
  assert.match(route, /export async function POST/);
});

test('lookup never selects or returns the stored token', () => {
  const selectBlock = route.slice(route.indexOf('async function findHolder'), route.indexOf('function present'));
  assert.ok(!selectBlock.includes('whatsappAccessToken'), 'token must not be selected');
  assert.ok(!/accessToken\s*:/.test(route), 'token must not be returned');
});

test('disconnect requires exact confirmation, wipes credentials, audits', () => {
  assert.match(route, /confirmPhoneNumberId !== phoneNumberId/);
  assert.match(route, /whatsappPhoneNumberId: null/);
  assert.match(route, /whatsappBusinessAccountId: null/);
  assert.match(route, /whatsappAccessToken: null/);
  assert.match(route, /WHATSAPP_DISCONNECTED/);
  assert.match(route, /updateMany/);
});

test('connect 409 names holding workspace only for its own member', () => {
  assert.match(connect, /clash\.members\.length/);
  assert.match(connect, /already connected to your/);
  assert.match(connect, /ask CloseCraft support to release it/);
});
