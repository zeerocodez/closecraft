// Platform Upgrade Phase 2 — One design system (2026-12-04).
//
// Pins the Phase 2 foundations:
//  1. globals.css is the single token source (the marketing group's
//     private landing.css is deleted; its shell variables are aliases).
//  2. The token-only rule going forward: a raw-hex scan over the exact
//     file set this phase touched. The set is pinned on purpose — the
//     legacy repo still carries hex elsewhere, and widening the scan is
//     later-phase work; files edited in future phases join the set then.
//  3. The ui kit gaps filled once: Section, PageHeader, StatCard.
//  4. The shared shells sit on tokens and the §1.1 scale.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

// The audited file set for the raw-hex scan: every component file Phase 2
// created or edited. Keep this list exact — it is the scan's scope.
// Phase 3 (2026-12-04) appended its created/edited files per the rule in
// the header comment: the pricing split pages and the two pricing
// sections (tokenized with exact-value mkt-* tokens).
// Phase 5 (2026-12-04) appended the DSS completion set: the DSS admin
// pages and their new client tables/nav, the trainee area pages, the DSS
// public remainder (register, apply, clinic, verify, affiliate) and the
// shared DSS public header/footer components — all tokenized with
// exact-value tokens homed in globals.css (dss-card, dss-field, dss-ink,
// dss-green, brand-deep, …). The Phase 0 landing client
// (src/app/dss/DSSLandingClient.tsx) keeps its own bespoke sections and
// stays outside the set, as before.
const SCANNED_FILES = [
  'src/components/marketing/MarketingHeader.tsx',
  'src/components/marketing/MarketingFooter.tsx',
  'src/components/layout/AppShell.tsx',
  'src/app/dss/(trainee)/TraineeNavClient.tsx',
  'src/app/dss/admin/layout.tsx',
  'src/components/ui/Section.tsx',
  'src/components/ui/PageHeader.tsx',
  'src/components/ui/StatCard.tsx',
  'src/app/(marketing)/pricing/page.tsx',
  'src/app/(marketing)/pricing/services/page.tsx',
  'src/components/landing/HomepagePricingSection.tsx',
  'src/components/landing/ServicesPricingSection.tsx',
  // Platform Upgrade Phase 4 (2026-12-04) appended the SaaS shell and
  // dashboard files it edited and made token-clean (the sidebar's last
  // raw hex became the --color-sidebar-deep token). The settings page and
  // the Inbox/Billing/Appointments clients keep legacy hex and stay out
  // of the set, per the header rule.
  'src/components/layout/Sidebar.tsx',
  'src/app/(saas)/dashboard/page.tsx',
  'src/app/(saas)/settings/SettingsTabs.tsx',
  // Phase 5 — DSS admin
  'src/app/dss/admin/DSSAdminNav.tsx',
  'src/app/dss/admin/page.tsx',
  'src/app/dss/admin/SprintLoaderPanel.tsx',
  'src/app/dss/admin/students/page.tsx',
  'src/app/dss/admin/students/StudentsTable.tsx',
  'src/app/dss/admin/students/CompEnrolmentPanel.tsx',
  'src/app/dss/admin/resources/page.tsx',
  'src/app/dss/admin/resources/ResourcesTable.tsx',
  'src/app/dss/admin/roleplays/page.tsx',
  'src/app/dss/admin/campaigns/page.tsx',
  'src/app/dss/admin/emails/page.tsx',
  'src/app/dss/admin/emails/EmailPreviewClient.tsx',
  // Phase 5 — DSS trainee area
  'src/app/dss/(trainee)/layout.tsx',
  'src/app/dss/(trainee)/dashboard/page.tsx',
  'src/app/dss/(trainee)/courses/page.tsx',
  'src/app/dss/(trainee)/courses/[slug]/page.tsx',
  'src/app/dss/(trainee)/courses/[slug]/modules/[moduleId]/page.tsx',
  'src/app/dss/(trainee)/module/[id]/page.tsx',
  'src/app/dss/(trainee)/module/[id]/WatchBlock.tsx',
  'src/app/dss/(trainee)/analytics/page.tsx',
  'src/app/dss/(trainee)/ask/page.tsx',
  'src/app/dss/(trainee)/assignments/page.tsx',
  'src/app/dss/(trainee)/certificates/page.tsx',
  'src/app/dss/(trainee)/examinations/page.tsx',
  'src/app/dss/(trainee)/messages/page.tsx',
  'src/app/dss/(trainee)/resources/page.tsx',
  'src/app/dss/(trainee)/roleplay/page.tsx',
  'src/app/dss/(trainee)/roleplay/review/[id]/page.tsx',
  'src/app/dss/(trainee)/roleplay/session/[id]/page.tsx',
  'src/app/dss/(trainee)/roleplay/session/new/page.tsx',
  'src/app/dss/(trainee)/settings/page.tsx',
  // Phase 5 — DSS public remainder + shared public chrome
  'src/components/dss/DSSPublicHeader.tsx',
  'src/components/dss/DSSPublicFooter.tsx',
  'src/app/dss/register/page.tsx',
  'src/app/dss/apply/page.tsx',
  'src/app/dss/clinic/page.tsx',
  'src/app/dss/verify/page.tsx',
  'src/app/dss/verify/[code]/page.tsx',
  'src/app/dss/affiliate/page.tsx',
  'src/app/dss/affiliate/dashboard/page.tsx',
  'src/app/(marketing)/services/dss/DSSProductClient.tsx',
];

const HEX = /#[0-9a-fA-F]{3,8}\b/;

test('globals.css is the single token source for the marketing system', () => {
  const css = read('src/app/globals.css');
  // tokens are emitted on :root (not inlined) so component CSS can
  // reference them with var()
  assert.match(css, /^@theme \{/m);
  // RE-PINNED (LIO light-theme homepage redesign, 2026-12-06): the
  // marketing (mk) tokens are emitted via ONE @theme inline block so
  // they can resolve through the --mk-* runtime variables — that is
  // what makes the light/dark theme switch possible without a second
  // stylesheet. The rest of the system (brand, dss, SaaS) stays in the
  // static @theme block above; globals.css remains the single source.
  assert.ok(css.includes('@theme inline'), 'the mk theme tokens resolve through runtime variables');
  // the tokens the consolidation homed
  for (const token of [
    '--color-accent-deep: #248277',
    '--color-brand-paper: #0B1117',
    '--color-brand-muted: #A7B7C7',
    '--color-brand-faint: #8A9CAE',
    '--color-brand-amber: #F5BF65',
    '--color-brand-teal-light: #5CD4C3',
    '--color-dss-canvas: #161A1D',
    '--color-dss-panel: #0F1214',
  ]) {
    assert.ok(css.includes(token), `globals.css is missing token ${token}`);
  }
  // The Phase 2/3 mkt-* ramp no longer carries literal values: every
  // mkt token is a pointer at the themed --mk-* variables, whose light
  // values are the .mkt-scope defaults and whose dark values sit under
  // the data-mkt-theme="dark" selector (2026-12-06 redesign).
  for (const token of [
    '--color-mkt-panel: var(--mk-surface)',
    '--color-mkt-raised: var(--mk-raised)',
    '--color-mkt-drawer: var(--mk-canvas)',
    '--color-mkt-line: var(--mk-line)',
    '--mk-canvas: #FAFAFA',
    '--mk-ink: #121212',
    'html[data-mkt-theme="dark"] .mkt-scope',
  ]) {
    assert.ok(css.includes(token), `globals.css is missing themed token ${token}`);
  }
  // the retired private palette no longer exists as literal definitions
  assert.ok(!css.includes('--ink: #F3F7FA'), 'landing-shell --ink must be a token alias, not a literal');
  assert.ok(css.includes('--ink: var(--color-brand-ink)'), 'landing-shell --ink must alias brand-ink');
  assert.ok(
    !fs.existsSync(path.join(root, 'src/app/(marketing)/landing.css')),
    'landing.css must stay deleted'
  );
});

test('raw-hex scan: the Phase 2 file set is token-only', () => {
  for (const file of SCANNED_FILES) {
    const src = read(file);
    const hit = src.match(HEX);
    assert.ok(!hit, `${file} contains raw hex ${hit && hit[0]} — use a globals.css token`);
  }
});

test('ui kit: Section, PageHeader and StatCard exist and are exported', () => {
  const index = read('src/components/ui/index.ts');
  for (const name of ['Section', 'PageHeader', 'StatCard']) {
    assert.ok(fs.existsSync(path.join(root, `src/components/ui/${name}.tsx`)), `${name}.tsx missing`);
    assert.ok(index.includes(`from './${name}'`), `index.ts must export ${name}`);
    const src = read(`src/components/ui/${name}.tsx`);
    assert.ok(src.includes(`export const ${name}`), `${name} must be a named export`);
    assert.ok(src.includes(`export default ${name}`), `${name} must have a default export`);
  }
});

test('ui kit: the new components encode the §1.1 scale', () => {
  const section = read('src/components/ui/Section.tsx');
  assert.ok(section.includes('py-12 md:py-16'), 'Section must use 48/64 section padding');
  const header = read('src/components/ui/PageHeader.tsx');
  assert.ok(header.includes('text-[2rem] md:text-[2.5rem]'), 'PageHeader display step must be 32/40');
  assert.ok(header.includes('text-[1.75rem] md:text-[2rem]'), 'PageHeader H1 step must be 28/32');
  const stat = read('src/components/ui/StatCard.tsx');
  assert.ok(stat.includes("from './Card'"), 'StatCard must build on the kit Card');
});

test('shells sit on tokens', () => {
  // RE-PINNED (LIO light-theme redesign, 2026-12-06): the marketing
  // shells now sit on the themed mk tokens (light default, dark behind
  // the header toggle) instead of the Phase 2 dark-only mkt literals.
  // The DSS shells below are untouched by the redesign and keep their
  // original pins.
  const header = read('src/components/marketing/MarketingHeader.tsx');
  for (const cls of ['border-mk-line', 'bg-mk-surface', 'bg-mk-raised', 'bg-mk-accent-soft', 'text-mk-on-accent']) {
    assert.ok(header.includes(cls), `MarketingHeader must use ${cls}`);
  }
  const footer = read('src/components/marketing/MarketingFooter.tsx');
  assert.ok(footer.includes('bg-mk-surface'), 'MarketingFooter must use the mk surface token');
  assert.ok(footer.includes('border-mk-line'), 'MarketingFooter must use the mk-line token');

  // RE-PINNED (DSS student-experience rebuild, 2026-12-11): Emmanuel's
  // almost-clear directive moved the trainee shell onto the student
  // token set (near-white canvas, logo navy, sparing electric blue).
  const trainee = read('src/app/dss/(trainee)/TraineeNavClient.tsx');
  for (const cls of ['dss-student', 'bg-student-surface', 'bg-student-blue-soft', 'text-student-navy', 'border-student-line']) {
    assert.ok(trainee.includes(cls), `TraineeNavClient must use ${cls}`);
  }
  assert.ok(!trainee.includes('font-serif'), 'trainee shell brand text must not use the off-system serif');

  const adminLayout = read('src/app/dss/admin/layout.tsx');
  assert.ok(adminLayout.includes('bg-canvas'), 'DSS admin layout must sit on the canvas token');
  assert.ok(adminLayout.includes('font-sans'), 'DSS admin layout must use the platform sans');
});

test('shells apply the §1.1 touch and caption steps', () => {
  const header = read('src/components/marketing/MarketingHeader.tsx');
  assert.ok(header.includes('min-h-[48px]'), 'marketing drawer rows / hamburger must meet the 48px touch step');
  assert.ok(!header.includes('text-[11px]'), 'marketing header must not use off-scale 11px text');
  const footer = read('src/components/marketing/MarketingFooter.tsx');
  assert.ok(!footer.includes('text-[11px]'), 'marketing footer must not use off-scale 11px text');
  const appShell = read('src/components/layout/AppShell.tsx');
  assert.ok(!appShell.includes('text-[10px]'), 'AppShell bottom-nav labels must be at the caption step');
  const trainee = read('src/app/dss/(trainee)/TraineeNavClient.tsx');
  assert.ok(trainee.includes('min-h-[48px]'), 'trainee nav rows must meet the 48px touch step');
});
