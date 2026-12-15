const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

// Re-pinned 11 Dec 2026 (pricing ladder): lean near-white landing,
// published prices, no discount codes. Curriculum/compliance substance
// pins unchanged; copy pins follow the new page.
test('DSS Sprint Landing Page Acceptance & Compliance Suite', async (t) => {
  const landingPageFile = fs.readFileSync(path.join(ROOT, 'src/app/dss/page.tsx'), 'utf8');
  const landingClientFile = fs.readFileSync(path.join(ROOT, 'src/app/dss/DSSLandingClient.tsx'), 'utf8');
  const curriculumFile = fs.readFileSync(path.join(ROOT, 'src/lib/dss/sprint-curriculum.ts'), 'utf8');
  const productsFile = fs.readFileSync(path.join(ROOT, 'src/lib/dss/products.ts'), 'utf8');
  const applyRouteFile = fs.readFileSync(path.join(ROOT, 'src/app/api/dss/apply/route.ts'), 'utf8');

  await t.test('1. SEO Metadata matches exact approved copy', () => {
    assert.match(
      landingPageFile,
      /title:\s*'Digital Sales School \| Remote Sales Training, From Free to Flagship'/,
      'SEO title must match exact approved string'
    );
    assert.match(
      landingPageFile,
      /Learn remote appointment-setting and closing from zero: free masterclass/,
      'SEO description must match exact approved copy'
    );
  });

  await t.test('2. Flagship programme facts and workload totals are accurate', () => {
    // 4 weeks, 12 workshops, 28 topics (redo 11 Dec 2026), 36 scheduled live hours, 48 guided hours, 84 total hours, ~21 hours/week
    assert.match(curriculumFile, /teachingWeeks:\s*4/, 'Must specify 4 teaching weeks');
    assert.match(curriculumFile, /workshopsCount:\s*12/, 'Must specify 12 workshops');
    assert.match(curriculumFile, /originalTopicsCount:\s*28/, 'Must specify 28 topics');
    assert.match(curriculumFile, /totalScheduledLiveHours:\s*36/, '36 live hours total (3h per workshop)');
    assert.match(curriculumFile, /totalGuidedHours:\s*48/, '48 guided hours total (4h per workshop)');
    assert.match(curriculumFile, /totalHours:\s*84/, '84 total hours');
    assert.match(curriculumFile, /hoursPerWeek:\s*21/, 'Approximately 21 hours per week');
    assert.match(curriculumFile, /trainersCount:\s*3/, 'Three trainers managed in system');

    // Verify on landing page text
    assert.match(landingClientFile, /Every remote sales job wants experience/);
    assert.match(landingClientFile, /4 weeks/);
    assert.match(landingClientFile, /12 live workshops/);
    assert.match(landingClientFile, /Complete beginners/);
  });

  await t.test('3. Curriculum coverage includes all 28 topics once across 12 workshops', () => {
    const workshopMatches = [
      { ws: 1, lessons: '01–03', focus: 'Professional foundations and offer accuracy' },
      { ws: 2, lessons: '04–06', focus: 'Buyer research and commercial value' },
      { ws: 3, lessons: '07, 25, 08', focus: 'Pipeline, tools and relevant openings' },
      { ws: 4, lessons: '09–10', focus: 'Adaptive follow-up and qualification' },
      { ws: 5, lessons: '11–12', focus: 'Appointments and listening-led discovery' },
      { ws: 6, lessons: '13–14', focus: 'Diagnosis and a relevant recommendation' },
      { ws: 7, lessons: '15–16', focus: 'Buying groups and objection diagnosis' },
      { ws: 8, lessons: '17–18', focus: 'Negotiation and a documented decision' },
      { ws: 9, lessons: '19–20, 26', focus: 'Pipeline accuracy and performance improvement' },
      { ws: 10, lessons: '21–22, 28', focus: 'Onboarding and dependable remote work' },
      { ws: 11, lessons: '23, 27', focus: 'Proof, portfolio and getting hired' },
      { ws: 12, lessons: '24', focus: 'Capstone demonstration and next steps' },
    ];

    for (const w of workshopMatches) {
      assert.ok(
        curriculumFile.includes(w.lessons),
        `Workshop ${w.ws} must cover lessons ${w.lessons}`
      );
      assert.ok(
        curriculumFile.includes(w.focus),
        `Workshop ${w.ws} must focus on "${w.focus}"`
      );
    }
  });

  await t.test('4. Eight-criterion rubric & 12/16 passing threshold standards panel', () => {
    const criteria = [
      'Offer accuracy',
      'Buyer fit',
      'Discovery',
      'Listening',
      'Value explanation',
      'Objection diagnosis',
      'Decision and terms',
      'Records and handoff',
    ];

    for (const c of criteria) {
      assert.ok(curriculumFile.toLowerCase().includes(c.toLowerCase()), `Rubric must include ${c}`);
    }
    assert.match(landingClientFile, /12 of 16/, 'Landing states the pass mark plainly');
    assert.match(landingClientFile, /published marking sheet/, 'Rubric defined in plain words');
  });

  await t.test('5. Ladder programmes presented in order', () => {
    assert.match(landingClientFile, /DSS_LADDER_SLUGS/);
    assert.match(landingClientFile, /dss-starter/);
    assert.match(landingClientFile, /dss-career-sprint/);
    assert.match(landingClientFile, /credited toward Sprint or Flagship/);
  });

  await t.test('6. Sprint fee published; checkout real, no fake links', () => {
    assert.match(productsFile, /slug: 'dss-career-sprint'[\s\S]*?priceNGN: 150000/);
    assert.match(landingClientFile, /30-day money-back/);
    assert.ok(!landingClientFile.includes('https://selar.com/dss-sprint'), 'No fake checkout links');
    assert.ok(!landingClientFile.includes('cohort001'), 'Retired discount code absent');
  });

  await t.test('7. Complete Application form with required fields and approved microcopy', () => {
    assert.match(landingClientFile, /Not sure where to start\? Tell us your goal\./);
    assert.match(landingClientFile, /Admissions replies with your best starting point and next step/);
    assert.match(landingClientFile, /Received — thank you\./);

    // Verify fields in API handler
    assert.match(applyRouteFile, /fullName/);
    assert.match(applyRouteFile, /email/);
    assert.match(applyRouteFile, /phone/);
    assert.match(applyRouteFile, /timezone/);
    assert.match(applyRouteFile, /route/);
    assert.match(applyRouteFile, /salesExperience/);
    assert.match(applyRouteFile, /learningGoal/);
    assert.match(applyRouteFile, /canProtectHours/);
    assert.match(applyRouteFile, /companySponsorship/);
    assert.match(applyRouteFile, /deduplicated/);
  });

  await t.test('8. AI-buyer practice explained plainly', () => {
    assert.match(landingClientFile, /AI buyers/);
    assert.match(landingClientFile, /Practice calls with AI buyers, with feedback/);
  });

  await t.test('9. Beginner FAQs present', () => {
    for (const q of [
      'I have never sold anything. Where do I start?',
      'What is a setter? What is a closer?',
      'How do instalments work?',
      'How does the 30-day money-back guarantee work?',
      'How does the Starter credit work?',
      'Will you get me a job?',
    ]) {
      assert.ok(landingClientFile.includes(q), `FAQ must include: "${q}"`);
    }
  });

  await t.test('10. Absence of banned and unsupported claims', () => {
    // No fixed earnings ranges described as typical
    assert.ok(!landingClientFile.includes('₦300,000 - ₦1,500,000/mo'), 'No typical earnings claim');
    assert.ok(!landingClientFile.includes('Earn 35% in Partner Program') && !landingClientFile.includes('4 PRODUCTIZED TRACKS AVAILABLE:'), 'No top banner earnings ticker');
    // No static claimed-seat tickers
    assert.ok(!landingClientFile.includes('Only 6 seats left') && !landingClientFile.includes('seats remaining'), 'No fake seats countdown');
    // No cryptocurrency/blockchain credential hype
    assert.ok(!landingClientFile.includes('cryptographic credential') && !landingClientFile.includes('blockchain certificate'));
    // Emmanuel, 4 Dec 2026: the three pre-existing flagship claims flagged in
    // the DSS funnel review ("90% externship placement", "40+ scored AI
    // roleplay sessions", "one free retake per stage") are REMOVED under his
    // claims rule — marketing may only claim what has been delivered and can
    // be proved. None of the three is verifiable against canonical data
    // (sprint-curriculum.ts / products.ts), so they and their variants stay
    // off every DSS surface.
    assert.ok(!/externship/i.test(landingClientFile), 'No externship placement claim');
    assert.ok(!/90\s?%\s+externship|placement success rate/i.test(landingClientFile), 'No placement-rate claim');
    assert.ok(!/40\+\s+scored/i.test(landingClientFile), 'No invented scored-session count');
    assert.ok(!/retake/i.test(landingClientFile), 'No free-retake promise');
    assert.match(landingClientFile, /Scored openly: pass mark 12 of 16/, 'Scoring line keeps the provable mechanism, without invented counts');
  });

  await t.test('10B. Sibling claims rewritten to eligibility language', () => {
    // Emmanuel, 4 Dec 2026 (go-ahead 22:31 WAT): the four sibling claims
    // flagged in the flagship-claims removal report are rewritten under
    // the same claims rule. Graduates CAN BE CONSIDERED for the talent
    // pool / live deal flow; commissions are paid WHERE ASSIGNED WORK
    // PAYS THEM. Nothing may promise placement, assignment or earnings,
    // and the unverifiable 10%-20% commission range is out. The provable
    // facts stay: the talent pool and the internship track exist, and
    // assigned client work is how the pool operates.
    const productClientFile = fs.readFileSync(path.join(ROOT, 'src/app/(marketing)/services/dss/DSSProductClient.tsx'), 'utf8');
    const affiliatePageFile = fs.readFileSync(path.join(ROOT, 'src/app/dss/affiliate/page.tsx'), 'utf8');

    // (1) products.ts — the internship track's placement/commission copy.
    assert.ok(!productsFile.includes('Direct placement into'), 'No direct-placement promise in the catalogue');
    assert.ok(!productsFile.includes('10%-20%'), 'The unverifiable commission range is out of the catalogue');
    assert.ok(!productsFile.includes('Direct Deal Placement'), 'No placement badge');
    assert.ok(!productsFile.includes('Deal Placement Engine'), 'No placement-engine tagline');
    assert.ok(!productsFile.includes('Direct Placement Pipeline'), 'No placement-pipeline feature');
    assert.ok(!productsFile.includes('Priority access'), 'No priority-access-to-assignments feature');
    assert.ok(!productsFile.includes('Ongoing Placement'), 'No ongoing-placement duration');
    assert.ok(!productsFile.includes('cash commissions'), 'No cash-commissions audience promise');
    assert.match(productsFile, /Graduates can be considered for Closecraft live deal flow/, 'Internship description uses consideration language');
    assert.match(productsFile, /pays commissions at the rate agreed for that assignment/, 'Commissions are stated as terms of assigned work, never as an outcome');

    // (2) DSSLandingClient flagship card — pool entry stays (it is the
    // product mechanism); assignment becomes consideration.
    assert.ok(!landingClientFile.includes('where real client work is'), 'No assigned-work promise on the flagship card');
    assert.match(landingClientFile, /considered for real client work as assignments arise/, 'Flagship card uses consideration language');

    // (3) DSSProductClient — the hedged eligibility line, aligned.
    assert.ok(!productClientFile.includes('Placement eligibility for'), 'Old hedged placement line is gone');
    // RE-PINNED 15 Dec 2026: placement is future/conditional interest list only.
    assert.match(productClientFile, /Future, conditional placement interest list only/, 'Services page uses conditional placement language');

    // (4) Affiliate page — listing in the network stays; "for business
    // placement" goes.
    assert.ok(!affiliatePageFile.includes('for business placement'), 'No placement purpose promised on the affiliate page');
    assert.match(affiliatePageFile, /Graduates can be listed in the Closecraft Closer Network/, 'Affiliate page uses consideration language');
  });

  await t.test('11. Secondary partner placement in footer & Closecraft ecosystem links', () => {
    assert.match(landingClientFile, /href="\/refund-policy"/, 'Refund policy link in footer');
    // Emmanuel, 3 Dec 2026: the ecosystem strip under the header was removed
    // to make the header simple like EduVistar's. The Closecraft parent link
    // now lives in the header menu and the footer instead of a stacked strip.
    assert.ok(
      !landingClientFile.includes('Looking for sales software for your business?'),
      'The stacked ecosystem strip under the header must stay removed'
    );
    assert.match(landingClientFile, /Digital Sales School — practical sales training powered by Closecraft\./);
  });

  await t.test('13. Simple mobile-first header (lean landing, 11 Dec 2026)', () => {
    assert.match(landingClientFile, /sticky top-0/, 'Single sticky header');
    assert.ok(!landingClientFile.includes('top-[41px]'), 'No offset stacked header remains');
    for (const id of ['programmes', 'fees', 'faq', 'apply']) {
      assert.ok(landingClientFile.includes(`href="#${id}"`), `Menu links to #${id}`);
      assert.ok(landingClientFile.includes(`id="${id}"`), `Section #${id} exists`);
    }
  });

  await t.test('12. Legacy catalog preservation: historical tracks remain in products.ts', () => {
    assert.ok(productsFile.includes('dss-setters-route'), 'Setters track preserved');
    assert.ok(productsFile.includes('dss-closers-route'), 'Closers track preserved');
    assert.ok(productsFile.includes('dss-both-routes'), 'Both routes preserved');
    assert.ok(productsFile.includes('DSS_SPRINT_FACTS'), 'Sprint facts exported');
  });
});
