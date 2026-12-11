/**
 * DSS immersive lessons (11 Dec 2026).
 * Emmanuel: "Quick check should be interactive etc. make the learning
 * immersive and interactive, not boring blocks of text… Make it fun to
 * read and remember key points" + attention philosophy (hooks,
 * micro-checks, sourced stats, think-and-reason prompts).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('tsx/cjs');
const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const { parseLesson } = require('../src/lib/dss/lesson-parse.ts');
const { SPRINT_LESSON_BODIES } = require('../src/lib/dss/sprint-lesson-bodies.ts');
const { buildSprintCoursePlan } = require('../src/lib/dss/sprint-content.ts');

const lessons = Object.entries(SPRINT_LESSON_BODIES).map(([n, body]) => ({
  n: Number(n),
  body,
  sections: parseLesson(body),
}));

test('all 28 Sprint lessons parse with no raw markdown heading leaks', () => {
  assert.equal(lessons.length, 28);
  for (const { n, sections } of lessons) {
    const kinds = sections.map((s) => s.kind);
    for (const required of ['outcome', 'learn', 'microcheck', 'keypoints', 'practice', 'quickcheck', 'nextstep']) {
      assert.ok(kinds.includes(required), `lesson ${n} missing ${required} section`);
    }
    const allText = JSON.stringify(sections);
    assert.ok(!allText.includes('###'), `lesson ${n} leaks raw ### heading`);
  }
});

test('quick check answers are parsed separately, never inline with questions', () => {
  for (const { n, sections } of lessons) {
    const qc = sections.find((s) => s.kind === 'quickcheck');
    assert.equal(qc.items.length, 4, `lesson ${n} quick check should have 4 questions`);
    for (const item of qc.items) {
      assert.ok(item.question.length > 10 && item.answer.length > 10, `lesson ${n} Q/A parsed`);
      assert.ok(!item.question.includes('Answer:'), `lesson ${n} answer leaked into question`);
    }
    const micro = sections.find((s) => s.kind === 'microcheck');
    assert.equal(micro.items.length, 2, `lesson ${n} pause-and-think should have 2 prompts`);
    assert.match(micro.items[0].question, /Why do you think/, `lesson ${n} reasoning prompt first`);
  }
});

test('every lesson opens with a Think-first hook and carries colour callouts', () => {
  for (const { n, body, sections } of lessons) {
    assert.match(body, /\*\*Think first:\*\*/, `lesson ${n} hook`);
    const callouts = sections.flatMap((s) => ('blocks' in s ? s.blocks.filter((b) => b.type === 'callout') : []));
    assert.ok(callouts.length >= 4, `lesson ${n} has ${callouts.length} callouts, want >=4`);
    const kinds = new Set(callouts.map((c) => c.kind));
    assert.ok(kinds.has('think') && kinds.has('remember') && kinds.has('watchout'),
      `lesson ${n} callout variety: ${[...kinds].join(',')}`);
  }
});

test('stats callouts are sourced and dated, never invented', () => {
  const statLessons = lessons.filter(({ body }) => /\$800|21 times|12 of 16 on the published/.test(body));
  assert.ok(statLessons.length >= 4, 'sourced stats woven into relevant lessons');
  for (const { n, body } of statLessons) {
    assert.match(body, /December 2026|2007/, `lesson ${n} stat carries source/date`);
    assert.match(body, /not a promise|published standard|Lead Response/, `lesson ${n} stat honesty note`);
  }
});

test('renderer is interactive: reveal quiz, copy scripts, progress, win moment', () => {
  const src = read('src/app/dss/(trainee)/module/[id]/LessonText.tsx');
  assert.match(src, /'use client'/);
  assert.match(src, /I have my answer — show me/);
  assert.match(src, /Not sure — teach me/);
  assert.match(src, /done === items\.length/);
  assert.match(src, /navigator\.clipboard\.writeText/);
  assert.match(src, /Say these back out loud/);
  assert.match(src, /Lesson progress/);
  assert.match(src, /Your win from this lesson/);
  assert.match(src, /WorkshopBanner/);
  assert.ok(!src.includes('###'), 'renderer never prints raw markdown');
});

test('study guide parity: generated from the same bodies, callouts preserved', () => {
  const md = read('public/dss-sprint-study-guide.md');
  const html = read('public/dss-sprint-study-guide.html');
  for (const { n } of lessons) {
    assert.ok(md.includes(`## Lesson ${n}:`), `guide md lesson ${n}`);
    assert.ok(html.includes(`Lesson ${n}:`), `guide html lesson ${n}`);
  }
  assert.equal((md.match(/\*\*Think first:\*\*/g) || []).length, 56); // hook + scenario judgement per lesson
  assert.equal((html.match(/callout think/g) || []).length, 56);
  assert.equal((md.match(/Pause and think/g) || []).length, 28);
  assert.match(html, /<details><summary>Tap to see the answer<\/summary>/);
  const plan = buildSprintCoursePlan();
  const transcripts = plan.modules.flatMap((m) => m.lessons.map((l) => l.transcript));
  assert.equal(transcripts.length, 28);
  assert.ok(transcripts.every((t) => t.includes('**Think first:**')), 'loader transcripts carry hooks');
});

test('every lesson has a real-life scenario card with weak vs strong and judgement prompt', () => {
  for (const { n, body, sections } of lessons) {
    const scenario = sections.find((s) => s.kind === 'scenario');
    assert.ok(scenario, `lesson ${n} scenario section`);
    assert.match(body, /[Ww]eak/, `lesson ${n} weak response shown`);
    assert.match(body, /[Ss]trong/, `lesson ${n} strong response shown`);
    assert.match(body, /Illustrative teaching scenario/, `lesson ${n} labelled illustrative`);
    assert.match(body, /Which response above is stronger, and why\?/, `lesson ${n} judgement prompt`);
  }
});

test('completion mechanics: dashboard momentum and admin funnel vs 80% target', () => {
  const dash = read('src/app/dss/(trainee)/dashboard/page.tsx');
  assert.match(dash, /Your momentum/);
  assert.match(dash, /Continue where I stopped/);
  assert.match(dash, /weeklyTarget/);
  assert.match(dash, /No shame/);
  const overview = read('src/lib/dss/admin-overview.ts');
  assert.match(overview, /targetPercent: 80/);
  assert.match(overview, /inactive3Days/);
  assert.match(overview, /completionRatePercent/);
  const admin = read('src/app/dss/admin/page.tsx');
  assert.match(admin, /Completion — target 80%/);
  assert.match(admin, /Needs a nudge/);
});
