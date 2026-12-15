const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
require('tsx/cjs');
const { getDSSProduct, payableNGNForProduct } = require('../src/lib/dss/products.ts');
const { scholarshipPriceFor } = require('../src/lib/dss/scholarship.ts');
const { scholarshipPriceUSDFor } = require('../src/lib/dss/bachs-tuition.ts');
const { DSS_CAREER_PILLARS, DSS_PROJECTS, DSS_CAREER_INCLUSION } = require('../src/lib/dss/career-programme.ts');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('new tuition: value layer priced in, starter unchanged', () => {
  assert.equal(getDSSProduct('dss-starter').priceNGN, 20000);
  assert.equal(getDSSProduct('dss-career-sprint').priceNGN, 150000);
  assert.equal(getDSSProduct('dss-career-sprint').priceUSD, 199);
  assert.equal(getDSSProduct('dss-setters-route').priceNGN, 150000);
  assert.equal(getDSSProduct('dss-closers-route').priceNGN, 150000);
  assert.equal(getDSSProduct('dss-live-roleplay-internship').priceNGN, 150000);
  const bundle = getDSSProduct('dss-both-routes');
  assert.equal(bundle.priceNGN, 250000);
  assert.equal(payableNGNForProduct(bundle), 225000);
  assert.equal(bundle.savingsNGN, 50000);
});

test('scholarship grandfathered: locked payable, honest full/pay/save', () => {
  const sprint = scholarshipPriceFor('dss-career-sprint');
  assert.equal(sprint.fullTuitionNGN, 150000);
  assert.equal(sprint.scholarshipPayableNGN, 50000);
  assert.equal(sprint.savedNGN, 100000);
  assert.match(sprint.line, /Full tuition ₦150,000 · First-cohort scholarship \(locked rate\): you pay ₦50,000 · You save ₦100,000/);
  assert.doesNotMatch(sprint.line, /50% scholarship you pay/);
  const bundle = scholarshipPriceFor('dss-both-routes');
  assert.equal(bundle.fullTuitionNGN, 250000);
  assert.equal(bundle.scholarshipPayableNGN, 75000);
  assert.equal(bundle.savedNGN, 175000);
  const usd = scholarshipPriceUSDFor('dss-career-sprint');
  assert.equal(usd.fullTuitionUSD, 199);
  assert.equal(usd.scholarshipPayableUSD, 74.5);
  assert.equal(usd.savedUSD, 124.5);
});

test('career programme: four pillars, four projects, no invented mentors', () => {
  assert.deepEqual(DSS_CAREER_PILLARS.map((p) => p.id), ['mentors', 'projects', 'career', 'interviews']);
  assert.equal(DSS_PROJECTS.length, 4);
  assert.match(DSS_CAREER_INCLUSION['dss-career-sprint'].join(' '), /30 days/);
  assert.match(DSS_CAREER_INCLUSION['dss-both-routes'].join(' '), /90 days/);
  assert.match(DSS_CAREER_INCLUSION['dss-starter'].join(' '), /no mentor/);
  const src = read('src/lib/dss/career-programme.ts');
  assert.match(src, /We do not guarantee a job/);
});

test('surfaces: landing section, student page, nav, grandfather note', () => {
  const landing = read('src/app/dss/DSSLandingClient.tsx');
  assert.match(landing, /id="career-support"/);
  assert.match(landing, /DSS_CAREER_PILLARS/);
  assert.match(landing, /you pay ₦50,000 · You save ₦100,000/);
  const page = read('src/app/dss/(trainee)/career/page.tsx');
  assert.match(page, /Mentors · Projects · Career · Interviews/);
  assert.match(page, /\/dss\/assignments/);
  const nav = read('src/app/dss/(trainee)/TraineeNavClient.tsx');
  assert.match(nav, /\/dss\/career/);
  const scholarship = read('src/app/dss/scholarship/page.tsx');
  assert.match(scholarship, /locked rate/);
  assert.doesNotMatch(scholarship, /50% scholarship\. Full skill/);
});

const { DSS_WEEKEND_MASTERCLASS } = require('../src/lib/dss/career-programme.ts');
const { DSS_INTERVIEW_SCENARIOS } = require('../src/lib/practice/interview-scenarios.ts');
const { projectStudentScenario } = require('../src/lib/practice/scenarios.ts');

test('weekend masterclass: mentor-hosted demo, cold practice, Q&A', () => {
  const text = DSS_WEEKEND_MASTERCLASS.format.join(' ');
  assert.match(text, /Mentor demo/);
  assert.match(text, /Cold-sales practice/);
  assert.match(text, /Open Q&A/);
  const masterclass = read('src/app/dss/masterclass/page.tsx');
  assert.match(masterclass, /Mentor-hosted demo \+ cold-sales practice/);
});

test('AI interview prep: scenarios exist, hidden concerns never reach student', () => {
  assert.equal(DSS_INTERVIEW_SCENARIOS.length, 6);
  for (const scenario of DSS_INTERVIEW_SCENARIOS) {
    assert.equal(scenario.scenarioFamily, 'INTERVIEW_PREP');
    assert.equal(scenario.workshopNumber, 12);
    const projection = projectStudentScenario({ id: 'x', version: 1, ...scenario });
    const visible = JSON.stringify(projection);
    assert.equal(projection.serverBuyerFacts, undefined);
    for (const blocker of scenario.serverBuyerFacts.hiddenBlockers) {
      assert.ok(!visible.includes(blocker), `hidden blocker leaked: ${scenario.slug}`);
    }
    assert.ok(!visible.includes(scenario.buyerPersona.communicationStyle));
    assert.ok(!visible.includes('hiddenBlockers'));
  }
  const seed = read('src/lib/practice/scenarios.ts');
  assert.match(seed, /DSS_INTERVIEW_SCENARIOS/);
});
