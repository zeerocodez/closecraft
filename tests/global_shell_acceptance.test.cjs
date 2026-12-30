const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

describe('CloseCraft Phase 3: Global Application Shell Acceptance Tests', () => {
  const layoutDir = path.join(__dirname, '..', 'src', 'components', 'layout');
  const authDir = path.join(__dirname, '..', 'src', 'app', '(auth)');

  test('1. WorkspaceHeader incorporates ProductSwitcher and contextual action triggers', () => {
    const headerPath = path.join(layoutDir, 'WorkspaceHeader.tsx');
    assert.ok(fs.existsSync(headerPath), 'WorkspaceHeader.tsx must exist');
    const content = fs.readFileSync(headerPath, 'utf-8');

    assert.ok(content.includes('ProductSwitcher'), 'Header must integrate ProductSwitcher');
    assert.ok(content.includes('getActiveProduct'), 'Header must derive active product context');
    assert.ok(content.includes('Growth Services'), 'CloseCraft context action must be present');
    assert.ok(content.includes('New Enquiry'), 'Revenue Engine context action must be present');
    assert.ok(content.includes('My Learning'), 'DSS context action must be present');
    assert.ok(content.includes('signOut'), 'User profile menu must support sign out');
  });

  test('2. Sidebar renders the shared CloseCraft navigation; trainee nav lives only in TraineeNavClient', () => {
    const sidebarPath = path.join(layoutDir, 'Sidebar.tsx');
    assert.ok(fs.existsSync(sidebarPath), 'Sidebar.tsx must exist');
    const content = fs.readFileSync(sidebarPath, 'utf-8');

    // RE-PINNED 2026-12-06 (simplicity audit Finding 14): the Sidebar's
    // DSS branch was unreachable dead code (this shell mounts only under
    // the (saas) layout, which never serves /dss paths) carrying a
    // divergent label set. It was deleted; TraineeNavClient is the
    // single trainee-nav truth. The old assertions on
    // getActiveProduct(pathname) and '/dss/courses' in Sidebar pinned
    // that dead branch and are replaced by absence assertions.
    assert.ok(!content.includes('Courses & Syllabus'), 'Sidebar must not carry the dead DSS nav branch');
    assert.ok(!content.includes('My Learning'), 'Sidebar must not carry the dead DSS nav labels');
    assert.ok(content.includes('/growth/projects'), 'CloseCraft projects link must exist');
    assert.ok(content.includes('/services'), 'CloseCraft services catalogue link must exist');
    // Phase 4 (2026-12-04): the Enquiries and Pipeline destinations moved
    // into the shared primary list the sidebar renders — asserted there.
    const primaryNav = fs.readFileSync(path.join(layoutDir, 'primaryNav.ts'), 'utf-8');
    assert.ok(primaryNav.includes('/leads'), 'Revenue Engine enquiries link must exist');
    assert.ok(primaryNav.includes('/pipeline'), 'Revenue Engine pipeline link must exist');
    assert.ok(content.includes('PRIMARY_NAV_ITEMS'), 'Sidebar must render the shared primary list');
    assert.ok(content.includes('/dss/dashboard'), 'DSS link must exist in the Grow section');
    const traineeNav = fs.readFileSync(
      path.join(__dirname, '..', 'src', 'app', 'dss', '(trainee)', 'TraineeNavClient.tsx'),
      'utf-8'
    );
    assert.ok(traineeNav.includes('/dss/courses'), 'TraineeNavClient must own the trainee courses link');
    assert.ok(content.includes('isOperator'), 'Sidebar must guard Operator Queue with isOperator');
    assert.ok(content.includes('EXTERNAL_PROFESSIONAL'), 'Sidebar must provide dedicated Partner hub');
  });

  test('3. AppShell provides product-aware mobile navigation bar and backdrop overlay', () => {
    const shellPath = path.join(layoutDir, 'AppShell.tsx');
    assert.ok(fs.existsSync(shellPath), 'AppShell.tsx must exist');
    const content = fs.readFileSync(shellPath, 'utf-8');

    // RE-PINNED 2026-12-06 (simplicity audit Finding 14): AppShell's DSS
    // bottom-nav branch was unreachable dead code with a third,
    // divergent label set; it was deleted. The old assertion on
    // getActiveProduct pinned that branch and is replaced by an
    // absence assertion.
    assert.ok(!content.includes("label: 'Certs'"), 'AppShell must not carry the dead DSS bottom-nav branch');
    assert.ok(content.includes('md:hidden fixed bottom-0'), 'Mobile bottom navigation must be present');
    assert.ok(content.includes('isMobile && isSidebarOpen'), 'Mobile backdrop overlay must exist');
    assert.ok(content.includes('pb-safe'), 'Mobile nav must handle iOS safe area');
  });

  test('4. Login page defaults post-auth redirect to /dashboard and uses modern Lucide icons', () => {
    const loginPath = path.join(authDir, 'login', 'page.tsx');
    assert.ok(fs.existsSync(loginPath), 'login/page.tsx must exist');
    const content = fs.readFileSync(loginPath, 'utf-8');

    // RE-PINNED 2026-12-30 (full live launch): the old assertion matched the
    // AI Startup Challenge demo handler's redirect line; that demo sign-in
    // was removed. Real login defaults workspace members to /dashboard.
    assert.ok(content.includes("let destination = '/dashboard'"), 'Login must default to /dashboard');
    assert.ok(content.includes("signIn('credentials'"), 'Login must support credentials');
    assert.ok(content.includes("signIn('google'"), 'Login must support Google Workspace SSO');
  });
});

