/**
 * DSS admin colour cards + mobile-first acceptance (11 Dec 2026).
 * Emmanuel: "this admin is boring. add colour cards" and "make the
 * admin dashboard mobile first". Also pins the contrast fix: overview
 * cards used student-* tokens outside .dss-student, so the variables
 * were undefined and numbers rendered near-white on white.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('admin scope defines student tokens and light remaps (contrast fix)', () => {
  const css = read('src/app/globals.css');
  const scope = css.slice(css.indexOf('.dss-admin {'), css.indexOf('.dss-admin ::selection'));
  assert.match(scope, /--student-navy: #0A2E6E/);
  assert.match(scope, /--student-canvas: #F7FAFC/);
  assert.match(scope, /--color-on-surface: #0A2E6E/);
  assert.match(scope, /--color-dss-canvas: #F7FAFC/);
  assert.match(scope, /color-scheme: light/);
});

test('admin shell is light, mobile-first, dark-text logo', () => {
  const layout = read('src/app/dss/admin/layout.tsx');
  assert.match(layout, /dss-admin/);
  assert.match(layout, /theme="dark"/);
  assert.match(layout, /min-h-\[44px\]/);
  const nav = read('src/app/dss/admin/DSSAdminNav.tsx');
  assert.match(nav, /rounded-full/);
  assert.match(nav, /min-h-\[48px\]/);
  // Superseded 11 Dec 2026 (Emmanuel: "Put the tabs in a hamburger"):
  // phones get a hamburger menu naming the current section instead of
  // the thumb-scroll chip row; desktop keeps the chips.
  assert.match(nav, /aria-expanded/);
  assert.doesNotMatch(nav, /overflow-x-auto/);
});

test('overview cards carry the five section colour tones', () => {
  const page = read('src/app/dss/admin/page.tsx');
  for (const tone of ['people', 'money', 'learning', 'completion', 'outcomes']) {
    assert.match(page, new RegExp(`${tone}: 'from-`));
    assert.match(page, new RegExp(`tone="${tone}"`));
  }
  // Numbers are white on saturated gradients, never near-white on white.
  assert.match(page, /text-4xl font-extrabold tracking-tight text-white/);
  assert.doesNotMatch(page, /bg-white p-4 shadow-sm/);
});

test('no invisible white headings remain on light admin surfaces', () => {
  const files = [
    'src/app/dss/admin/assessments/page.tsx',
    'src/app/dss/admin/campaigns/page.tsx',
    'src/app/dss/admin/emails/page.tsx',
    'src/app/dss/admin/help-room/page.tsx',
    'src/app/dss/admin/placement/page.tsx',
    'src/app/dss/admin/resources/page.tsx',
    'src/app/dss/admin/roleplays/page.tsx',
    'src/app/dss/admin/students/page.tsx',
    'src/app/dss/admin/students/StudentsTable.tsx',
    'src/app/dss/admin/resources/ResourcesTable.tsx',
  ];
  for (const file of files) {
    assert.doesNotMatch(read(file), /font-(?:bold|extrabold) text-white/, file);
  }
});

test('admin tables become cards on mobile', () => {
  for (const file of [
    'src/app/dss/admin/students/StudentsTable.tsx',
    'src/app/dss/admin/resources/ResourcesTable.tsx',
    'src/app/dss/admin/roleplays/page.tsx',
  ]) {
    const src = read(file);
    assert.match(src, /md:hidden/, file);
    assert.match(src, /hidden[^"]*md:(?:block|table)/, file);
  }
});

test('loader result counts are truthful and unambiguous', () => {
  require('tsx/cjs');
  const { formatLoaderSummary } = require('../src/lib/dss/loader-message.ts');
  // Emmanuel's 15:21 screenshot case: 0 modules changed, all 24 lessons refreshed.
  const refreshed = formatLoaderSummary('Sprint', {
    created: { modules: 0, lessons: 0 },
    updated: { modules: 0, lessons: 24 },
    unchanged: { modules: 12, lessons: 0 },
    totals: { modules: 12, lessons: 24 },
  });
  assert.match(refreshed, /24 of 24 lessons updated with the latest content/);
  assert.doesNotMatch(refreshed, /refreshed 0/);
  const upToDate = formatLoaderSummary('Flagship', {
    created: { modules: 0, lessons: 0 },
    updated: { modules: 0, lessons: 0 },
    unchanged: { modules: 8, lessons: 26 },
    totals: { modules: 8, lessons: 26 },
  });
  assert.match(upToDate, /26 already up to date/);
  // Both loaders report unchanged counts from the refresh comparison.
  for (const file of ['src/lib/dss/sprint-loader.ts', 'src/lib/dss/flagship-loader.ts']) {
    const src = read(file);
    assert.match(src, /unchanged: \{/, file);
    assert.match(src, /transcript !== lessonPlan\.transcript/, file);
  }
});
