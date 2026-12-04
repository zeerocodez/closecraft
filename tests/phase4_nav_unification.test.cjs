// Platform Upgrade Phase 4 — SaaS nav unification + dashboard priority-first
// (2026-12-04).
//
// Pins the Phase 4 model:
//  1. One nav model: the sidebar and the mobile bottom nav render the SAME
//     five primary destinations with the SAME labels, from one shared list
//     (src/components/layout/primaryNav.ts) — the surfaces cannot drift.
//  2. Everything else lives one level down under Grow / Insights / Setup,
//     and every pre-existing sidebar destination is still reachable.
//  3. The partner (external professional) variant mirrors its own sidebar
//     labels in its bottom nav, and shares the main nav's labels for the
//     destinations both roles can open.
//  4. The dashboard leads with a priority strip built from real data
//     (hot-lead count, overdue follow-ups, metrics.revenueAtRisk) placed
//     before the revenue metrics.
//  5. Settings is split into the tab structure the sidebar deep-links to,
//     with the #meta-ads and #whatsapp anchors preserved.
//  6. Inbox / Billing / Appointments render their empty states through
//     the shared EmptyState component.
const { describe, it } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

const EXPECTED_PRIMARIES = [
  ['/dashboard', 'Overview'],
  ['/inbox', 'Inbox'],
  ['/leads', 'Enquiries'],
  ['/pipeline', 'Pipeline'],
  ['/today', 'Follow-ups'],
];

describe('Phase 4: one nav model', () => {
  it('the shared primary list carries the five destinations in order', () => {
    const src = read('src/components/layout/primaryNav.ts');
    const pairs = [...src.matchAll(/href: '([^']+)', icon: '[^']+', label: '([^']+)'/g)].map(
      (m) => [m[1], m[2]]
    );
    assert.deepEqual(pairs, EXPECTED_PRIMARIES);
  });

  it('sidebar and bottom nav both render the shared primary list', () => {
    const sidebar = read('src/components/layout/Sidebar.tsx');
    const shell = read('src/components/layout/AppShell.tsx');
    assert.ok(sidebar.includes("from './primaryNav'"), 'sidebar imports the shared list');
    assert.ok(sidebar.includes('PRIMARY_NAV_ITEMS'), 'sidebar renders the shared list');
    assert.ok(shell.includes("from './primaryNav'"), 'AppShell imports the shared list');
    assert.ok(
      shell.includes('return PRIMARY_NAV_ITEMS'),
      'the workspace bottom nav returns the shared list verbatim'
    );
  });

  it('the old divergent bottom-nav labels are gone', () => {
    const shell = read('src/components/layout/AppShell.tsx');
    for (const stale of ["label: 'Command'", "label: 'Recover'", "label: 'Deliver'", "label: 'Hub'"]) {
      assert.ok(!shell.includes(stale), `AppShell still carries ${stale}`);
    }
  });

  it('everything else lives under Grow / Insights / Setup in the sidebar', () => {
    const sidebar = read('src/components/layout/Sidebar.tsx');
    for (const title of ["title: 'GROW'", "title: 'INSIGHTS'", "title: 'SETUP'"]) {
      assert.ok(sidebar.includes(title), `sidebar is missing the ${title} home`);
    }
    // No second-level destination was dropped in the regrouping.
    for (const href of [
      '/recovery',
      '/dashboard/analytics',
      '/rep',
      '/practice',
      '/commitments',
      '/services',
      '/team',
      '/dss/dashboard',
      '/settings',
      '/settings#meta-ads',
      '/billing',
    ]) {
      assert.ok(sidebar.includes(`href: '${href}'`), `sidebar lost the ${href} destination`);
    }
  });

  it('partner bottom nav mirrors the partner sidebar labels', () => {
    const sidebar = read('src/components/layout/Sidebar.tsx');
    const shell = read('src/components/layout/AppShell.tsx');
    for (const label of ['My Work', 'Growth Hub', 'Projects', 'Enquiries', 'Settings']) {
      assert.ok(sidebar.includes(`label: '${label}'`), `partner sidebar is missing ${label}`);
      assert.ok(shell.includes(`label: '${label}'`), `partner bottom nav is missing ${label}`);
    }
    // The shared destinations carry the main nav's labels in both variants.
    assert.ok(!sidebar.includes("label: 'Assigned Enquiries'"), 'pro nav uses the shared Enquiries label');
    assert.ok(!shell.includes("label: 'Assigned"), 'bottom nav carries no Assigned-* label set');
  });

  it('sidebar nav rows meet the 48px touch target', () => {
    const sidebar = read('src/components/layout/Sidebar.tsx');
    const rows = sidebar.match(/min-h-\[48px\]/g) || [];
    assert.ok(rows.length >= 3, 'master, partner and operator rows are all 48px');
  });
});

describe('Phase 4: dashboard priority-first', () => {
  it('the priority strip leads, before the revenue metrics', () => {
    const page = read('src/app/(saas)/dashboard/page.tsx');
    const strip = page.indexOf('Needs Attention Now');
    const metrics = page.indexOf('Revenue Collected');
    assert.ok(strip !== -1, 'dashboard renders the priority strip');
    assert.ok(metrics !== -1, 'dashboard still renders the revenue metrics');
    assert.ok(strip < metrics, 'the strip is placed before the metrics');
  });

  it('the strip is built from real data only', () => {
    const page = read('src/app/(saas)/dashboard/page.tsx');
    assert.ok(page.includes('metrics.revenueAtRisk'), 'revenue at risk comes from the metrics service');
    assert.ok(page.includes('metrics.openLeaks'), 'open leaks come from the metrics service');
    assert.ok(page.includes('nextActionDueAt: { lt: now }'), 'overdue follow-ups count past-due next actions');
    assert.ok(page.includes("status: { notIn: ['WON', 'LOST'] }"), 'closed leads are excluded from overdue follow-ups');
    assert.ok(page.includes("href=\"/today\""), 'overdue follow-ups link to the Follow-ups page');
    assert.ok(page.includes("href=\"/dashboard/revenue-engine\""), 'revenue at risk links to the revenue engine');
  });
});

describe('Phase 4: settings tabs + state adoption', () => {
  it('settings renders the tab structure with every section in a panel', () => {
    const page = read('src/app/(saas)/settings/page.tsx');
    assert.ok(page.includes("from './SettingsTabs'"), 'settings page uses SettingsTabs');
    for (const panel of ['workspace', 'qualification', 'ai-rules', 'integrations', 'plan', 'team', 'security']) {
      assert.ok(
        page.includes(`data-settings-panel="${panel}"`),
        `settings is missing the ${panel} panel`
      );
    }
    // The deep-link anchors the sidebar and guides rely on survive.
    assert.ok(page.includes('id="meta-ads"'), 'the #meta-ads anchor is preserved');
    assert.ok(page.includes('id="whatsapp"'), 'the #whatsapp anchor is preserved');
  });

  it('Inbox, Billing and Appointments render empty states via EmptyState', () => {
    const inbox = read('src/app/(saas)/inbox/InboxClient.tsx');
    const billing = read('src/components/billing/BillingClient.tsx');
    const appointments = read('src/app/(saas)/appointments/AppointmentsClient.tsx');
    for (const [name, src] of [['Inbox', inbox], ['Billing', billing], ['Appointments', appointments]]) {
      assert.ok(src.includes("from '@/components/ui/EmptyState'"), `${name} imports EmptyState`);
      assert.ok(src.includes('<EmptyState'), `${name} renders EmptyState`);
    }
    // The appointments empty state keeps its one next action.
    assert.ok(appointments.includes("label: 'Schedule Appointment'"), 'appointments empty state keeps its action');
    assert.ok(appointments.includes('setShowScheduleModal(true)'), 'the action still opens the schedule modal');
  });
});
