/**
 * Full live launch (30 Dec 2026): no demo shortcuts on the login page.
 * The AI Startup Challenge evaluator 1-click demo sign-in was removed;
 * this pin keeps it (and any demo credential) from coming back.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const LOGIN = fs.readFileSync(
  path.join(__dirname, '..', 'src/app/(auth)/login/page.tsx'),
  'utf8',
);

test('login page has no AI Startup Challenge demo access', () => {
  for (const banned of [
    'AI Startup Challenge',
    '1-Click Sign In',
    'handleDirectDemoSignIn',
    'demo.owner@apexconsulting.ng',
    'Apex Professional Services',
  ]) {
    assert.ok(!LOGIN.includes(banned), `login page must not contain: ${banned}`);
  }
});

test('login page still offers real sign-in paths', () => {
  assert.ok(LOGIN.includes("signIn('credentials'"), 'credentials sign-in missing');
  assert.ok(LOGIN.includes('placeholder="you@company.com"'), 'neutral email placeholder missing');
});
