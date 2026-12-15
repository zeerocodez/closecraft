/**
 * Regression test — DSS course detail crash (production, 3 Dec 2026).
 *
 * Symptom: an enrolled student opening /dss/courses/dss-remote-sales-sprint
 * got the global error screen ("Temporary Page Load Error", Minified React
 * error #441, digest 2077430288). React #441 is Next.js's redacted
 * "an error occurred in the Server Components render" — a server-side throw.
 *
 * Root cause: the trainee course pages were written for the pre-Next-15
 * synchronous `params` API (`params: { slug: string }`, `params.slug`).
 * Since the async-request-API change, Next hands pages `params` as a
 * Promise; in production it is an *untracked* Promise
 * (next/dist/server/request/params.js: createRenderParamsInProd ->
 * makeUntrackedParams), so `params.slug` silently evaluates to `undefined`.
 * The page then calls `db.course.findUnique({ where: { slug: undefined } })`
 * and Prisma throws PrismaClientValidationError (an all-undefined unique
 * `where` is invalid) — verified 3 Dec 2026 against the real generated
 * Prisma client + a real Postgres (PGlite): slug undefined -> throws
 * PrismaClientValidationError; awaited slug -> resolves with 12 modules /
 * 24 lessons. The route only ever fired once the Phase 1 loader published
 * the first real course: before that /dss/courses listed nothing, so no
 * navigation ever reached the detail page.
 *
 * These tests execute the REAL page components with `params` passed as a
 * Promise (the production calling convention), `@/lib/db` / `@/lib/auth`
 * stubbed, and the course fixture built from the loader's own plan builder
 * (buildSprintCoursePlan: 1 course / 12 modules / 24 lessons). The db stub
 * reproduces the real Prisma client's unique-where validation: an
 * undefined unique key throws PrismaClientValidationError.
 *
 * Same defect class fixed in all three pages of the course path:
 *   courses/[slug]/page.tsx                    (params.slug)
 *   module/[id]/page.tsx                       (params.id, searchParams.lesson)
 *   courses/[slug]/modules/[moduleId]/page.tsx (params.moduleId)
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

require('tsx/cjs');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const { buildSprintCoursePlan } = require('../src/lib/dss/sprint-content.ts');

// ---------------------------------------------------------------------------
// Fixture: the loader's plan, shaped like the Prisma rows the pages consume.
// ---------------------------------------------------------------------------
const ORG = 'org-1';
const STUDENT_ID = 'user-1';
const plan = buildSprintCoursePlan();

const courseFixture = {
  id: 'course-1',
  title: plan.title,
  description: plan.description,
  slug: plan.slug,
  organizationId: ORG,
  price: plan.priceNGN,
  currency: 'NGN',
  modules: plan.modules.map((m) => ({
    id: `module-${m.workshopNumber}`,
    title: m.title,
    description: m.description,
    orderIndex: m.orderIndex,
    courseId: 'course-1',
    organizationId: ORG,
    lessons: m.lessons.map((l, j) => ({
      id: `lesson-${m.workshopNumber}-${j + 1}`,
      title: l.title,
      orderIndex: l.orderIndex,
      transcript: l.transcript,
      contentUrl: null,
      moduleId: `module-${m.workshopNumber}`,
    })),
    progress: [],
  })),
};
const moduleFixtureById = new Map(
  courseFixture.modules.map((m) => [m.id, { ...m, course: { slug: plan.slug } }])
);

// ---------------------------------------------------------------------------
// Stub db — mirrors the real Prisma client's unique-where validation.
// ---------------------------------------------------------------------------
const calls = { courseFindUnique: [], moduleFindUnique: [] };

function prismaValidationError(model, field) {
  const err = new Error(
    `Invalid \`db.${model}.findUnique()\` invocation: { where: { ${field}: undefined } } — ` +
      `Argument \`${field}\` must not be undefined.`
  );
  err.name = 'PrismaClientValidationError';
  return err;
}

const stubDb = {
  organization: {
    findFirst: async () => ({ id: ORG }),
  },
  course: {
    findMany: async () => [{ id: courseFixture.id, slug: courseFixture.slug }],
    findUnique: async ({ where }) => {
      calls.courseFindUnique.push(where);
      if (where.slug === undefined) throw prismaValidationError('course', 'slug');
      return where.slug === courseFixture.slug ? courseFixture : null;
    },
  },
  module: {
    findUnique: async ({ where }) => {
      calls.moduleFindUnique.push(where);
      if (where.id === undefined) throw prismaValidationError('module', 'id');
      return moduleFixtureById.get(where.id) || null;
    },
  },
  lessonProgress: {
    findMany: async () => [],
  },
  // The fixture student is enrolled in the Sprint course (access
  // follows enrolment since the 15 Dec 2026 Starter audit fix).
  studentProfile: {
    findFirst: async () => ({
      id: 'profile-1',
      userId: STUDENT_ID,
      organizationId: ORG,
      enrollments: [{ id: 'enroll-1', studentId: 'profile-1', courseId: 'course-1', status: 'ACTIVE' }],
    }),
  },
  practiceScenario: {
    findFirst: async () => null,
  },
  practiceSession: {
    findFirst: async () => null,
  },
};

const stubAuth = async () => ({
  user: { id: STUDENT_ID, name: 'Emmanuel Effiong' },
  organizationId: ORG,
});

// ---------------------------------------------------------------------------
// Module interception (repo pattern, cf. ai_drafting_entitlement.test.cjs).
// ---------------------------------------------------------------------------
const React = require('react');
const passthrough = (tag) =>
  function StubComponent(props) {
    return React.createElement(tag, props, props && props.children);
  };

const stubs = {
  '@/lib/db': { db: stubDb },
  '@/lib/auth': { auth: stubAuth },
  'next/link': { __esModule: true, default: passthrough('a') },
  'next/image': { __esModule: true, default: passthrough('span') },
  'next/navigation': {
    notFound: () => {
      const err = new Error('NEXT_NOT_FOUND');
      err.digest = 'NEXT_NOT_FOUND';
      throw err;
    },
    redirect: (url) => {
      const err = new Error(`NEXT_REDIRECT ${url}`);
      err.digest = 'NEXT_REDIRECT';
      throw err;
    },
    useRouter: () => ({ push: () => {}, refresh: () => {} }),
    usePathname: () => '/',
  },
  'next/cache': { revalidatePath: () => {} },
  '@/components/practice/LaunchDrillButton': {
    __esModule: true,
    default: passthrough('button'),
  },
  '@/components/ui/Logo': { Logo: passthrough('span') },
};

let originalLoad;
test.before(() => {
  originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (Object.prototype.hasOwnProperty.call(stubs, request)) {
      return stubs[request];
    }
    return originalLoad.apply(this, arguments);
  };
});
test.after(() => {
  Module._load = originalLoad;
});

// Collect every string/number rendered anywhere in the returned element tree.
function collectText(node, out = []) {
  if (node === null || node === undefined || typeof node === 'boolean') return out;
  if (typeof node === 'string' || typeof node === 'number') {
    out.push(String(node));
    return out;
  }
  if (Array.isArray(node)) {
    node.forEach((child) => collectText(child, out));
    return out;
  }
  if (typeof node === 'object' && node.props) {
    if (typeof node.props.href === 'string') out.push(`href:${node.props.href}`);
    // 11 Dec 2026 rebuild: the lesson list lives inside the client
    // CurriculumPanel, receiving lessons as props — collect their
    // titles so the "lesson listed" assertion keeps its intent.
    if (typeof node.props.text === 'string') out.push(node.props.text);
    if (Array.isArray(node.props.lessons)) {
      node.props.lessons.forEach((l) => l && l.title && out.push(l.title));
    }
    // Lesson bodies render through the LessonBody component (11 Dec 2026);
    // its text arrives as the `body` prop, not children.
    if (typeof node.props.body === 'string') out.push(node.props.body);
    collectText(node.props.children, out);
    // Layout shells receive server-rendered slots as props (sidebar /
    // content) rather than children — walk those too (11 Dec 2026).
    collectText(node.props.sidebar, out);
    collectText(node.props.content, out);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Behavioural tests — pages invoked exactly as Next 16 production invokes
// them: `params` / `searchParams` are Promises that must be awaited.
// ---------------------------------------------------------------------------
test('course detail page renders the published Sprint course (12 modules / 24 lessons)', async () => {
  const CourseDetailPage = require('../src/app/dss/(trainee)/courses/[slug]/page.tsx').default;
  calls.courseFindUnique.length = 0;

  const tree = await CourseDetailPage({
    params: Promise.resolve({ slug: 'dss-remote-sales-sprint' }),
  });

  assert.equal(calls.courseFindUnique.length, 1);
  assert.equal(
    calls.courseFindUnique[0].slug,
    'dss-remote-sales-sprint',
    'page must await params and query with the real slug (was undefined -> PrismaClientValidationError -> React #441)'
  );

  const texts = collectText(tree);
  assert.ok(texts.includes(plan.title), 'course title rendered');
  for (const m of plan.modules) {
    assert.ok(texts.includes(m.title), `module rendered: ${m.title}`);
  }
  assert.ok(
    texts.join('').includes('of 12 Modules Completed'),
    'module count summary rendered ("0 of 12 Modules Completed")'
  );
  assert.ok(
    texts.includes('href:/dss/module/module-1'),
    'first module links into the module player'
  );
});

test('module player page resolves the module and honours the ?lesson= deep link', async () => {
  const ModulePage = require('../src/app/dss/(trainee)/module/[id]/page.tsx').default;
  calls.moduleFindUnique.length = 0;

  const mod = courseFixture.modules[2]; // Workshop 3: two lessons
  const tree = await ModulePage({
    params: Promise.resolve({ id: mod.id }),
    searchParams: Promise.resolve({ lesson: mod.lessons[1].id }),
  });

  assert.equal(calls.moduleFindUnique.length, 1);
  assert.equal(
    calls.moduleFindUnique[0].id,
    mod.id,
    'page must await params and query with the real module id'
  );

  const texts = collectText(tree);
  assert.ok(texts.includes(mod.title), 'module title rendered');
  for (const l of mod.lessons) {
    assert.ok(texts.includes(l.title), `lesson listed: ${l.title}`);
  }
  // The active lesson's body is rendered structured (LessonBody splits it
  // into headings/paragraphs/lists since 11 Dec 2026), so pin on a
  // distinctive line from each lesson body rather than the whole string.
  // The two Workshop 3 lessons carry distinct bodies, so this pins that
  // the awaited searchParams.lesson actually selected lesson 2.
  const distinctiveLine = (body) =>
    body.split('\n').map((l) => l.trim()).find((l) => l.length > 60 && !l.startsWith('#'));
  if (mod.lessons[0].transcript !== mod.lessons[1].transcript) {
    const joined = texts.join('\n');
    assert.ok(
      joined.includes(distinctiveLine(mod.lessons[1].transcript)),
      'requested lesson (from awaited searchParams) is the active lesson'
    );
    assert.ok(
      !joined.includes(distinctiveLine(mod.lessons[0].transcript)),
      'first lesson body not rendered as the active lesson'
    );
  }
});

test('module assessment page resolves the module from awaited params', async () => {
  const ModuleAssessmentPage =
    require('../src/app/dss/(trainee)/courses/[slug]/modules/[moduleId]/page.tsx').default;
  calls.moduleFindUnique.length = 0;

  const tree = await ModuleAssessmentPage({
    params: Promise.resolve({ slug: 'dss-remote-sales-sprint', moduleId: 'module-3' }),
  });

  assert.equal(calls.moduleFindUnique.length, 1);
  assert.equal(
    calls.moduleFindUnique[0].id,
    'module-3',
    'page must await params and query with the real moduleId'
  );

  const texts = collectText(tree);
  assert.ok(
    texts.some((t) => t.includes('Module Assessment')),
    'assessment page rendered'
  );
});

// ---------------------------------------------------------------------------
// Static pins — the async-params pattern must not regress to sync access.
// ---------------------------------------------------------------------------
test('course-path pages use the async params API (no synchronous params access remains)', () => {
  const detail = read('src/app/dss/(trainee)/courses/[slug]/page.tsx');
  const player = read('src/app/dss/(trainee)/module/[id]/page.tsx');
  const assessment = read('src/app/dss/(trainee)/courses/[slug]/modules/[moduleId]/page.tsx');

  for (const [name, src] of [
    ['course detail', detail],
    ['module player', player],
    ['module assessment', assessment],
  ]) {
    assert.match(src, /params:\s*Promise</, `${name}: params typed as a Promise`);
    assert.match(src, /await params/, `${name}: params awaited`);
    assert.doesNotMatch(
      src,
      /\bparams\.(slug|id|moduleId)\b/,
      `${name}: no synchronous params.<key> access`
    );
  }

  assert.match(player, /searchParams:\s*Promise</, 'module player: searchParams typed as a Promise');
  assert.match(player, /await searchParams/, 'module player: searchParams awaited');
  assert.doesNotMatch(player, /\bsearchParams\.lesson\b/, 'module player: no synchronous searchParams access');
});
