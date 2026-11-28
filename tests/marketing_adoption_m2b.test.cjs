// Phase M-2b (marketing adoption, second wave): the shared
// header/footer roll out to the remaining content pages — About,
// Blog index + article, Contact, Early Access, Affiliate Program,
// Platform, Pricing and Revenue Engine. Pins: every adopted file
// renders the shared components, no page keeps its own nav chrome
// or footer, the article page keeps its semantic in-article
// <header>, the wrong company name is gone from the whole
// marketing tree, and the Affiliate Dashboard (a signed-in partner
// tool) deliberately keeps its own portal header.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

const adopted = [
  'src/app/(marketing)/about/AboutClient.tsx',
  'src/app/(marketing)/blog/BlogIndexClient.tsx',
  'src/app/(marketing)/blog/[slug]/ArticleClient.tsx',
  'src/app/(marketing)/contact/ContactClient.tsx',
  'src/app/(marketing)/early-access/EarlyAccessClient.tsx',
  'src/app/(marketing)/affiliate/AffiliateProgramClient.tsx',
  'src/app/(marketing)/platform/page.tsx',
  'src/app/(marketing)/pricing/page.tsx',
  'src/app/(marketing)/revenue-engine/page.tsx',
];

test('every adopted page renders the shared header and footer', () => {
  for (const file of adopted) {
    const text = read(file);
    assert.ok(text.includes('<MarketingHeader />'), `${file} does not render MarketingHeader`);
    assert.ok(text.includes('<MarketingFooter />'), `${file} does not render MarketingFooter`);
    assert.ok(!text.includes('<footer'), `${file} still has its own footer`);
    assert.ok(!text.includes('sticky top-0'), `${file} still has its sticky nav header`);
    assert.ok(!text.includes('fixed top-0'), `${file} still has its fixed nav header`);
  }
});

test('the article page keeps its semantic in-article header', () => {
  const text = read('src/app/(marketing)/blog/[slug]/ArticleClient.tsx');
  assert.ok(text.includes('<header className="space-y-5">'), 'article title header was removed');
});

test('pages whose header was sticky or in-flow offset for the fixed shared header', () => {
  for (const file of adopted) {
    if (file.includes('platform/page') || file.includes('revenue-engine/page')) continue; // mains already pt-32
    assert.ok(read(file).includes('pt-20'), `${file} does not offset for the fixed header`);
  }
});

test('the wrong company name is gone from the whole marketing tree', () => {
  const dir = path.join(root, 'src/app/(marketing)');
  const walk = (d) =>
    fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]
    );
  for (const file of walk(dir)) {
    if (!/\.(tsx|ts)$/.test(file)) continue;
    assert.ok(
      !fs.readFileSync(file, 'utf8').includes('CloseCraft Technologies Limited'),
      `${path.relative(root, file)} still names the wrong company`
    );
  }
});

test('the Affiliate Dashboard keeps its Partner Portal header by design', () => {
  const text = read('src/app/(marketing)/affiliate/dashboard/AffiliateDashboardClient.tsx');
  assert.ok(text.includes('Partner Portal'), 'affiliate dashboard lost its portal header');
  assert.ok(!text.includes('MarketingHeader'), 'affiliate dashboard should not adopt the public header');
});
