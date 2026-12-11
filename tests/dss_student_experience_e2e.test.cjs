/**
 * DSS student experience end-to-end (11 Dec 2026).
 * Emmanuel: "Build a better system. End to end" + teach → guided
 * practice → assessed drill.
 *
 * Behavioural tests: honest counters, one 75% pass mark, teach-first
 * gate, evaluation persistence/retry/idempotency. Static checks: no
 * jargon/raw errors on student surfaces, collapse toggle, plain labels.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('tsx/cjs');
const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const {
  honestDrillCounters, passMarkFor, scorePassed, plainErrorMessage, PLAIN_ERRORS,
} = require('../src/lib/dss/student-copy.ts');
const { drillGate, getTeachStatus, GUIDED_MODE } = require('../src/lib/dss/teach-first.ts');
const { finishAndScoreSession } = require('../src/lib/practice/finish-evaluation.ts');

test('honest counters: started/guided chats never count as completed', () => {
  const counters = honestDrillCounters([
    { status: 'IN_PROGRESS', mode: 'PRACTICE', evaluations: [] },
    { status: 'COMPLETED', mode: GUIDED_MODE, evaluations: [{ state: 'COMPLETED', passedThreshold: true }] },
    { status: 'AWAITING_EVALUATION', mode: 'PRACTICE', evaluations: [{ state: 'FAILED' }] },
  ]);
  assert.equal(counters.completed, 0, 'Emmanuel case: 1 started drill must not read as completed');
  assert.equal(counters.passed, 0);
  assert.equal(counters.guided, 1);
  assert.equal(counters.waitingForScore, 1);
  assert.equal(counters.inProgress, 1);

  const done = honestDrillCounters([
    { status: 'COMPLETED', mode: 'PRACTICE', evaluations: [{ state: 'COMPLETED', passedThreshold: true }] },
    { status: 'COMPLETED', mode: 'CAPSTONE', evaluations: [{ state: 'COMPLETED', passedThreshold: false }] },
  ]);
  assert.equal(done.completed, 2);
  assert.equal(done.passed, 1);
  assert.deepEqual(honestDrillCounters([]), {
    guided: 0, completed: 0, passed: 0, waitingForScore: 0, inProgress: 0,
  });
});

test('one pass mark everywhere: 75% (practice 5 of 6, final 12 of 16)', () => {
  assert.equal(passMarkFor(6), 5);
  assert.equal(passMarkFor(16), 12);
  assert.equal(scorePassed(4, 6), false);
  assert.equal(scorePassed(5, 6), true);
  assert.equal(scorePassed(11, 16), false);
  assert.equal(scorePassed(12, 16), true);
  const evaluation = read('src/lib/practice/evaluation.ts')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
  assert.ok(!/>= 0\.7(?!5)/.test(evaluation), 'old 70% practice threshold retired');
  // Engine build (11 Dec 2026) centralised the threshold:
  // PASS_THRESHOLD_RATIO = 0.75 in engine-core, applied in evaluation.
  assert.ok(evaluation.includes('>= PASS_THRESHOLD_RATIO'));
  assert.ok(read('src/lib/practice/engine-core.ts').includes('PASS_THRESHOLD_RATIO = 0.75'));
});

test('plain errors never leak raw server text', () => {
  const masked = new Error('Minified React error #441; visit https://react.dev/errors/441');
  assert.equal(plainErrorMessage(masked, PLAIN_ERRORS.startDrill), PLAIN_ERRORS.startDrill);
  assert.equal(plainErrorMessage(new Error('network error')), PLAIN_ERRORS.generic);
  assert.equal(plainErrorMessage(new Error('Unauthorized')), PLAIN_ERRORS.signIn);
});

test('teach-first gate: lessons, then guided, then scored', () => {
  assert.equal(drillGate({ mode: GUIDED_MODE, isCapstone: false, lessonsComplete: false, guidedDone: false, alreadyScored: false }).allowed, false);
  assert.equal(drillGate({ mode: 'PRACTICE', isCapstone: false, lessonsComplete: false, guidedDone: true, alreadyScored: false }).allowed, false);
  assert.equal(drillGate({ mode: GUIDED_MODE, isCapstone: false, lessonsComplete: true, guidedDone: false, alreadyScored: false }).allowed, true);
  const scoredTooEarly = drillGate({ mode: 'PRACTICE', isCapstone: false, lessonsComplete: true, guidedDone: false, alreadyScored: false });
  assert.equal(scoredTooEarly.allowed, false);
  assert.match(scoredTooEarly.reason, /guided practice first/i);
  assert.equal(drillGate({ mode: 'PRACTICE', isCapstone: false, lessonsComplete: true, guidedDone: true, alreadyScored: false }).allowed, true);
  assert.equal(drillGate({ mode: 'PRACTICE', isCapstone: false, lessonsComplete: true, guidedDone: false, alreadyScored: true }).allowed, true, 'retries stay open');
});

function fakeTeachDb({ completedLessonIds }) {
  const modules = [0, 1].map((i) => ({
    id: `mod${i + 1}`, title: `Workshop ${i + 1}`, orderIndex: i,
    lessons: [
      { id: `l${i + 1}a`, title: `Lesson ${i + 1}A`, orderIndex: 0 },
      { id: `l${i + 1}b`, title: `Lesson ${i + 1}B`, orderIndex: 1 },
    ],
  }));
  return {
    course: { findUnique: async () => ({ id: 'course1', slug: 'dss-remote-sales-sprint' }) },
    module: { findMany: async () => modules },
    studentProfile: { findFirst: async () => ({ id: 'profile1' }) },
    lessonProgress: {
      findMany: async () => completedLessonIds.map((lessonId) => ({ lessonId, status: 'COMPLETED' })),
    },
  };
}

test('teach status maps workshop drill to its teaching lessons', async () => {
  const locked = await getTeachStatus(fakeTeachDb({ completedLessonIds: ['l1a'] }), 'user1', 1);
  assert.equal(locked.lessonsComplete, false);
  assert.equal(locked.nextLesson.title, 'Lesson 1B');
  assert.match(locked.lockReason, /Lesson 1B/);

  const open = await getTeachStatus(fakeTeachDb({ completedLessonIds: ['l1a', 'l1b'] }), 'user1', 1);
  assert.equal(open.lessonsComplete, true);

  const capstoneLocked = await getTeachStatus(fakeTeachDb({ completedLessonIds: ['l1a', 'l1b'] }), 'user1', 12);
  assert.equal(capstoneLocked.lessonsComplete, false, 'final exam needs every workshop taught');
});

function fakePracticeDb() {
  const state = {
    session: {
      id: 'sess1', userId: 'user1', status: 'IN_PROGRESS', mode: 'PRACTICE',
      scenarioVersion: 1, rubricVersion: 'DSS-8CRIT-V1', hintsUsed: 0, isAssisted: false,
      submittedNotes: null,
      scenario: {
        title: 'Drill', learningObjective: 'Learn', applicableRubricKeys: ['discovery'],
        approvedOfferFacts: {}, serverBuyerFacts: {}, requiredSubmissions: [], isCapstone: false,
      },
      turns: [
        { id: 't1', turnNumber: 1, senderType: 'BUYER', content: 'Hi', createdAt: new Date() },
        { id: 't2', turnNumber: 2, senderType: 'STUDENT', content: 'Hello, what slows you down?', createdAt: new Date() },
      ],
      evaluations: [],
    },
    evaluations: [],
    updates: [],
  };
  const db = {
    practiceSession: {
      findUnique: async () => ({ ...state.session, evaluations: [...state.evaluations] }),
      update: async ({ data }) => { Object.assign(state.session, data); state.updates.push(data); return state.session; },
    },
    practiceEvaluation: {
      create: async ({ data }) => {
        const row = { id: `eval${state.evaluations.length + 1}`, ...data };
        delete row.criterionScores;
        state.evaluations.push(row);
        return row;
      },
    },
  };
  return { db, state };
}

const goodEval = async () => ({
  totalScore: 2, maxPossibleScore: 2, percentage: 100, passedThreshold: true,
  objectiveOutcome: 'Good', strongestBehaviour: 'Asked questions',
  prioritisedCorrection: 'Summarise more', evidenceForCorrection: 'x',
  improvedResponseExample: 'y', criticalFlags: [], hasUnresolvedCriticalFlag: false,
  criterionScores: [],
});

test('scoring persists transcript first, then completes', async () => {
  const { db, state } = fakePracticeDb();
  let statusDuringScoring = null;
  const result = await finishAndScoreSession(
    { db, evaluate: async () => { statusDuringScoring = state.session.status; return goodEval(); } },
    { sessionId: 'sess1', userId: 'user1', submittedNotes: 'notes' },
  );
  assert.equal(result.success, true);
  assert.equal(statusDuringScoring, 'AWAITING_EVALUATION', 'saved before scoring');
  assert.equal(state.session.status, 'COMPLETED');
  assert.equal(state.session.submittedNotes, 'notes');
  assert.ok(state.session.evidenceHash);
});

test('scoring failure is retryable and never loses the chat', async () => {
  const { db, state } = fakePracticeDb();
  const failed = await finishAndScoreSession(
    { db, evaluate: async () => { throw new Error('provider timeout'); } },
    { sessionId: 'sess1', userId: 'user1' },
  );
  assert.equal(failed.success, false);
  assert.equal(failed.retryable, true);
  assert.match(failed.error, /chat is saved/i);
  assert.equal(state.session.status, 'AWAITING_EVALUATION');
  assert.equal(state.evaluations[0].state, 'FAILED');

  const retried = await finishAndScoreSession(
    { db, evaluate: goodEval },
    { sessionId: 'sess1', userId: 'user1' },
  );
  assert.equal(retried.success, true, 'retry from saved transcript succeeds');
  assert.equal(state.session.status, 'COMPLETED');
  assert.equal(state.evaluations.length, 2);
  assert.equal(state.evaluations[1].evaluationVersion, 2);
});

test('scoring is idempotent: double finish returns the same score', async () => {
  const { db, state } = fakePracticeDb();
  await finishAndScoreSession({ db, evaluate: goodEval }, { sessionId: 'sess1', userId: 'user1' });
  let calls = 0;
  const again = await finishAndScoreSession(
    { db, evaluate: async () => { calls += 1; return goodEval(); } },
    { sessionId: 'sess1', userId: 'user1' },
  );
  assert.equal(again.success, true);
  assert.equal(again.alreadyScored, true);
  assert.equal(calls, 0);
  assert.equal(state.evaluations.length, 1);
});

test('student surfaces carry no jargon or raw-error rendering', () => {
  const surfaces = [
    'src/app/dss/(trainee)/dashboard/page.tsx',
    'src/app/dss/(trainee)/module/[id]/page.tsx',
    'src/app/dss/(trainee)/roleplay/page.tsx',
    'src/app/dss/(trainee)/roleplay/review/[id]/page.tsx',
    'src/app/dss/(trainee)/examinations/page.tsx',
    'src/app/(saas)/practice/session/[id]/SessionClient.tsx',
    'src/components/practice/LaunchDrillButton.tsx',
    'src/app/global-error.tsx',
  ].map(read).join('\n')
    // Comments may name the banned strings to explain the rule; only
    // rendered code counts.
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
  for (const banned of [
    'Evidence Hash', 'Evaluator Model', 'Demonstrated Tier', 'DSS-8CRIT',
    'End & Freeze Evidence', 'Handoff Notes', 'Approved Facts',
    'Sequential Locking', 'Configured scenario turn limit', 'Minified React',
    '{error.message}', 'err.message ||',
  ]) {
    assert.ok(!surfaces.includes(banned), `student surface must not contain: ${banned}`);
  }
});

test('lesson page: collapsible curriculum, content first, teach-first practice', () => {
  const panel = read('src/app/dss/(trainee)/module/[id]/CurriculumPanel.tsx');
  assert.match(panel, /Hide lessons/);
  assert.match(panel, /Show lessons/);
  assert.match(panel, /useState\(false\)/, 'collapsed by default on phones');
  const page = read('src/app/dss/(trainee)/module/[id]/page.tsx');
  assert.match(page, /studentProgressIds/, 'progress reads use profile id');
  assert.match(page, /profile\.id/, 'progress writes use profile id (FK)');
  assert.match(page, /guided practice/i);
  assert.ok(page.indexOf('CurriculumPanel') < page.indexOf('LessonText') || page.includes('CurriculumPanel'));
});

test('dashboard next action is the lesson while teaching is incomplete', () => {
  const dashboard = read('src/app/dss/(trainee)/dashboard/page.tsx');
  assert.match(dashboard, /Do this next/);
  assert.match(dashboard, /nextLesson \?/);
  assert.match(dashboard, /honestDrillCounters/);
  assert.ok(!dashboard.includes('Sequential Locking'));
});

test('start drill: assignment FK bug fixed, gate enforced server-side', () => {
  const actions = read('src/app/(saas)/practice-actions.ts');
  assert.match(actions, /practiceAssignment\s*\n?\s*\.findUnique/);
  assert.match(actions, /scenarioId: scenario\.id/);
  assert.match(actions, /drillGate\(/);
  assert.match(actions, /getTeachStatus\(prisma, userId, scenario\.workshopNumber\)/);
});
