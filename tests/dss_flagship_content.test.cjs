/**
 * DSS Flagship lesson content + drill mapping (11 Dec 2026).
 * Emmanuel: "Use your recommendation to run this build" — adopting
 * DSS_WORLD_CLASS_PLAN.md. All 32 Flagship lessons written to the
 * immersive Sprint standard; Flagship lessons map to workshop drills
 * BY SKILL so flagship-only students get teach → guided → assessed.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('tsx/cjs');
const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const { parseLesson } = require('../src/lib/dss/lesson-parse.ts');
const { FLAGSHIP_LESSON_BODIES } = require('../src/lib/dss/flagship-lesson-bodies.ts');
const {
  buildFlagshipCoursePlan,
  WORKSHOP_FLAGSHIP_LESSONS,
  FLAGSHIP_LESSON_WORKSHOP,
  flagshipWeekWorkshops,
} = require('../src/lib/dss/flagship-content.ts');
const { getTeachStatus } = require('../src/lib/dss/teach-first.ts');

const lessons = Object.entries(FLAGSHIP_LESSON_BODIES).map(([n, body]) => ({
  n: Number(n),
  body,
  sections: parseLesson(body),
}));

test('all 32 Flagship lessons parse immersive, no raw markdown leaks', () => {
  assert.equal(lessons.length, 32);
  for (const { n, body, sections } of lessons) {
    const kinds = sections.map((s) => s.kind);
    for (const required of ['outcome', 'learn', 'scenario', 'microcheck', 'keypoints', 'practice', 'quickcheck', 'nextstep']) {
      assert.ok(kinds.includes(required), `lesson ${n} missing ${required} section`);
    }
    assert.ok(!JSON.stringify(sections).includes('###'), `lesson ${n} leaks raw ###`);
    const words = body.split(/\s+/).length;
    // Re-pinned 11 Dec 2026 (curriculum redo): extended lessons run to
    // ~1,760 words; cap 1,800 keeps lessons phone-readable.
    assert.ok(words >= 1000 && words <= 1800, `lesson ${n} word count ${words}`);
    assert.match(body, /\*\*Think first:\*\*/, `lesson ${n} hook`);
    const callouts = sections.flatMap((s) => ('blocks' in s ? s.blocks.filter((b) => b.type === 'callout') : []));
    assert.ok(callouts.length >= 4, `lesson ${n} callouts ${callouts.length}`);
    const kindsSet = new Set(callouts.map((c) => c.kind));
    assert.ok(kindsSet.has('think') && kindsSet.has('remember') && kindsSet.has('watchout'),
      `lesson ${n} callout variety: ${[...kindsSet].join(',')}`);
  }
});

test('quick check 4 + pause-and-think 2, answers never inline', () => {
  for (const { n, sections } of lessons) {
    const qc = sections.find((s) => s.kind === 'quickcheck');
    assert.equal(qc.items.length, 4, `lesson ${n} quick check`);
    for (const item of qc.items) {
      assert.ok(item.question.length > 10 && item.answer.length > 10, `lesson ${n} Q/A`);
      assert.ok(!item.question.includes('Answer:'), `lesson ${n} answer leak`);
    }
    const micro = sections.find((s) => s.kind === 'microcheck');
    assert.equal(micro.items.length, 2, `lesson ${n} micro-check`);
  }
});

test('honest claims: no income promises, stats sourced/dated', () => {
  for (const { n, body } of lessons) {
    const claim = body.match(/(we|dss) guarantees? (you|income|a job|employment)/i);
    assert.ok(!claim, `lesson ${n} guarantee claim: ${claim && claim[0]}`);
    if (/\$800|10–15%/.test(body)) {
      assert.match(body, /December 2026/, `lesson ${n} stat dated`);
      assert.match(body, /not a promise/, `lesson ${n} stat honesty note`);
    }
  }
});

test('flagship plan carries bodies + verified watch section through loader plan', () => {
  const plan = buildFlagshipCoursePlan();
  assert.equal(plan.modules.length, 8);
  const all = plan.modules.flatMap((m) => m.lessons);
  assert.equal(all.length, 32);
  assert.deepEqual(all.map((l) => l.lessonNumber), Array.from({ length: 32 }, (_, i) => i + 1));
  for (const lesson of all) {
    assert.ok(lesson.transcript.includes('### What you will be able to do'), `lesson ${lesson.lessonNumber} body`);
    assert.ok(lesson.transcript.length > 4000, `lesson ${lesson.lessonNumber} full body, not stub`);
  }
  const withVideos = all.filter((l) => l.transcript.includes('### Watch (optional, supplementary)'));
  assert.ok(withVideos.length >= 20, `supplementary videos on ${withVideos.length}/32 lessons`);
  for (const lesson of withVideos) {
    assert.match(lesson.transcript, /youtube\.com\/watch\?v=/, 'verified YouTube URL form');
  }
});

test('drill mapping by skill covers every workshop and lesson', () => {
  for (let ws = 1; ws <= 12; ws += 1) {
    assert.ok(WORKSHOP_FLAGSHIP_LESSONS[ws]?.length > 0, `workshop ${ws} mapped`);
    for (const n of WORKSHOP_FLAGSHIP_LESSONS[ws]) {
      assert.ok(n >= 1 && n <= 32, `workshop ${ws} lesson ${n} in range`);
    }
  }
  assert.equal(WORKSHOP_FLAGSHIP_LESSONS[12].length, 32, 'capstone taught by whole Flagship');
  for (let n = 1; n <= 32; n += 1) {
    assert.ok(FLAGSHIP_LESSON_WORKSHOP[n] >= 1 && FLAGSHIP_LESSON_WORKSHOP[n] <= 12, `lesson ${n} workshop`);
  }
  for (let week = 1; week <= 8; week += 1) {
    assert.ok(flagshipWeekWorkshops(week).length > 0, `week ${week} practice workshops`);
  }
});

function fakeDb({ enrolledSlugs, completedLessonIds }) {
  const sprintModules = [0, 1].map((i) => ({
    id: `smod${i + 1}`, title: `Workshop ${i + 1}`, orderIndex: i, courseId: 'sprint1',
    lessons: [
      { id: `sl${i + 1}a`, title: `Sprint Lesson ${i + 1}A`, orderIndex: 0 },
      { id: `sl${i + 1}b`, title: `Sprint Lesson ${i + 1}B`, orderIndex: 1 },
    ],
  }));
  // Flagship: 8 modules, lesson counts 3,5,4,5,4,4,3,4 = 32, ids f1..f32.
  const counts = [3, 5, 4, 5, 4, 4, 3, 4];
  let counter = 0;
  const flagshipModules = counts.map((count, i) => ({
    id: `fmod${i + 1}`, title: `Week ${i + 1}`, orderIndex: i, courseId: 'flag1',
    lessons: Array.from({ length: count }, (_, j) => {
      counter += 1;
      return { id: `f${counter}`, title: `Flagship Lesson ${counter}`, orderIndex: j };
    }),
  }));
  const courses = {
    'dss-remote-sales-sprint': { id: 'sprint1', slug: 'dss-remote-sales-sprint' },
    'dss-founding-cohort': { id: 'flag1', slug: 'dss-founding-cohort' },
  };
  return {
    course: {
      findUnique: async ({ where }) => courses[where.slug] || null,
      findMany: async ({ where }) =>
        Object.values(courses).filter((c) => where.id.in.includes(c.id)),
    },
    module: {
      findMany: async ({ where }) =>
        where.courseId === 'flag1' ? flagshipModules : sprintModules,
    },
    studentProfile: {
      findFirst: async () => ({
        id: 'profile1',
        enrollments: enrolledSlugs.map((slug) => ({
          status: 'ACTIVE',
          courseId: courses[slug].id,
        })),
      }),
    },
    lessonProgress: {
      findMany: async () =>
        completedLessonIds.map((lessonId) => ({ lessonId, status: 'COMPLETED' })),
    },
  };
}

test('flagship-only student is taught by Flagship lessons, not Sprint', async () => {
  // Workshop 5 (appointments/discovery) maps to Flagship lessons 12, 14, 15.
  const locked = await getTeachStatus(
    fakeDb({ enrolledSlugs: ['dss-founding-cohort'], completedLessonIds: ['f12'] }),
    'user1', 5,
  );
  assert.equal(locked.path, 'flagship');
  assert.equal(locked.lessonsComplete, false);
  assert.equal(locked.nextLesson.title, 'Flagship Lesson 14');
  assert.match(locked.lockReason, /Flagship lessons/);

  const open = await getTeachStatus(
    fakeDb({ enrolledSlugs: ['dss-founding-cohort'], completedLessonIds: ['f12', 'f14', 'f15'] }),
    'user1', 5,
  );
  assert.equal(open.lessonsComplete, true, 'guided practice unlocks after Flagship teaching');
});

test('both-routes student unlocks via whichever path completes first', async () => {
  const viaSprint = await getTeachStatus(
    fakeDb({
      enrolledSlugs: ['dss-remote-sales-sprint', 'dss-founding-cohort'],
      completedLessonIds: ['sl1a', 'sl1b'],
    }),
    'user1', 1,
  );
  assert.equal(viaSprint.lessonsComplete, true);
  assert.equal(viaSprint.path, 'sprint');

  const viaFlagship = await getTeachStatus(
    fakeDb({
      enrolledSlugs: ['dss-remote-sales-sprint', 'dss-founding-cohort'],
      completedLessonIds: ['f1', 'f2', 'f7', 'f8'],
    }),
    'user1', 1,
  );
  assert.equal(viaFlagship.lessonsComplete, true);
  assert.equal(viaFlagship.path, 'flagship');
});

test('flagship study guide generated single-source, md + html parity', () => {
  const md = read('public/dss-flagship-study-guide.md');
  const html = read('public/dss-flagship-study-guide.html');
  assert.match(md, /Flagship Study Guide/);
  assert.match(md, /## Lesson 32:/);
  assert.match(html, /Flagship Study Guide/);
  assert.match(html, /Tap to see the answer/);
  const script = read('scripts/generate-dss-study-guide.mjs');
  assert.match(script, /flagship-lesson-bodies/);
  const modulePage = read('src/app/dss/(trainee)/module/[id]/page.tsx');
  assert.match(modulePage, /dss-flagship-study-guide\.md/);
  assert.match(modulePage, /flagshipWeekWorkshops/);
});
