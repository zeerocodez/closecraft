const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('Modesayo pattern: dynamic year footers, sharper colour, dynamic motion', () => {
  for (const f of [
    'src/components/marketing/MarketingFooter.tsx',
    'src/components/dss/DSSPublicFooter.tsx',
  ]) {
    assert.match(read(f), /new Date\(\)\.getFullYear\(\)/, f);
    assert.doesNotMatch(read(f), /©\s*2026|&copy;\s*2026/, f);
  }
  const css = read('src/app/globals.css');
  assert.match(css, /Modesayo pattern/);
  assert.match(css, /saturate\(1\.08\)/);
  assert.match(css, /cc-modesayo-rise/);
  assert.match(css, /prefers-reduced-motion: reduce/);
});

test('DSS curriculum expanded in place, core preserved', () => {
  const career = read('src/lib/dss/career-programme.ts');
  assert.match(career, /DSS_CURRICULUM_EXPANSIONS/);
  assert.match(career, /Brand You, from week one/);
  assert.match(career, /30-Day Booked Calls Challenge/);
  assert.match(career, /No job, income or placement guarantee/);
  assert.match(career, /12-of-16/);

  const landing = read('src/app/dss/DSSLandingClient.tsx');
  assert.match(landing, /DSS_CURRICULUM_EXPANSIONS\.map/);
  assert.match(landing, /Expanded curriculum/);

  const starter = read('src/lib/dss/starter-content.ts');
  assert.match(starter, /Brand You: your first public proof/);
  assert.match(starter, /STARTER_LESSON_TITLES/);
});
