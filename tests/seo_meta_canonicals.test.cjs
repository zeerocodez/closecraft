// SEO meta fix pins (Dec 2026 audit): every marketing route must declare its
// own self-referencing canonical instead of inheriting the homepage canonical
// from the root layout, the sitemap must not list routes that are not real
// indexable pages, and displayed contact details must be the real business
// number — never the old placeholder.
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const BASE = 'https://www.closecrafthq.com';
const M = 'src/app/(marketing)';

// route path -> file that must declare its canonical
const canonicalPins = {
  '/about': `${M}/about/page.tsx`,
  '/affiliate': `${M}/affiliate/page.tsx`,
  '/audit': `${M}/audit/page.tsx`,
  '/audit/results': `${M}/audit/results/page.tsx`,
  '/blog': `${M}/blog/page.tsx`,
  '/calculator': `${M}/calculator/page.tsx`,
  '/case-studies': `${M}/case-studies/page.tsx`,
  '/contact': `${M}/contact/page.tsx`,
  '/cookies': `${M}/cookies/page.tsx`,
  '/demo': `${M}/demo/page.tsx`,
  '/early-access': `${M}/early-access/page.tsx`,
  '/integrations': `${M}/integrations/layout.tsx`,
  '/jobs': `${M}/jobs/page.tsx`,
  '/managed-service-terms': `${M}/managed-service-terms/page.tsx`,
  '/platform': `${M}/platform/page.tsx`,
  '/pricing': `${M}/pricing/page.tsx`,
  '/privacy': `${M}/privacy/page.tsx`,
  '/privacy/request': `${M}/privacy/request/layout.tsx`,
  '/refund-policy': `${M}/refund-policy/page.tsx`,
  '/revenue-engine': `${M}/revenue-engine/page.tsx`,
  '/solutions': `${M}/solutions/page.tsx`,
  '/terms': `${M}/terms/page.tsx`,
  '/trainees': `${M}/trainees/page.tsx`,
  '/services/ads-management': `${M}/services/ads-management/page.tsx`,
  '/services/ai-flyers': `${M}/services/ai-flyers/page.tsx`,
  '/services/ai-video': `${M}/services/ai-video/page.tsx`,
  '/services/appointment-setting': `${M}/services/appointment-setting/page.tsx`,
  '/services/dss': `${M}/services/dss/page.tsx`,
  '/services/landing-pages': `${M}/services/landing-pages/page.tsx`,
  '/services/lead-generation': `${M}/services/lead-generation/page.tsx`,
  '/services/lead-management': `${M}/services/lead-management/page.tsx`,
  '/services/sales-closing': `${M}/services/sales-closing/page.tsx`,
  '/services/sales-outsourcing': `${M}/services/sales-outsourcing/page.tsx`,
  '/services/sales-training': `${M}/services/sales-training/page.tsx`,
  '/services/vsl-design': `${M}/services/vsl-design/page.tsx`,
};

describe('SEO meta fixes: canonicals, sitemap, honest pricing meta, real phone', () => {
  it('every marketing route declares its own self-referencing canonical', () => {
    for (const [route, rel] of Object.entries(canonicalPins)) {
      const content = read(rel);
      assert.ok(
        content.includes(`canonical: '${BASE}${route}'`) || content.includes(`canonical: "${BASE}${route}"`),
        `${rel} must declare canonical ${BASE}${route}`,
      );
    }
  });

  it('dynamic job pages canonicalise to their own URL', () => {
    const content = read(`${M}/jobs/[id]/page.tsx`);
    assert.ok(content.includes('canonical: `https://www.closecrafthq.com/jobs/${params.id}`'));
  });

  it('integrations page has full metadata of its own (via its segment layout)', () => {
    const content = read(`${M}/integrations/layout.tsx`);
    assert.ok(content.includes("title: \"Integrations — WhatsApp, Meta & More\""));
    assert.ok(content.includes('openGraph:'));
    assert.ok(content.includes("url: \"https://www.closecrafthq.com/integrations\""));
  });

  it('sitemap lists the real /services index, dedupes /dss, and adds /case-studies', () => {
    const sitemap = read('src/app/sitemap.ts');
    // Phase 3 (2026-12-04): the old pin banned the bare /services entry
    // because the path fell through to the sign-in screen. Phase 3 built
    // the real /services directory page, so the ban is superseded — the
    // index must be listed.
    assert.ok(sitemap.includes("url: '/services',"), 'the /services index is a real page and must be listed');
    assert.equal(sitemap.split("url: '/dss',").length - 1, 1, '/dss must appear exactly once');
    assert.ok(sitemap.includes("url: '/case-studies',"), '/case-studies must be listed');
    assert.ok(sitemap.includes("url: '/services/lead-generation',"), 'real service pages stay listed');
  });

  it('pricing meta description quotes only the canonical NGN pricing', () => {
    const pricing = read(`${M}/pricing/page.tsx`);
    assert.ok(pricing.includes('Starter ₦15,000/mo, Growth ₦35,000/mo, Scale ₦75,000/mo'));
    assert.ok(!pricing.includes('($19)'), 'pricing meta must not quote dollar prices the page does not show');
    assert.ok(!pricing.includes('($49)'));
    assert.ok(!pricing.includes('($99)'));
  });

  it('case studies are honestly labelled as workflow scenarios', () => {
    const page = read(`${M}/case-studies/page.tsx`);
    assert.ok(page.includes("title: 'Workflow Scenarios & Use Cases'"));
    assert.ok(!page.includes("title: 'Case Studies'"));
  });

  it('homepage title and description match the approved short copy', () => {
    const home = read(`${M}/page.tsx`);
    assert.ok(home.includes('AI Revenue Operations & Lead Recovery | CloseCraft HQ'));
    assert.ok(home.includes('CloseCraft HQ unifies WhatsApp and Meta Ads enquiries in one inbox'));
  });

  it('about and contact display the real business phone number, not the placeholder', () => {
    for (const rel of [`${M}/about/AboutClient.tsx`, `${M}/contact/ContactClient.tsx`]) {
      const content = read(rel);
      assert.ok(content.includes('tel:+2349026365853'), `${rel} must link the real number`);
      assert.ok(content.includes('+234 902 636 5853'), `${rel} must display the real number`);
      assert.ok(!content.includes('tel:+2348000000000'), `${rel} must not link the placeholder number`);
    }
  });

  it('no rendered content anywhere links the placeholder number', () => {
    // Site-wide sweep (PR #32 follow-up): the placeholder survived once in a
    // section the file-scoped pin above did not cover, so pin every source
    // file — no tel: link to the placeholder may exist anywhere in src/.
    const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? walk(full) : [full];
    });
    for (const full of walk(path.join(root, 'src'))) {
      if (!/\.tsx?$/.test(full)) continue;
      const content = fs.readFileSync(full, 'utf8');
      const rel = path.relative(root, full);
      assert.ok(!content.includes('tel:+2348000000000'), `${rel} must not link the placeholder number`);
      assert.ok(!content.includes('wa.me/2348000000000'), `${rel} must not WhatsApp-link the placeholder number`);
    }
  });

  it('the placeholder string survives only as a form-input format example', () => {
    // '+234 800 000 0000' is allowed solely inside placeholder="..." attributes,
    // where it shows the visitor the format of their OWN number. Any other
    // occurrence is displayed business contact information and must use the
    // real number instead.
    const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? walk(full) : [full];
    });
    for (const full of walk(path.join(root, 'src'))) {
      if (!/\.tsx?$/.test(full)) continue;
      const rel = path.relative(root, full);
      fs.readFileSync(full, 'utf8').split('\n').forEach((line, i) => {
        if (line.includes('+234 800 000 0000')) {
          assert.ok(
            line.includes('placeholder='),
            `${rel}:${i + 1} shows the placeholder number outside a form placeholder`,
          );
        }
      });
    }
  });

  it('/dss landing declares its own self-referencing canonical', () => {
    // /dss sits outside the (marketing) group; without its own alternates it
    // inherits the homepage canonical from the root layout.
    const page = read('src/app/dss/page.tsx');
    assert.ok(
      page.includes(`canonical: '${BASE}/dss'`) || page.includes(`canonical: "${BASE}/dss"`),
      'src/app/dss/page.tsx must declare canonical https://www.closecrafthq.com/dss',
    );
  });
});
