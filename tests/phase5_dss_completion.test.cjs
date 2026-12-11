// Platform Upgrade Phase 5 — DSS completion (2026-12-04).
//
// Pins the Phase 5 outcomes:
//  1. DSS admin sits on the shared design system: one header defined in
//     the admin layout (with the shared nav), no per-page header copies,
//     no serif wordmarks, no raw hex (the hex rule itself lives in the
//     Phase 2 scan, whose file set Phase 5 extended).
//  2. Admin honesty: no dead controls (Add Course / Create Course /
//     Add Module / Upload Resource / Create Scenario / per-row action
//     buttons with nowhere to go), no fabricated state (the unconditional
//     PUBLISHED badge, the hard-coded 0% / 0 stats, the non-functional
//     Global Settings card), and the previously dead search boxes and
//     filter tabs are wired.
//  3. Register confirmation (audit D3): the register form creates the
//     account through the platform's existing registration endpoint and
//     ends in a confirmation state that says what the student registered
//     for and what happens next — including that enrolment activates on
//     confirmed payment, not on registration.
//  4. The cosmetic nits: "Module 010/011/012" zero-padding, the
//     "1 Lessons" count on single-lesson modules, and the admin course
//     price rendered as "$150000" instead of a formatted ₦ figure.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('phase 5 tokens are homed in globals.css at their exact values', () => {
  const css = read('src/app/globals.css');
  for (const token of [
    '--color-dss-card: #121C1A',
    '--color-dss-inset: #0A0D12',
    '--color-dss-field: #161B22',
    '--color-dss-raised: #1A2624',
    '--color-dss-amber: #F59E0B',
    '--color-accent-deep-hover: #2E9C8F',
    '--color-dss-green: #2EA043',
    '--color-dss-green-hover: #3FB950',
    '--color-dss-mint: #6AD6A7',
    '--color-dss-ink: #050B1A',
    '--color-brand-deep: #15352F',
  ]) {
    assert.ok(css.includes(token), `globals.css is missing Phase 5 token ${token}`);
  }
});

test('dss admin: the header is defined once, in the layout, with the shared nav', () => {
  const layout = read('src/app/dss/admin/layout.tsx');
  assert.ok(layout.includes('DSSAdminNav'), 'admin layout must render the shared admin nav');
  assert.ok(layout.includes('Faculty Portal'), 'admin layout carries the single portal title');

  const nav = read('src/app/dss/admin/DSSAdminNav.tsx');
  for (const href of [
    '/dss/admin',
    '/dss/admin/students',
    '/dss/admin/resources',
    '/dss/admin/roleplays',
    '/dss/admin/campaigns',
    '/dss/admin/emails',
  ]) {
    assert.ok(nav.includes(`href: '${href}'`), `admin nav must link ${href}`);
  }
  assert.ok(nav.includes('min-h-[48px]'), 'admin nav rows must meet the 48px touch step');

  // No admin page keeps its own header copy or serif wordmark.
  for (const page of [
    'src/app/dss/admin/page.tsx',
    'src/app/dss/admin/students/page.tsx',
    'src/app/dss/admin/resources/page.tsx',
    'src/app/dss/admin/roleplays/page.tsx',
    'src/app/dss/admin/campaigns/page.tsx',
    'src/app/dss/admin/emails/page.tsx',
  ]) {
    const src = read(page);
    assert.ok(!src.includes('font-serif'), `${page} must not use the off-system serif`);
    assert.ok(!src.includes('<header'), `${page} must not inline its own header`);
  }
});

test('dss admin curriculum: dead controls and fabricated state are gone', () => {
  const page = read('src/app/dss/admin/page.tsx');
  for (const dead of ['Add Course', 'Create Course', 'Add Module', 'PUBLISHED', 'Global Settings', 'AI Grading Strictness']) {
    assert.ok(!page.includes(dead), `curriculum page must not contain "${dead}"`);
  }
  // The hard-coded stats are real queries now. Re-pinned 11 Dec 2026
  // (bird's-eye overview): aggregates moved to the admin-overview
  // service; the page renders them, the service queries the records.
  const overview = read('src/lib/dss/admin-overview.ts');
  assert.ok(page.includes('getDssAdminOverview'), 'page must render the bird\'s-eye overview');
  assert.ok(overview.includes('certificationAttempt.count'), 'certifications must come from CertificationAttempt');
  assert.ok(overview.includes('lessonProgress.count'), 'lesson completion must come from LessonProgress');
  assert.ok(overview.includes('dssTuitionPlan.findMany'), 'money must come from tuition plan records');
});

test('dss admin curriculum: the course price is formatted in its own currency', () => {
  const page = read('src/app/dss/admin/page.tsx');
  assert.ok(page.includes('Intl.NumberFormat'), 'price must be formatted with Intl.NumberFormat');
  assert.ok(page.includes('formatCoursePrice'), 'price formatting must go through formatCoursePrice');
  assert.ok(!page.includes('${course.price'), 'the raw "$150000" price rendering must not return');
});

test('dss admin students: search is wired and the dead row action is gone', () => {
  const page = read('src/app/dss/admin/students/page.tsx');
  assert.ok(!page.includes('ChevronRight'), 'the dead per-row chevron action must not return');
  assert.ok(page.includes('StudentsTable'), 'students page must render the client table');

  const table = read('src/app/dss/admin/students/StudentsTable.tsx');
  assert.ok(table.includes('useState'), 'students table must hold the search state');
  assert.ok(table.includes('onChange'), 'students search input must be wired');
  assert.ok(table.includes('No students match'), 'students search needs a no-match state');
});

test('dss admin resources: tabs and search are wired; upload/settings dead controls are gone', () => {
  const page = read('src/app/dss/admin/resources/page.tsx');
  const table = read('src/app/dss/admin/resources/ResourcesTable.tsx');
  assert.ok(!page.includes('Upload Resource') && !table.includes('Upload Resource'), 'no resource-create path exists, so no upload control');
  assert.ok(!table.includes('Settings'), 'the dead per-row settings gear must not return');
  assert.ok(table.includes("setTab('unassigned')"), 'the Unassigned tab must filter');
  assert.ok(table.includes('onChange'), 'resources search input must be wired');
});

test('dss admin roleplays: the false empty state is replaced by the real scenario catalogue', () => {
  const page = read('src/app/dss/admin/roleplays/page.tsx');
  assert.ok(!page.includes('No AI Scenarios configured'), 'the hard-coded false empty state must not return');
  assert.ok(!page.includes('Create Scenario'), 'the dead create button must not return');
  assert.ok(page.includes('listAuthorisedScenarios'), 'the page must list the authorised scenarios');
});

test('register: the form creates a real account and ends in an honest confirmation', () => {
  const page = read('src/app/dss/register/page.tsx');
  assert.ok(!page.includes('action="/dss/dashboard"'), 'the facade form action must not return');
  assert.ok(!page.includes('Create Account & Enter Portal'), 'the false instant-entry promise must not return');
  assert.ok(page.includes("'/api/auth/register'"), 'register must post to the existing registration endpoint');
  assert.ok(page.includes('Account created'), 'register must render a confirmation state');
  assert.ok(page.includes('What happens next'), 'confirmation must state what happens next');
  assert.ok(
    page.includes('enrolment activates') || page.includes('enrollment activates'),
    'confirmation must state that enrolment activates on confirmed payment, not on registration'
  );
  assert.ok(page.includes('Verify your email'), 'confirmation must route to email verification');
  assert.ok(page.includes('DSS_PRODUCTS'), 'route options must come from the canonical product catalogue');
});

test('nits: module labels are not zero-padded and lesson counts are pluralized', () => {
  const coursePage = read('src/app/dss/(trainee)/courses/[slug]/page.tsx');
  assert.ok(!coursePage.includes('Module 0{'), 'the "Module 010" zero-padding must not return');
  assert.ok(coursePage.includes('Module {mod.orderIndex + 1}'), 'module label must be the plain module number');
  assert.ok(coursePage.includes("=== 1 ? 'Lesson' : 'Lessons'"), 'single-lesson modules must read "1 Lesson"');

  const modulePage = read('src/app/dss/(trainee)/module/[id]/page.tsx');
  assert.ok(!modulePage.includes('Lesson 0{'), 'the "Lesson 0N" zero-padding must not return');

  const admin = read('src/app/dss/admin/page.tsx');
  assert.ok(admin.includes("=== 1 ? 'Lesson' : 'Lessons'"), 'admin module rows must pluralize the lesson count');
});

test('public remainder: the shared DSS header/footer pattern is adopted', () => {
  for (const page of [
    'src/app/dss/register/page.tsx',
    'src/app/dss/apply/page.tsx',
    'src/app/dss/clinic/page.tsx',
    'src/app/dss/verify/page.tsx',
    'src/app/dss/verify/[code]/page.tsx',
  ]) {
    const src = read(page);
    assert.ok(src.includes('DSSPublicHeader'), `${page} must render the shared DSS public header`);
    assert.ok(src.includes('DSSPublicFooter'), `${page} must render the shared DSS public footer`);
    assert.ok(!src.includes('font-serif'), `${page} must not use the off-system serif`);
  }
  const header = read('src/components/dss/DSSPublicHeader.tsx');
  assert.ok(header.includes('Apply for the Sprint'), 'shared header keeps the one primary CTA');
  assert.ok(header.includes('Student Login'), 'shared header keeps the student login link');
  assert.ok(header.includes('min-h-[48px]'), 'shared header mobile rows must meet the 48px touch step');
});

test('trainee area: serif is retired across the trainee pages', () => {
  for (const page of [
    'src/app/dss/(trainee)/dashboard/page.tsx',
    'src/app/dss/(trainee)/courses/page.tsx',
    'src/app/dss/(trainee)/courses/[slug]/page.tsx',
    'src/app/dss/(trainee)/module/[id]/page.tsx',
    'src/app/dss/(trainee)/roleplay/page.tsx',
    'src/app/dss/(trainee)/examinations/page.tsx',
  ]) {
    assert.ok(!read(page).includes('font-serif'), `${page} must not use the off-system serif`);
  }
});
