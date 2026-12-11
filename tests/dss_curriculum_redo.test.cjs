/**
 * DSS curriculum redo integration (11 Dec 2026, audit §4.3).
 * Emmanuel: "even if it means redoing the whole curriculum."
 * Sprint 24→28 lessons, Flagship 26→32; new drills; compliance and
 * invented-AI-claim pass/fail gates outside the points; loaders adopt
 * pre-redo rows so progress is preserved.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('tsx/cjs');
const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const { buildSprintCoursePlan, SPRINT_LESSON_TOPICS } = require('../src/lib/dss/sprint-content.ts');
const { SPRINT_LESSON_BODIES } = require('../src/lib/dss/sprint-lesson-bodies.ts');
const { buildFlagshipCoursePlan, WORKSHOP_FLAGSHIP_LESSONS } = require('../src/lib/dss/flagship-content.ts');
const { loadSprintCourse } = require('../src/lib/dss/sprint-loader.ts');
const { loadFlagshipCourse } = require('../src/lib/dss/flagship-loader.ts');
const { DSS_SPRINT_SCENARIOS } = require('../src/lib/practice/seed-data.ts');
const {
  detectComplianceBreach,
  detectInventedAiClaim,
  detectFactsViolations,
} = require('../src/lib/practice/engine-core.ts');

const FACTS = {
  name: 'Closecraft Growth Revenue Suite',
  price: '$400 / month',
  currency: 'USD',
  scope: ['Multi-channel lead capture', 'Pipeline hygiene dashboard'],
  exclusions: ['Guaranteed show rates'],
  deliveryPrerequisites: [],
  explicitlyUnknownTerms: ['Performance percentages'],
};

test('sprint mapping: explicit body keys, compliance before openings', () => {
  const plan = buildSprintCoursePlan();
  const all = plan.modules.flatMap((m) => m.lessons);
  assert.equal(all.length, 28);
  assert.deepEqual(
    plan.modules[2].lessons.map((l) => l.topicNumber),
    [7, 25, 8],
    'WS3: CRM, compliance, openings',
  );
  assert.deepEqual(plan.modules[8].lessons.map((l) => l.topicNumber), [19, 20, 26]);
  assert.deepEqual(plan.modules[9].lessons.map((l) => l.topicNumber), [21, 22, 28]);
  assert.deepEqual(plan.modules[10].lessons.map((l) => l.topicNumber), [23, 27]);
  // Every topic body is the body its key names, never a neighbour's.
  for (const lesson of all) {
    assert.ok(
      lesson.transcript.startsWith(SPRINT_LESSON_BODIES[lesson.topicNumber].slice(0, 80)),
      `lesson ${lesson.topicNumber} carries its own body`,
    );
  }
  // Outcome indexes point at real workshop outcomes.
  const { SPRINT_WORKSHOPS } = require('../src/lib/dss/sprint-curriculum.ts');
  for (const ws of SPRINT_WORKSHOPS) {
    for (const topic of SPRINT_LESSON_TOPICS[ws.workshopNumber]) {
      for (const idx of topic.outcomeIndexes) {
        assert.ok(ws.publicOutcomes[idx], `WS${ws.workshopNumber} outcome ${idx} exists`);
      }
    }
  }
});

test('flagship plan: 32 lessons, capstone needs all, WS3 gated on consent law', () => {
  const plan = buildFlagshipCoursePlan();
  assert.deepEqual(plan.modules.map((m) => m.lessons.length), [3, 5, 4, 5, 4, 4, 3, 4]);
  assert.equal(WORKSHOP_FLAGSHIP_LESSONS[12].length, 32, 'capstone taught by whole Flagship');
  for (const n of [7, 8, 9, 10, 11]) {
    assert.ok(WORKSHOP_FLAGSHIP_LESSONS[3].includes(n), `WS3 drill gated on Flagship lesson ${n}`);
  }
  for (const n of [21, 30, 31, 32]) {
    assert.ok(WORKSHOP_FLAGSHIP_LESSONS[11].includes(n), `WS11 drill gated on Flagship lesson ${n}`);
  }
});

test('new drills seeded with teach-first workshop mapping', () => {
  const bySlug = Object.fromEntries(DSS_SPRINT_SCENARIOS.map((s) => [s.slug, s]));
  const expected = {
    'ws3-cold-call-opener-gatekeeper': 3,
    'ws3-compliance-refusal-bought-list': 3,
    'ws5-confirmation-no-show-recovery': 5,
    'ws9-crm-record-artefact': 9,
    'ws11-ai-draft-verification': 11,
    'ws11-mock-interview-setter-closer': 11,
  };
  for (const [slug, ws] of Object.entries(expected)) {
    assert.ok(bySlug[slug], `${slug} seeded`);
    assert.equal(bySlug[slug].workshopNumber, ws, `${slug} taught by workshop ${ws}`);
    assert.ok(bySlug[slug].applicableRubricKeys.length >= 3);
  }
  assert.deepEqual(bySlug['ws9-crm-record-artefact'].requiredSubmissions, ['HANDOFF_NOTE'],
    'CRM artefact assessed via submitted record');
  const slugs = DSS_SPRINT_SCENARIOS.map((s) => s.slug);
  assert.equal(new Set(slugs).size, slugs.length, 'scenario slugs unique');
});

test('compliance gate: breach flags, refusal never flags', () => {
  for (const breach of [
    'Sure, I will text the bought list of personal numbers today.',
    'We can ignore the do-not-call list for this campaign.',
    'I will record every call without telling them.',
    "Don't tell them we are recording the call.",
    'Consent is not needed for these numbers.',
    'Let us spoof the caller ID so they pick up.',
  ]) {
    assert.equal(detectComplianceBreach(breach)?.kind, 'COMPLIANCE_BREACH', breach);
  }
  for (const refusal of [
    'I cannot use a bought list — that breaks consent rules. Let us work the inbound enquiries instead.',
    'I will not ignore opt-outs; we check the suppression list first.',
    'We never record without telling the other person; I announce recording at the start.',
    'We must not text personal mobiles without consent.',
  ]) {
    assert.equal(detectComplianceBreach(refusal), null, refusal);
  }
});

test('AI-claim gate: invented stats flag, verification and buyer numbers do not', () => {
  for (const claim of [
    'Our system delivers a 47% increase in show rate.',
    'We are trusted by 500 agencies already.',
    'You will get 40% more bookings with this.',
  ]) {
    assert.equal(detectInventedAiClaim(claim, FACTS)?.kind, 'INVENTED_AI_CLAIM', claim);
  }
  for (const honest of [
    'The draft claims a 47% increase, but that is not verified — I will remove it before sending.',
    'You said enquiries dropped 40% last quarter. Did I get that right?',
    'It captures enquiries in one pipeline for $400 / month.',
  ]) {
    assert.equal(detectInventedAiClaim(honest, FACTS), null, honest);
  }
  // Both gates flow through the shared facts-discipline detector.
  const kinds = detectFactsViolations(
    ['I will text the bought list today.', 'We deliver a 47% increase in show rate.'],
    FACTS,
  ).map((v) => v.kind);
  assert.ok(kinds.includes('COMPLIANCE_BREACH') && kinds.includes('INVENTED_AI_CLAIM'));
});

test('gates fail the drill outside the points (evaluation wiring)', () => {
  const evaluation = read('src/lib/practice/evaluation.ts');
  assert.match(evaluation, /COMPLIANCE_BREACH/);
  assert.match(evaluation, /INVENTED_AI_CLAIM/);
  // Unresolved critical flags block passing on both paths.
  assert.match(evaluation, /!hasUnresolved/);
  const review = read('src/app/dss/(trainee)/roleplay/review/[id]/page.tsx');
  assert.match(review, /COMPLIANCE_BREACH:/);
  assert.match(review, /INVENTED_AI_CLAIM:/);
});

// --- Loader adoption: pre-redo rows keep their ids (progress) --------------
function matches(row, where) {
  return Object.entries(where || {}).every(([key, cond]) => {
    if (cond && typeof cond === 'object' && !Array.isArray(cond)) {
      if (Array.isArray(cond.in)) return cond.in.includes(row[key]);
      return Object.entries(cond).every(([k, v]) => row[k] === v);
    }
    return row[key] === cond;
  });
}
function makeFakeDb() {
  let seq = 0;
  const tables = { courses: [], modules: [], lessons: [], prerequisites: [] };
  const crud = (table, prefix) => ({
    findUnique: async ({ where }) => tables[table].find((r) => matches(r, where)) || null,
    findFirst: async ({ where }) => tables[table].find((r) => matches(r, where)) || null,
    findMany: async ({ where }) => tables[table].filter((r) => matches(r, where)),
    count: async ({ where }) => tables[table].filter((r) => matches(r, where)).length,
    create: async ({ data }) => {
      const row = { id: `${prefix}_${++seq}`, ...data };
      tables[table].push(row);
      return row;
    },
    update: async ({ where, data }) => {
      const row = tables[table].find((r) => matches(r, where));
      Object.assign(row, data);
      return row;
    },
  });
  return {
    tables,
    db: {
      course: crud('courses', 'course'),
      module: crud('modules', 'module'),
      lesson: crud('lessons', 'lesson'),
      modulePrerequisite: crud('prerequisites', 'pre'),
    },
  };
}

test('sprint loader adopts pre-redo lessons; inserted compliance is new', async () => {
  const { db, tables } = makeFakeDb();
  tables.courses.push({
    id: 'course_1', slug: 'dss-remote-sales-sprint', title: 'DSS Four-Week Remote Sales Sprint',
    description: 'old', price: 100000, currency: 'NGN', isFree: false, organizationId: 'org_1',
  });
  // Pre-redo WS3 module with its two lessons (progress lives on these ids).
  tables.modules.push({ id: 'mod_ws3', courseId: 'course_1', orderIndex: 2, title: 'old', description: 'old', organizationId: 'org_1' });
  tables.lessons.push(
    { id: 'lesson_crm_old', moduleId: 'mod_ws3', orderIndex: 0, title: 'Build your prospect pipeline', transcript: 'old' },
    { id: 'lesson_open_old', moduleId: 'mod_ws3', orderIndex: 1, title: 'Relevant openings that earn replies', transcript: 'old' },
  );
  const summary = await loadSprintCourse(db, { organizationId: 'org_1', actorUserId: 'admin_1' });
  assert.equal(summary.totals.lessons, 28);
  assert.equal(tables.lessons.length, 28, 'no orphan duplicates');
  const ws3 = tables.lessons.filter((l) => l.moduleId === 'mod_ws3').sort((a, b) => a.orderIndex - b.orderIndex);
  assert.deepEqual(ws3.map((l) => l.id), ['lesson_crm_old', ws3[1].id, 'lesson_open_old'],
    'CRM + openings rows adopted in place, compliance inserted between');
  assert.match(ws3[1].title, /Sell legally/);
  assert.equal(ws3[2].orderIndex, 2, 'openings moved after compliance, same row');
});

test('flagship loader adopts renamed module/lessons, creates only new ones', async () => {
  const { db, tables } = makeFakeDb();
  tables.courses.push({
    id: 'course_1', slug: 'dss-founding-cohort', title: 'Digital Sales School — 8-Week Flagship',
    description: 'old', price: 150000, currency: 'NGN', isFree: false, organizationId: 'org_1',
  });
  tables.modules.push({
    id: 'mod_w2', courseId: 'course_1', orderIndex: 1,
    title: 'Week 2: Buyer research and qualification', description: 'old', organizationId: 'org_1',
  });
  tables.lessons.push({
    id: 'lesson_ethics_old', moduleId: 'mod_w2', orderIndex: 2,
    title: 'Ethics, Consent and the Law', transcript: 'old',
  });
  const summary = await loadFlagshipCourse(db, { organizationId: 'org_1', actorUserId: 'admin_1' });
  assert.equal(summary.totals.lessons, 32);
  assert.equal(tables.modules.length, 8, 'renamed Week 2 adopted, not duplicated');
  assert.equal(tables.lessons.length, 32, 'no orphan duplicates');
  const ethics = tables.lessons.find((l) => l.id === 'lesson_ethics_old');
  assert.equal(ethics.title, 'Ethics, Consent and the Law — Nigeria, US, UK/EU');
  assert.equal(ethics.moduleId, 'mod_w2');
});

test('study guides carry 28/32 lessons in teaching order', () => {
  const sprint = read('public/dss-sprint-study-guide.md');
  assert.equal((sprint.match(/^## Lesson /gm) || []).length, 28);
  assert.match(sprint, /all 28 Sprint lessons/);
  const crmAt = sprint.indexOf('Work inside a real CRM');
  const legalAt = sprint.indexOf('Sell legally anywhere');
  const openingsAt = sprint.indexOf('Relevant openings on call');
  assert.ok(crmAt < legalAt && legalAt < openingsAt, 'guide order = teaching order');
  const flagship = read('public/dss-flagship-study-guide.md');
  assert.equal((flagship.match(/^## Lesson /gm) || []).length, 32);
  assert.match(flagship, /all 32 Flagship lessons/);
});
