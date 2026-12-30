// Inbox full-viewport layout pins (Emmanuel, 30 Dec 2026): "we still have
// space below, why not expand the screen and stop hiding messages behind".
// The thread is primary: shell gives /inbox the full height with no page
// padding or outer scroll, page header is one compact row, next-step and
// composer are compact, catalogue panel is capped and scrolls internally.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

test('shell: /inbox owns full viewport height, no padding, no outer scroll', () => {
  const shell = read('src/components/layout/AppShell.tsx');
  assert.ok(shell.includes("pathname === '/inbox'"), 'inbox route detected');
  assert.ok(shell.includes('h-dvh'), 'dynamic viewport height (mobile chrome safe)');
  assert.ok(shell.includes('overflow-hidden w-full'), 'main does not scroll around the inbox');
  assert.ok(shell.includes("'h-full w-full'"), 'no max-width/padding wrapper on inbox');
  assert.ok(shell.includes('safe-area-inset-bottom'), 'mobile bottom nav never covers composer');
});

test('page: compact one-row header, container fills height', () => {
  const page = read('src/app/(saas)/inbox/page.tsx');
  assert.ok(page.includes('flex h-full min-h-0 w-full flex-col'), 'fills shell height');
  assert.ok(!page.includes('100dvh-8.5rem'), 'old fixed-height calc gone');
  assert.ok(!page.includes('min-h-[580px]'), 'old min-height floor gone');
});

test('client: thread flexes, chrome compact, catalogue capped', () => {
  const client = read('src/app/(saas)/inbox/InboxClient.tsx');
  assert.ok(client.includes('relative flex-1 min-h-0 flex flex-col'), 'thread area flexes');
  assert.ok(client.includes('flex-1 min-h-0 overflow-y-auto'), 'thread scrolls internally');
  assert.ok(client.includes('max-h-44 overflow-y-auto'), 'catalogue panel capped');
  assert.ok(client.includes('min-h-[44px] max-h-32'), 'composer textarea one-row, capped');
  assert.ok(!client.includes('min-h-[88px]'), 'old tall textarea gone');
  assert.ok(!client.includes('Your next step'), 'no card hiding messages');
  assert.ok(client.includes('Book call'), 'compact booking in header');
  assert.ok(client.includes('Photo / video') && client.includes('image max 5 MB'), 'media + limits still clear');
});

test('overlay fix: latest pill bottom-right, thread padded, note contained', () => {
  const client = read('src/app/(saas)/inbox/InboxClient.tsx');
  assert.ok(client.includes('absolute bottom-3 right-4 z-20'), 'pill bottom-right above thread only');
  assert.ok(!client.includes('left-1/2 -translate-x-1/2 inline-flex min-h-[44px]'), 'pill no longer centred over header/composer');
  assert.ok(client.includes('pb-14'), 'last message clears the pill');
  assert.ok(client.includes('max-h-56 overflow-y-auto'), 'long internal note scrolls inside its bubble');
  assert.ok(client.includes('[overflow-wrap:anywhere]'), 'long words never burst the bubble');
  assert.ok(client.includes('flex-nowrap items-center justify-between'), 'conversation header one row, meta truncates');
  assert.ok(!client.includes('sm:items-stretch'), 'composer toolbar no longer stretches toggle tall');
});
