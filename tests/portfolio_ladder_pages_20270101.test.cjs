const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('kit page: $79, checkout CTA, honest note', () => {
  const s = read('src/app/(marketing)/kit/page.tsx');
  assert.match(s, /\$79/);
  assert.match(s, /\/checkout\?product=kit/);
  assert.doesNotMatch(s, /wa\.me|GUMROAD/);
  assert.match(s, /No income promises/);
});
test('toolkit page: $49, checkout CTA', () => {
  const s = read('src/app/(marketing)/toolkit/page.tsx');
  assert.match(s, /\$49/);
  assert.match(s, /\/checkout\?product=toolkit/);
  assert.doesNotMatch(s, /wa\.me|GUMROAD/);
});
test('setter pod: $999 waitlist, no payment, human sends', () => {
  const s = read('src/app/(marketing)/setter-pod/page.tsx');
  assert.match(s, /\$999\/mo/);
  assert.match(s, /Waitlist/);
  assert.match(s, /never autonomous/);
  assert.doesNotMatch(s, /NEXT_PUBLIC_BACHS/);
});
test('no paid audit resurrection on ladder pages', () => {
  for (const p of ['kit', 'toolkit', 'setter-pod']) {
    const s = read(`src/app/(marketing)/${p}/page.tsx`);
    assert.doesNotMatch(s, /₦50,000|\$149/);
  }
});
