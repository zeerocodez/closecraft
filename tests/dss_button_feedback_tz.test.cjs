/**
 * DSS button press feedback + masterclass timezone (11 Dec 2026).
 *
 * Timezone regression: Emmanuel scheduled the first weekend masterclass
 * for Sat 12 Dec 2026, 8:00 PM Lagos; the admin listing showed 9:00 PM.
 * Cause: the naive datetime-local value was parsed by `new Date()` on
 * the UTC server, storing 20:00 UTC = 21:00 Lagos.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('tsx/cjs');
const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const { parseLagosDateTime, formatLagosDateTime, lagosDayKey } =
  require('../src/lib/dss/lagos-time.ts');

test('Lagos wall-time round-trip: 20:00 in, 20:00 displayed', () => {
  const stored = parseLagosDateTime('2026-12-12T20:00');
  assert.ok(stored instanceof Date);
  // 8pm Lagos is 19:00 UTC — stored instant must be that, not 20:00Z.
  assert.equal(stored.toISOString(), '2026-12-12T19:00:00.000Z');
  const shown = formatLagosDateTime(stored);
  assert.match(shown, /Saturday/);
  assert.match(shown, /12 December/);
  assert.match(shown, /(8:00\s?pm|20:00)/i); // en-NG is 24h in some runtimes
  assert.doesNotMatch(shown, /(9:00|21:00)/);
  assert.equal(lagosDayKey(stored), '2026-12-12');
});

test('parseLagosDateTime: offset values are instants, junk is rejected', () => {
  assert.equal(
    parseLagosDateTime('2026-12-12T20:00:00+01:00').toISOString(),
    '2026-12-12T19:00:00.000Z',
  );
  assert.equal(parseLagosDateTime('2026-02-30T20:00'), null);
  assert.equal(parseLagosDateTime('not a date'), null);
  assert.equal(parseLagosDateTime(''), null);
  assert.equal(parseLagosDateTime(undefined), null);
});

test('every masterclass surface uses the shared Lagos helpers', () => {
  // Storage: API parses the form value as Lagos wall time.
  const api = read('src/app/api/dss/admin/cohorts/route.ts');
  assert.match(api, /parseLagosDateTime\(body\.startsAt\)/);
  assert.doesNotMatch(api, /startsAt: new Date\(body\.startsAt\)/);
  // Admin listing, student card, reminder emails: same formatter.
  assert.match(read('src/app/dss/admin/cohorts/page.tsx'), /formatLagosDateTime\(x\.startsAt\)/);
  assert.match(read('src/app/dss/(trainee)/dashboard/LiveClassCard.tsx'), /formatLagosDateTime\(starts\)/);
  assert.match(read('src/lib/dss/reminders.ts'), /formatLagosDateTime\(session\.startsAt\)/);
});

test('shared button states exist in CSS for student, admin and public scopes', () => {
  const css = read('src/app/globals.css');
  for (const scope of ['.dss-student', '.dss-admin', '.dss-public']) {
    assert.match(css, new RegExp(`${scope.replace('.', '\\.')} button:not\\(:disabled\\)[^}]*:active`), `${scope} pressed state`);
    assert.match(css, new RegExp(`${scope.replace('.', '\\.')} button:focus-visible`), `${scope} focus ring`);
  }
  assert.match(css, /@media \(hover: hover\)/);
  assert.match(css, /transform: scale\(0\.97\)/); // pressed shrink
  assert.match(css, /filter: brightness\(0\.9\)/); // pressed colour shift
  assert.match(css, /outline: 3px solid #036DFF/); // focus-visible ring
  assert.match(css, /\.dss-btn--primary \{ background: #0A2E6E/);
  assert.match(css, /\.dss-btn--accent \{ background: #036DFF/);
  assert.match(css, /\.dss-btn--success \{ background: #177245/);
  assert.match(css, /min-height: 48px/); // >= 44px touch target
  assert.match(css, /\.dss-btn__spinner/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?transform: none/);
  assert.match(css, /data-dss-no-press/); // backdrop overlays excluded
});

test('DssButton: loading and success disable the button (no double-submit)', () => {
  const btn = read('src/components/dss/DssButton.tsx');
  assert.match(btn, /disabled=\{disabled \|\| loading \|\| success\}/);
  assert.match(btn, /aria-busy=\{loading \|\| undefined\}/);
  assert.match(btn, /dss-btn__spinner/);
  assert.match(btn, /✓/); // success tick
  assert.match(btn, /data-dss-state=\{state\}/);
});

test('public DSS roots carry the dss-public scope; shared constants use dss-btn', () => {
  assert.match(read('src/app/dss/DSSLandingClient.tsx'), /dss-public overflow-x-hidden/);
  assert.match(read('src/app/dss/scholarship/page.tsx'), /dss-public flex min-h-screen/);
  assert.match(read('src/app/dss/masterclass/page.tsx'), /dss-public min-h-screen/);
  assert.match(read('src/app/dss/apply/page.tsx'), /dss-public flex min-h-screen/);
  assert.match(read('src/components/dss/DSSPublicHeader.tsx'), /dss-public sticky/);
  assert.match(read('src/app/dss/(trainee)/student-ui.tsx'), /btnPrimary = 'dss-btn dss-btn--primary/);
  assert.match(read('src/app/dss/admin/cohorts/page.tsx'), /const btn = 'dss-btn dss-btn--primary'/);
  assert.match(read('src/app/dss/admin/courses/page.tsx'), /dss-btn dss-btn--primary/);
  assert.match(read('src/app/dss/admin/placement/PlacementBoard.tsx'), /dss-btn dss-btn--primary/);
});

test('key async buttons are guarded: disabled + aria-busy while in flight', () => {
  // Admin schedule + scholarship award previously had no busy guard.
  assert.match(read('src/app/dss/admin/cohorts/page.tsx'), /if \(busyAction\) return;/);
  assert.match(read('src/app/dss/admin/cohorts/ScholarshipPanel.tsx'), /if \(busyAction\) return;/);
  assert.match(read('src/app/dss/(trainee)/dashboard/LiveClassCard.tsx'), /loading=\{asking\}/);
  assert.match(read('src/app/dss/masterclass/MasterclassClient.tsx'), /aria-busy=\{submitting \|\| undefined\}/);
  assert.match(read('src/app/dss/DSSLandingClient.tsx'), /aria-busy=\{checkoutLoading \|\| undefined\}/);
  assert.match(read('src/app/dss/(trainee)/dashboard/PayBalanceButton.tsx'), /aria-busy=\{loading \|\| undefined\}/);
});
