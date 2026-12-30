// 30 Dec 2026 — Emmanuel: "buttons response is very slow sitewide" and
// Close & Retain white cards were unreadable (light dashboard text on
// hard-coded bg-white). Pins both fixes so neither regresses.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

test('close-retain cards use theme tokens, never white-on-white', () => {
  const page = read('src/app/(saas)/close-retain/page.tsx');
  assert.ok(!page.includes('bg-white'), 'no hard-coded white cards on the dark shell');
  assert.ok(!/neutral-\d/.test(page), 'no light-theme neutral text/borders');
  assert.ok(page.includes('bg-surface-container'));
  assert.ok(page.includes('text-on-surface'));
  assert.ok(page.includes('text-on-surface-variant'));
});

test('workspace routes show instant loading feedback', () => {
  const loading = read('src/app/(saas)/loading.tsx');
  assert.ok(loading.includes('aria-busy'));
  assert.ok(loading.includes('animate-pulse'));
});

test('nav taps highlight optimistically before the page loads', () => {
  const sidebar = read('src/components/layout/Sidebar.tsx');
  const shell = read('src/components/layout/AppShell.tsx');
  for (const src of [sidebar, shell]) {
    assert.ok(src.includes('pendingHref'));
    assert.ok(src.includes('setPendingHref(item.href)'));
    assert.ok(src.includes('isPending'));
  }
  assert.ok(!sidebar.includes('rounded-xl transition-all group'));
});

test('shared Button answers instantly and shows link pending', () => {
  const button = read('src/components/ui/Button.tsx');
  assert.ok(!button.includes('transition-all'));
  assert.ok(button.includes('duration-75'));
  assert.ok(button.includes('useLinkStatus'));
  assert.ok(button.includes('aria-busy'));
});

test('global press feedback removes tap delay sitewide', () => {
  const css = read('src/app/globals.css');
  assert.ok(css.includes('touch-action: manipulation'));
  assert.ok(css.includes('button:not(:disabled):active'));
});
