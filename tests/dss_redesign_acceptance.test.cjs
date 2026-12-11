const { describe, it: test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

describe('CloseCraft HQ Phase 6: Digital Sales School (DSS) & LMS Redesign Acceptance Tests', () => {
  // RE-PINNED (DSS student-experience rebuild, 2026-12-11): Emmanuel's
  // newbie-first / almost-clear directives replaced the Phase 6 jargon
  // surfaces (Attention Pod, Sequential Progression Gated (N -> N+1),
  // Sprint filters) with plain-language equivalents. Assertions below
  // pin the same intent against the rebuilt copy and logic.

  test('1. Trainee Navigation provides mobile-responsive drawer and desktop sidebar', () => {
    const navClientPath = path.join(ROOT, 'src/app/dss/(trainee)/TraineeNavClient.tsx');
    const layoutPath = path.join(ROOT, 'src/app/dss/(trainee)/layout.tsx');
    assert.ok(fs.existsSync(navClientPath), 'TraineeNavClient must exist');
    assert.ok(fs.existsSync(layoutPath), 'Trainee layout must exist');

    const navContent = fs.readFileSync(navClientPath, 'utf8');
    const layoutContent = fs.readFileSync(layoutPath, 'utf8');

    // Mobile drawer & header
    assert.match(navContent, /md:hidden/, 'Mobile header bar present');
    assert.match(navContent, /menuOpen/, 'State for mobile drawer menu toggle');
    assert.match(navContent, /aria-expanded=\{menuOpen\}/, 'Mobile menu toggle exposes its state');

    // Core links
    assert.match(navContent, /\/dss\/dashboard/, 'Dashboard link');
    assert.match(navContent, /\/dss\/courses/, 'Courses link');
    assert.match(navContent, /\/dss\/roleplay/, 'Practice Studio link');
    assert.match(navContent, /\/dss\/examinations/, 'Assessments link');

    // Dual-role workspace switcher
    assert.match(navContent, /businessMembership/, 'Supports workspace switching for dual-role users');
    assert.match(layoutContent, /TraineeNavClient/, 'Layout wraps trainee experience in TraineeNavClient');
  });

  test('2. Student Hub Dashboard answers "What should I do right now?" with Attention Pod', () => {
    const dashPath = path.join(ROOT, 'src/app/dss/(trainee)/dashboard/page.tsx');
    assert.ok(fs.existsSync(dashPath), 'Dashboard page must exist');
    const content = fs.readFileSync(dashPath, 'utf8');

    // Attention Pod
    assert.match(content, /Do this next/, 'One dominant next action answers what to do right now');
    assert.match(content, /JourneyMap/, 'Journey map shows where the student is');
    assert.match(content, /guided practice/, 'Guided practice before scored attempts');

    // 4-Sprint curriculum roadmap
    assert.match(content, /How you get certified/, 'Plain certification path');
    assert.match(content, /12 of 16/, 'Final exam pass mark in plain words');

    // AI roleplay and competency radar
    assert.match(content, /practice chat/, 'Practice chats in plain words');
    assert.match(content, /honest|Honest/, 'Honest progress counters');
    assert.match(content, /Work placement|work placement/, 'Stage 5 linked plainly');
  });

  test('3. Course Directory and Curriculum enforces sequential prerequisite locking', () => {
    const coursesPath = path.join(ROOT, 'src/app/dss/(trainee)/courses/page.tsx');
    const courseDetailPath = path.join(ROOT, 'src/app/dss/(trainee)/courses/[slug]/page.tsx');
    assert.ok(fs.existsSync(coursesPath), 'Courses page must exist');
    assert.ok(fs.existsSync(courseDetailPath), 'Course detail page must exist');

    const coursesContent = fs.readFileSync(coursesPath, 'utf8');
    const detailContent = fs.readFileSync(courseDetailPath, 'utf8');

    assert.match(coursesContent, /My lessons/, 'Plain lessons header');
    assert.match(coursesContent, /workshops/, 'Displays workshops in plain words');

    // Gated sequential progression
    assert.match(coursesContent, /unlock one at a time/, 'States sequential gating rule in plain words');
    assert.match(detailContent, /isLocked/, 'Evaluates lock status dynamically');
    assert.match(detailContent, /[Ll]ocked/, 'Shows locked state');
  });

  test('4. Distraction-free Module Player supports video, lesson locking, and AI practice launch', () => {
    const modulePath = path.join(ROOT, 'src/app/dss/(trainee)/module/[id]/page.tsx');
    assert.ok(fs.existsSync(modulePath), 'Module player page must exist');
    const content = fs.readFileSync(modulePath, 'utf8');

    // Sequential lesson locking
    // Merge 11 Dec 2026: HEAD computes `locked` for the CurriculumPanel
    // props, main computed `isLocked` inline — either name keeps the rule.
    assert.match(content, /const (?:locked|isLocked) = index > 0 && !completedLessonIds\.has/, 'Lesson N locked until Lesson N-1 completed');
    assert.match(content, /CurriculumPanel/, 'Collapsible curriculum panel, lesson content first');
    // Plain lock label (newbie label, Emmanuel 11 Dec 2026) now lives in
    // the CurriculumPanel the page renders, not inline in the page.
    const panelContent = fs.readFileSync(
      path.join(ROOT, 'src/app/dss/(trainee)/module/[id]/CurriculumPanel.tsx'), 'utf8');
    assert.match(panelContent, /Finish the lesson before this one first/, 'Displays sequential lock indicator in plain words (newbie label, Emmanuel 11 Dec 2026)');

    // Server Action
    assert.match(content, /async function completeLesson/, 'Server-authoritative completion action');
    assert.match(content, /db\.lessonProgress\.upsert/, 'Persists lesson completion server-side');
    assert.match(content, /db\.moduleProgress\.upsert/, 'Unlocks module progress upon completing all lessons');

    // Deep link to practice drill
    assert.match(content, /roleplay\/briefing/, 'Practice goes through the teach-first briefing');
    assert.match(content, /Practise what you just learned/, 'Shows practice CTA after teaching');
  });

  test('5. Practice Studio integrates 8-criterion rubric and multi-turn buyer simulation', () => {
    const roleplayPath = path.join(ROOT, 'src/app/dss/(trainee)/roleplay/page.tsx');
    assert.ok(fs.existsSync(roleplayPath), 'Roleplay page must exist');
    const content = fs.readFileSync(roleplayPath, 'utf8');

    // Sprints
    assert.match(content, /Workshops 1–3/, 'Workshop group filter 1');
    assert.match(content, /Workshops 10–12/, 'Workshop group filter 4');
    assert.match(content, /Part 1 · Workshops 1–3/, 'Part 1 filter (plain label, Emmanuel 11 Dec 2026)');
    assert.match(content, /Part 4 · Workshops 10–12/, 'Part 4 filter (plain label, Emmanuel 11 Dec 2026)');

    // 8-criterion rubric passing threshold
    assert.match(content, /briefing/, 'Drills start from the plain briefing');
    assert.match(content, /Locked until you finish/, 'Teach-first lock explained plainly');
    assert.match(content, /buyerPersona/, 'Exposes realistic buyer persona context');
  });

  test('6. Examinations enforces full curriculum prerequisite and authoritative oversight', () => {
    const examPath = path.join(ROOT, 'src/app/dss/(trainee)/examinations/page.tsx');
    assert.ok(fs.existsSync(examPath), 'Examinations page must exist');
    const content = fs.readFileSync(examPath, 'utf8');

    // Prerequisite check
    assert.match(content, /12 of 16/, 'Pass mark stated plainly');
    assert.match(content, /[Ll]ocked|not yet/, 'Locked state explains the next step');
    assert.match(content, /teacher reviews/i, 'Human review before certificate, plain words');
    assert.match(content, /guided practice/, 'Guided practice before scored exam');
    assert.match(content, /Pass mark/, 'Defines passing threshold');
  });

  test('7. Faculty & Trainer Operations provides curriculum builder and student grading desk', () => {
    const adminPath = path.join(ROOT, 'src/app/dss/admin/page.tsx');
    const studentsPath = path.join(ROOT, 'src/app/dss/admin/students/page.tsx');
    assert.ok(fs.existsSync(adminPath), 'Admin curriculum builder exists');
    assert.ok(fs.existsSync(studentsPath), 'Admin student progress desk exists');

    const adminContent = fs.readFileSync(adminPath, 'utf8');
    const studentsContent = fs.readFileSync(studentsPath, 'utf8');

    // Phase 5 re-pin (2026-12-04): the Faculty Portal header is defined once
    // in the shared admin layout instead of being copied into the curriculum
    // page, so the header assertion now reads the layout. The "Enforce
    // Sequential Progression" control the old pin asserted was a decorative
    // toggle (no state, no handler, no persistence) inside a fake Global
    // Settings card — Phase 5 removed it; sequential progression is enforced
    // by the curriculum logic, not by an admin switch. The students table
    // columns moved with the table into its client component (the search
    // box is wired there), so those assertions read page + table together.
    const layoutContent = fs.readFileSync(path.join(ROOT, 'src/app/dss/admin/layout.tsx'), 'utf8');
    const studentsTableContent = fs.readFileSync(
      path.join(ROOT, 'src/app/dss/admin/students/StudentsTable.tsx'),
      'utf8'
    );
    assert.match(layoutContent, /Faculty Portal/, 'Faculty header');
    assert.doesNotMatch(adminContent, /Enforce Sequential Progression/, 'Decorative settings toggle removed in Phase 5');
    assert.match(studentsContent, /Student Progress (?:&|&amp;) Grades/, 'Student tracking portal');
    assert.match(studentsTableContent, /Module Progress/, 'Module progress column');
    assert.match(studentsTableContent, /Final AI Grade/, 'Final AI grade column');
  });
});
