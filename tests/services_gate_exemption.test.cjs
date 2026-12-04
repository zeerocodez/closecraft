// Services gate exemption (Emmanuel's decision, 2026-12-04 — "Use your
// recommendation for the services gate").
//
// The /services directory is public marketing content, but the route is
// owned by the (saas) group, whose layout gated it to /login for every
// logged-out visitor — while every marketing surface links to it. The
// exemption is scoped to exactly that one path:
//
//  1. src/proxy.ts stamps the true request path on `x-pathname` for
//     every page request, so the header can never be client-forged to
//     widen the exemption.
//  2. The (saas) layout returns the /services children bare (no
//     AppShell) only when there is no session AND the stamped path is
//     exactly '/services'. Every other route keeps the /login gate,
//     the organisation gate, and the approval gate, byte for byte.
//  3. The page's authenticated branch (organisation marketplace) is
//     untouched; its public branch renders ServicesDirectoryClient,
//     which reads only the static growth-services catalogue — no
//     tenant-scoped data.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

const proxy = read('src/proxy.ts');
const layout = read('src/app/(saas)/layout.tsx');
const page = read('src/app/(saas)/services/page.tsx');
const directory = read('src/components/growth/ServicesDirectoryClient.tsx');

test('proxy stamps the true pathname on every page request', () => {
  assert.ok(proxy.includes('export function proxy'), 'proxy is exported');
  assert.ok(
    proxy.includes("requestHeaders.set('x-pathname', request.nextUrl.pathname)"),
    'x-pathname is overwritten from nextUrl, never passed through from the client',
  );
  assert.ok(
    proxy.includes('NextResponse.next({ request: { headers: requestHeaders } })'),
    'the stamped headers are forwarded to the route',
  );
  assert.ok(proxy.includes('matcher'), 'proxy is path-matched');
  assert.ok(proxy.includes('_next/static'), 'framework assets are excluded from the matcher');
  assert.ok(!proxy.includes('redirect('), 'proxy never redirects — the gate stays in the layout');
  assert.ok(!proxy.includes("from '@/lib/auth'"), 'proxy imports no auth library');
  assert.ok(!proxy.includes('next-auth'), 'proxy performs no session handling of its own');
});

test('saas layout exempts exactly /services for logged-out visitors', () => {
  assert.ok(layout.includes("from 'next/headers'"), 'layout reads request headers');
  assert.ok(layout.includes("(await headers()).get('x-pathname')"), 'layout reads the stamped pathname');
  assert.ok(layout.includes("pathname === '/services'"), 'the exemption is an exact path match');
  assert.ok(!layout.includes("startsWith('/services')"), 'no prefix match that could widen the exemption');
  assert.ok(layout.includes('return <>{children}</>;'), 'the exempted route renders without the SaaS shell');
});

test('the gate is otherwise unchanged', () => {
  assert.ok(layout.includes("redirect('/login')"), 'logged-out visitors still redirect to /login');
  // Dated re-pin (2026-12-04): the student-only account build landed
  // after this pin was written and deliberately changed the
  // signed-in-without-an-organisation branch — student-only DSS
  // accounts now land on their student hub instead of /login. That
  // branch requires a session, so it never intersects this build's
  // logged-out exemption; the pin now asserts the settled behaviour.
  assert.ok(layout.includes('redirect("/dss/dashboard")'), 'signed-in student-only accounts land on the DSS hub (student-only build)');
  assert.ok(layout.includes("redirect('/pending-approval')"), 'unapproved organisations still redirect to /pending-approval');
  assert.ok(layout.includes('<AppShell user={userWithRole}>'), 'authenticated routes still render inside AppShell');
  assert.ok(layout.includes('getOrCreateWorkspaceSubscription'), 'subscription lookup still runs for gated routes');
});

test('services page branches are untouched', () => {
  assert.ok(page.includes('if (!session?.user?.id || !organizationId)'), 'the public branch condition is unchanged');
  assert.ok(page.includes('return <ServicesDirectoryClient />;'), 'the public branch still renders the directory');
  assert.ok(page.includes('getServiceCatalogue'), 'the organisation marketplace branch still loads the catalogue');
  assert.ok(page.includes('<ServicesClient'), 'the organisation marketplace branch still renders ServicesClient');
  assert.ok(page.includes('where: { organizationId }'), 'marketplace queries stay scoped to the session organisation');
});

test('the public directory reads no tenant data', () => {
  assert.ok(directory.includes("from '@/lib/growth/services'"), 'directory data is the static growth-services catalogue');
  assert.ok(!directory.includes('@/lib/db'), 'directory never imports the database');
  assert.ok(!directory.includes('prisma'), 'directory never touches Prisma');
  assert.ok(!directory.includes('organizationId'), 'directory has no concept of a tenant organisation');
  assert.ok(!directory.includes('fetch('), 'directory fetches nothing server- or client-side');
});
