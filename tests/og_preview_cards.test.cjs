const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const pages = {
  'src/app/(marketing)/page.tsx': '/images/closecraft-og.png',
  'src/app/dss/page.tsx': '/images/dss-og.png',
  'src/app/dss/scholarship/page.tsx': '/images/dss-scholarship-og.png',
  'src/app/dss/masterclass/page.tsx': '/images/dss-masterclass-og.png',
  'src/app/(marketing)/services/dss/page.tsx': '/images/dss-og.png',
};
test('preview cards: OG + Twitter meta with branded 1200x630 images', () => {
  for (const [file, img] of Object.entries(pages)) {
    const src = fs.readFileSync(file, 'utf8');
    assert.ok(src.includes('openGraph'), file);
    assert.ok(src.includes('summary_large_image'), file);
    assert.ok(src.includes(img), `${file} -> ${img}`);
    const buf = fs.readFileSync('public' + img);
    assert.strictEqual(buf.readUInt32BE(16), 1200, img);
    assert.strictEqual(buf.readUInt32BE(20), 630, img);
  }
  const schol = fs.readFileSync('src/app/dss/scholarship/page.tsx', 'utf8');
  assert.ok(schol.includes('you pay ₦50,000') && schol.includes('you save ₦100,000'));
});
