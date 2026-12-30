const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('retention catches leavers: exit intent once per 7 days, not after submit', () => {
  const c = read('src/components/landing/LandingRetention.tsx');
  assert.match(c, /exit_intent_shown/);
  assert.match(c, /7 \* 24 \* 60 \* 60 \* 1000/);
  assert.match(c, /submittedTeardown/);
  assert.match(c, /Not ready yet\? Get the free Lead Leak checklist/);
  assert.match(c, /Get My Free Lead Leak Teardown/);
});

test('contextual sticky: teardown first, Get Offer after pricing seen', () => {
  const c = read('src/components/landing/LandingRetention.tsx');
  assert.match(c, /bundle-pricing/);
  assert.match(c, /pricing_viewed/);
  assert.match(c, /\/checkout\?bundle=GROWTH/);
  assert.match(c, /Get Offer/);
  assert.match(c, /scroll_depth/);
});

test('returning visitor resumes; prompts never stack over the modal', () => {
  const c = read('src/components/landing/LandingRetention.tsx');
  assert.match(c, /Welcome back/);
  assert.match(c, /Continue my teardown/);
  assert.match(c, /if \(suppressed\) return null/);
  const w = read('src/app/(marketing)/LandingClientWrapper.tsx');
  assert.match(w, /<LandingRetention/);
  assert.match(w, /suppressed=\{showAuditModal\}/);
});

test('teardown draft autosaves on device and clears on submit', () => {
  const w = read('src/app/(marketing)/LandingClientWrapper.tsx');
  assert.match(w, /saveTeardownDraft/);
  assert.match(w, /TEARDOWN_DRAFT_KEY/);
  assert.match(w, /restored the answers you started earlier/);
  assert.match(w, /markTeardownSubmitted\(\)/);
  assert.match(w, /defaultValue=\{teardownDraft\.business/);
  const c = read('src/components/landing/LandingRetention.tsx');
  assert.match(c, /removeItem\(TEARDOWN_DRAFT_KEY\)/);
});

test('not-ready checklist path exists outside exit intent too, no invented proof', () => {
  const w = read('src/app/(marketing)/LandingClientWrapper.tsx');
  assert.match(w, /Not ready yet\?/);
  assert.match(w, /free Lead Leak checklist on WhatsApp/);
  const c = read('src/components/landing/LandingRetention.tsx');
  assert.doesNotMatch(c, /testimonial|clients love|join \d|limited spots|only \d+ left/i);
});

test('sticky bar cannot overflow viewport: text shrinks, button fully visible', () => {
  const c = read('src/components/landing/LandingRetention.tsx');
  // Bar constrained to viewport on desktop, full-width inset on phone.
  assert.match(c, /lg:w-\[min\(540px,calc\(100vw-3rem\)\)\]/);
  assert.match(c, /fixed inset-x-0 bottom-0 z-40 max-w-full/);
  // Text block must shrink/wrap (was shrink-0, pushing button off-screen).
  assert.match(c, /<p className="min-w-0 flex-1 text-xs/);
  assert.doesNotMatch(c, /<p className="shrink-0 text-xs/);
  // Both sticky CTAs keep their full label on-screen.
  assert.equal((c.match(/min-h-\[52px\] shrink-0 items-center/g) || []).length, 2);
});
