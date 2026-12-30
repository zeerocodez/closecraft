/**
 * Slice E UX systems (29 Dec 2026) — source assertions.
 *
 * Pins the onboarding/today/layout refocus around the client journey
 * Attract → Capture → Respond → Qualify → Book → Close-support →
 * Retain: one dominant next action naming whose move it is, honest
 * progress from real state (no fake checklists), productive empty
 * states, role-aware copy, an honest alerts surface (no preference
 * toggles that change nothing), error recovery with retry, and
 * accessibility (labels, focus, aria state, light-safe tokens).
 * DSS/DFY Sprint positioning must survive: CloseCraft trains the
 * client's own team and does not supply closers or setters.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

const JOURNEY = read('src/lib/onboarding/journey.ts');
const RAIL = read('src/components/onboarding/JourneyRail.tsx');
const PANEL = read('src/components/onboarding/ActivationFirstSteps.tsx');
const WIZARD = read('src/components/onboarding/OnboardingWizardClient.tsx');
const ONBOARDING_PAGE = read('src/app/(saas)/onboarding/page.tsx');
const TODAY = read('src/components/today/TodayViewClient.tsx');
const SHELL = read('src/components/layout/AppShell.tsx');
const SIDEBAR = read('src/components/layout/Sidebar.tsx');
const HEADER = read('src/components/layout/WorkspaceHeader.tsx');
const LAYOUT = read('src/app/(saas)/layout.tsx');
const ERROR = read('src/app/(saas)/error.tsx');
const DOC = read('docs/closecraft-rebuild-architecture.md');

test('journey model: seven stages in order, close-support is honest', () => {
  const order = ['attract', 'capture', 'respond', 'qualify', 'book', 'close-support', 'retain'];
  let at = -1;
  for (const id of order) {
    const next = JOURNEY.indexOf(`id: '${id}'`);
    assert.ok(next > at, `stage ${id} missing or out of order`);
    at = next;
  }
  assert.ok(JOURNEY.includes('does not supply closers or setters'), 'close-support must not promise supplied closers');
  assert.ok(JOURNEY.includes('DSS Team Sprint'), 'DSS Team Sprint positioning must survive');
});

test('journey model: whose move is stated in words for all three owners', () => {
  for (const label of ['Your move', "CloseCraft's move", "System's move"]) {
    assert.ok(JOURNEY.includes(label), `missing move-owner label: ${label}`);
  }
  assert.ok(JOURNEY.includes('export function onboardingNextAction'));
  assert.ok(JOURNEY.includes('export function todayNextAction'));
  // Channel connection beats everything on onboarding.
  assert.ok(JOURNEY.indexOf('Connect your WhatsApp') < JOURNEY.indexOf('See your first enquiry'), 'WhatsApp step precedes first-enquiry step');
  // Today all-clear is productive, never a dead end.
  assert.ok(JOURNEY.includes('All caught up'));
  assert.ok(JOURNEY.includes("href: '/recovery'"));
});

test('journey model: progress counts only real state; roles are humanised', () => {
  assert.ok(JOURNEY.includes('state.whatsappConnected'));
  assert.ok(JOURNEY.includes('state.leadCount > 0'));
  assert.ok(JOURNEY.includes("OWNER: 'Workspace owner'"));
  assert.ok(JOURNEY.includes("EXTERNAL_PROFESSIONAL: 'Partner'"));
  assert.ok(!HEADER.includes("{user?.role || 'MEMBER'}"), 'raw role enum must not reach the header');
  assert.ok(HEADER.includes('roleLabel(user?.role)'));
});

test('activation panel: journey rail, dominant action, progressbar, light-safe tokens', () => {
  assert.ok(PANEL.includes('<JourneyRail'));
  assert.ok(PANEL.includes('<NextActionCard'));
  assert.ok(PANEL.includes('role="progressbar"'));
  assert.ok(PANEL.includes('aria-valuenow={progress}'));
  // No hardcoded dark panel / white text (breaks on a light shell).
  assert.ok(!PANEL.includes('#0f1214') && !PANEL.includes('text-white') && !PANEL.includes('emerald-200'));
  assert.ok(PANEL.includes("href: '/settings#whatsapp'"));
  assert.ok(PANEL.includes('href="/settings#meta-ads"'));
});

test('wizard: fake 10-step checklist is gone, status comes from real props', () => {
  assert.ok(!WIZARD.includes('10-Step CloseCraft HQ Launch Checklist'));
  assert.ok(WIZARD.includes('whatsappConnected ?'));
  assert.ok(WIZARD.includes('metaConnected ?'));
  assert.ok(WIZARD.includes('leadCount > 0'));
  assert.ok(ONBOARDING_PAGE.includes('userRole={member.role}'));
  assert.ok(ONBOARDING_PAGE.includes('whatsappConnected={whatsappConnected}'));
});

test('wizard: progress, focus management, role-aware copy', () => {
  assert.ok(WIZARD.includes('role="progressbar"'));
  assert.ok(WIZARD.includes('aria-valuetext'));
  assert.ok(WIZARD.includes('headingRef.current?.focus()'), 'focus must move to the new step heading');
  assert.ok(WIZARD.includes('{roleLabel(userRole)} setup'));
  assert.ok(!WIZARD.includes('Business Owner Onboarding'), 'admins are not business owners');
  assert.ok(WIZARD.includes('<JourneyRail'));
  assert.ok(WIZARD.includes('WIZARD_STEP_STAGE'));
});

test('wizard: options are real radios/toggles with labelled fields', () => {
  assert.ok((WIZARD.match(/role="radio"/g) || []).length >= 2, 'team size + intended use must be radios');
  assert.ok(WIZARD.includes('aria-checked={teamSize === opt.id}'));
  assert.ok(WIZARD.includes('aria-checked={primaryNeed === opt.id}'));
  assert.ok((WIZARD.match(/aria-pressed=/g) || []).length >= 8, 'chips and choices must expose pressed state');
  for (const id of ['ws-name', 'ws-industry', 'lead-name', 'lead-phone', 'lead-next-action']) {
    assert.ok(WIZARD.includes(`htmlFor="${id}"`), `missing label for ${id}`);
    assert.ok(WIZARD.includes(`id="${id}"`), `missing field id ${id}`);
  }
  // Growth services: real toggles, honest about not saving/charging.
  assert.ok(WIZARD.includes('aria-pressed={growthInterests.includes(svc.key)}'));
  assert.ok(WIZARD.includes('nothing is'));
  assert.ok(!WIZARD.includes('unlocks custom scoped proposals'), 'old overclaim must be gone');
});

test('wizard: error recovery offers retry and preserves answers', () => {
  assert.ok(WIZARD.includes('role="alert"'));
  assert.ok(WIZARD.includes('>Retry<') || WIZARD.includes('Retry\n'));
  assert.ok(WIZARD.includes('Retry saving'), 'autosave failure must surface with retry, not console-only');
  assert.ok(WIZARD.includes('Your entries are still in the form'));
  // Step 5 is not a dead end.
  assert.ok(WIZARD.includes('Go to Today'));
  assert.ok(WIZARD.includes('See it on Today'));
});

test('today: dominant next action, tab semantics, no alert(), productive empties', () => {
  assert.ok(TODAY.includes('todayNextAction({'));
  assert.ok(TODAY.includes('<NextActionCard'));
  assert.ok(TODAY.includes('role="tablist"'));
  assert.ok((TODAY.match(/role="tab"/g) || []).length >= 5);
  assert.ok(TODAY.includes('aria-selected='));
  assert.ok(!TODAY.includes('alert('), 'alert() must be replaced by inline feedback');
  assert.ok(TODAY.includes("role={feedbackMsg.type === 'error' ? 'alert' : 'status'}"));
  for (const label of ['Add a new enquiry', 'Recover older enquiries', "Back to today's follow-ups"]) {
    assert.ok(TODAY.includes(label) || TODAY.includes(label.replace("'", '&apos;')), `empty state action missing: ${label}`);
  }
  assert.ok(TODAY.includes('roleLabel(userRole)'), 'today header must be role-aware');
});

test('shell/nav: skip link, aria-current, Escape, labelled navs', () => {
  assert.ok(SHELL.includes('Skip to main content'));
  assert.ok(SHELL.includes('id="main-content"'));
  assert.ok(SHELL.includes("aria-current={isActive ? 'page' : undefined}"));
  assert.ok(SHELL.includes("e.key === 'Escape'"));
  assert.ok(SIDEBAR.includes('aria-label="Workspace"'));
  assert.ok(SIDEBAR.includes("aria-current={isActive ? 'page' : undefined}"));
  assert.ok(SIDEBAR.includes('sr-only'), 'nav counts need screen-reader text');
  assert.ok(HEADER.includes('aria-expanded={menuOpen}'));
});

test('header: org name bug fixed, honest alerts panel, no fake dot or toggles', () => {
  assert.ok(HEADER.includes('user?.organizationName'), 'layout passes organizationName, not organization.name');
  assert.ok(HEADER.includes('What alerts you'));
  assert.ok(HEADER.includes('Per-person notification preferences are not available yet'));
  assert.ok(!HEADER.includes('absolute top-2 right-2 w-2 h-2 rounded-full bg-primary'), 'permanent fake unread dot must be gone');
  assert.ok(HEADER.includes('Growth Services'));
  assert.ok(HEADER.includes('New Enquiry'));
});

test('layout + error boundary: light-safe tokens, retry with focus', () => {
  assert.ok(!LAYOUT.includes('text-white'), 'trial banners must not hardcode white text');
  assert.ok(!ERROR.includes('#0f1214') && !ERROR.includes('text-white'));
  assert.ok(ERROR.includes('role="alert"'));
  assert.ok(ERROR.includes('Retry this view'));
  assert.ok(ERROR.includes('retryRef.current?.focus()'));
  assert.ok(ERROR.includes('href="/today"'));
});

test('rail/card: 44px targets, focus rings, whose-move label', () => {
  assert.ok(RAIL.includes('min-h-11'));
  assert.ok(RAIL.includes('focus-visible:ring-2'));
  assert.ok(RAIL.includes('MOVE_OWNER_LABEL[nextAction.owner]'));
  assert.ok(RAIL.includes("aria-current={isCurrent ? 'step' : undefined}"));
});

test('architecture doc: stack, data flow, security, honest gaps', () => {
  for (const needle of [
    'Attract → Capture → Respond → Qualify → Book → Close-support → Retain',
    'PostgreSQL via Prisma',
    'Tenant isolation',
    'ENCRYPTION_KEY',
    'own WhatsApp Business number',
    'do not supply closers or setters',
    'notification',
    'zero new failures',
  ]) {
    assert.ok(DOC.includes(needle), `architecture doc missing: ${needle}`);
  }
});

const GUIDE = read('src/lib/onboarding/guide.ts');
const TOUR = read('src/components/onboarding/WalkthroughTour.tsx');
const CARDS = read('src/components/onboarding/GuideCards.tsx');

test('guide: plain-language definitions assume nothing', () => {
  for (const term of ['Enquiry (lead)', 'Qualify', 'Next action', 'Pipeline', 'Blocker (waiting on client)', 'DFY Qualified Pipeline Sprint', 'DSS Team Sprint']) {
    assert.ok(GUIDE.includes(`term: '${term}'`), `missing definition: ${term}`);
  }
  assert.ok(GUIDE.includes('never bundled'), 'DFY ad-spend honesty must be in the definition');
  assert.ok(GUIDE.includes('we do not supply closers or setters'));
  assert.ok(CARDS.includes('<details'), 'definitions must be expandable');
  assert.ok(CARDS.includes('id="definitions"'));
});

test('guide: checklist and milestones tick only from real state', () => {
  assert.ok(GUIDE.includes('export function setupChecklist'));
  assert.ok(GUIDE.includes('done: state.replyCount > 0'));
  assert.ok(GUIDE.includes('done: state.appointmentCount > 0'));
  assert.ok(GUIDE.includes('export function successMilestones'));
  assert.ok(GUIDE.includes('Next milestone') || CARDS.includes('Next milestone'));
  // Page supplies real counts with the Overview definitions.
  assert.ok(ONBOARDING_PAGE.includes("senderType: 'HUMAN'"));
  assert.ok(ONBOARDING_PAGE.includes("status: { not: 'CANCELLED' }"));
  assert.ok(CARDS.includes('role="progressbar"'));
});

test('guide: step-by-step tour with maximise tips, offered not forced', () => {
  assert.ok((GUIDE.match(/maximise:/g) || []).length >= 9, 'every tour step needs a maximise tip');
  for (const stage of ['Attract', 'Capture', 'Respond', 'Qualify', 'Book', 'Close-support', 'Retain']) {
    assert.ok(GUIDE.includes(stage), `tour missing stage ${stage}`);
  }
  assert.ok(TOUR.includes('Skip tour'));
  assert.ok(TOUR.includes('role="progressbar"'));
  assert.ok(TOUR.includes("e.key === 'Escape'"));
  assert.ok(TOUR.includes('localStorage'), 'completion remembered on-device');
  assert.ok(ONBOARDING_PAGE.includes('<WalkthroughTour'));
  assert.ok(TODAY.includes('/onboarding#tour'), 'Today must link new clients to the tour');
});

test('guide: DSS learning path plain, DSS intact, help links real', () => {
  for (const step of ['DSS Starter', 'DSS Sprint', 'DSS Team Sprint', 'certification gates']) {
    assert.ok(GUIDE.includes(step), `DSS path missing: ${step}`);
  }
  assert.ok(GUIDE.includes('8-week'), 'DSS is 8 weeks everywhere');
  assert.ok(CARDS.includes('href="/dss/dashboard"'));
  assert.ok(GUIDE.includes('https://wa.me/2349026365853'), 'support number must match the sidebar');
  assert.ok(GUIDE.includes("href: '/contact'"));
  assert.ok(CARDS.includes('Help centre'));
});
