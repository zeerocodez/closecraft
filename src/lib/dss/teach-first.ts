import { SPRINT_WORKSHOPS } from './sprint-curriculum';
import { SPRINT_COURSE_SLUG } from './sprint-content';
import { FLAGSHIP_COURSE_SLUG, WORKSHOP_FLAGSHIP_LESSONS } from './flagship-content';
import { STARTER_COURSE_SLUG } from './starter-content';
import { plainCriterion } from './student-copy';

/**
 * Teach → guided practice → assessed drill (Emmanuel, 11 Dec 2026):
 * "Students practice what they have been taught... Nobody taught me
 * about answering clients and how to respond to client enquiries
 * before sending me to the AI evaluation engine."
 *
 * Mapping audit (11 Dec 2026): Sprint modules are the 12 workshops in
 * order (module orderIndex 0–11 = workshop 1–12, load-bearing
 * convention in sprint-content.ts) and every practice scenario carries
 * its workshopNumber, so each drill's teaching lessons are that
 * workshop module's lessons. The two extra "Draft" scenarios map to
 * workshops 1 and 4 the same way. Flagship modules (8 weeks) have NO
 * defined drill mapping — flagged, not invented: flagship-only
 * students are directed to the Sprint lessons that teach each drill.
 */

export const GUIDED_MODE = 'GUIDED_PRACTICE';

export interface TeachStatus {
  workshopNumber: number;
  /** Which programme's lessons teach this drill for this student. */
  path?: 'sprint' | 'flagship' | 'starter';
  courseSlug?: string;
  /** Teaching module, or null when the Sprint curriculum is not published. */
  module: { id: string; title: string } | null;
  lessons: Array<{ id: string; title: string; completed: boolean }>;
  lessonsComplete: boolean;
  nextLesson: { id: string; title: string } | null;
  /** Plain explanation for locked states. */
  lockReason: string;
}

/**
 * LessonProgress.studentId is a foreign key to StudentProfile.id, but
 * several pages historically queried/wrote it with the auth user id —
 * progress written that way either FK-failed or never read back.
 * Resolve the profile id; read both ids so no recorded progress is lost.
 */
export async function studentProgressIds(db: any, userId: string): Promise<string[]> {
  const profile = db.studentProfile?.findFirst
    ? await db.studentProfile
        .findFirst({ where: { userId }, select: { id: true } })
        .catch(() => null)
    : null;
  return profile ? Array.from(new Set([profile.id, userId])) : [userId];
}

/**
 * Which DSS programmes this student is enrolled in, by course slug.
 * Returns null when enrolment cannot be determined (legacy callers /
 * test doubles) — getTeachStatus then keeps the original Sprint path.
 */
async function enrolledCourseSlugs(db: any, userId: string): Promise<string[] | null> {
  try {
    if (!db.studentProfile?.findFirst) return null;
    const profile = await db.studentProfile.findFirst({
      where: { userId },
      include: { enrollments: true },
    });
    if (!profile || !Array.isArray(profile.enrollments)) return null;
    const courseIds = Array.from(
      new Set(
        profile.enrollments
          .filter((e: any) => e.status === 'ACTIVE' && e.courseId)
          .map((e: any) => e.courseId as string),
      ),
    );
    if (courseIds.length === 0) return [];
    if (!db.course?.findMany) return null;
    const courses = await db.course.findMany({
      where: { id: { in: courseIds } },
      select: { slug: true },
    });
    return courses.map((c: any) => c.slug as string);
  } catch {
    return null;
  }
}

interface TeachPath {
  path: 'sprint' | 'flagship';
  courseSlug: string;
  module: { id: string; title: string } | null;
  lessons: Array<{ id: string; title: string; moduleId: string; completed: boolean }>;
  lessonsComplete: boolean;
  nextLesson: { id: string; title: string; moduleId: string } | null;
}

async function loadTeachPath(
  db: any,
  userId: string,
  workshopNumber: number,
  path: 'sprint' | 'flagship',
): Promise<TeachPath | null> {
  const slug = path === 'sprint' ? SPRINT_COURSE_SLUG : FLAGSHIP_COURSE_SLUG;
  const course = await db.course.findUnique({ where: { slug } });
  if (!course) return null;
  const modules = await db.module.findMany({
    where: { courseId: course.id },
    include: { lessons: { orderBy: { orderIndex: 'asc' } } },
    orderBy: { orderIndex: 'asc' },
  });
  if (!modules.length) return null;

  let teachingLessons: Array<{ id: string; title: string; moduleId: string }> = [];
  let moduleRow: any = null;
  if (path === 'sprint') {
    // Final exam (workshop 12) is taught by the whole Sprint.
    const teachingModules =
      workshopNumber >= 12
        ? modules
        : modules.filter((m: any) => m.orderIndex === workshopNumber - 1);
    moduleRow = teachingModules[teachingModules.length - 1] || null;
    teachingLessons = teachingModules.flatMap((m: any) =>
      (m.lessons || []).map((l: any) => ({ id: l.id, title: l.title, moduleId: m.id })),
    );
  } else {
    // Flagship lessons are numbered globally 1–32 in week order; the
    // mapping names the lessons that teach this workshop's skill.
    const wanted = new Set(WORKSHOP_FLAGSHIP_LESSONS[workshopNumber] || []);
    let counter = 0;
    for (const m of modules) {
      for (const l of m.lessons || []) {
        counter += 1;
        if (wanted.has(counter)) {
          teachingLessons.push({ id: l.id, title: l.title, moduleId: m.id });
          moduleRow = m;
        }
      }
    }
  }
  if (!teachingLessons.length) return null;

  const progressIds = await studentProgressIds(db, userId);
  const progress = await db.lessonProgress.findMany({
    where: {
      studentId: { in: progressIds },
      lessonId: { in: teachingLessons.map((l) => l.id) },
    },
  });
  const completedIds = new Set(
    progress.filter((p: any) => p.status === 'COMPLETED').map((p: any) => p.lessonId),
  );
  const lessons = teachingLessons.map((l) => ({ ...l, completed: completedIds.has(l.id) }));
  const nextLesson = lessons.find((l) => !l.completed) || null;
  return {
    path,
    courseSlug: slug,
    module: moduleRow ? { id: moduleRow.id, title: moduleRow.title } : null,
    lessons,
    lessonsComplete: lessons.length > 0 && !nextLesson,
    nextLesson,
  };
}

export async function getTeachStatus(
  db: any,
  userId: string,
  workshopNumber: number,
): Promise<TeachStatus> {
  const enrolled = await enrolledCourseSlugs(db, userId);
  const pathsToTry: Array<'sprint' | 'flagship'> =
    enrolled === null
      ? ['sprint']
      : (['sprint', 'flagship'] as const).filter((path) =>
          enrolled.includes(path === 'sprint' ? SPRINT_COURSE_SLUG : FLAGSHIP_COURSE_SLUG),
        );
  const candidates: TeachPath[] = [];
  // No Sprint/Flagship enrolment = no teaching path. The old fallback
  // to both curricula let unenrolled (and Starter-only) accounts treat
  // Sprint lessons as theirs; access now follows enrolment only.
  for (const path of pathsToTry) {
    const loaded = await loadTeachPath(db, userId, workshopNumber, path).catch(() => null);
    if (loaded) candidates.push(loaded);
  }

  if (!candidates.length) {
    return {
      workshopNumber,
      module: null,
      lessons: [],
      lessonsComplete: false,
      nextLesson: null,
      lockReason:
        'The lessons that teach this practice chat are not published yet. Start with your lessons on the home page, or contact admissions.',
    };
  }

  // Complete path wins; otherwise the path with fewest lessons left
  // (both-routes students are pointed at whichever finish is closer).
  const remaining = (c: TeachPath) => c.lessons.filter((l) => !l.completed).length;
  candidates.sort((a, b) => remaining(a) - remaining(b));
  const best = candidates[0];
  const workshop = SPRINT_WORKSHOPS.find((w) => w.workshopNumber === workshopNumber);

  return {
    workshopNumber,
    path: best.path,
    courseSlug: best.courseSlug,
    module: best.module,
    lessons: best.lessons,
    lessonsComplete: best.lessonsComplete,
    nextLesson: best.nextLesson
      ? ({ id: best.nextLesson.id, title: best.nextLesson.title, moduleId: best.nextLesson.moduleId } as any)
      : null,
    lockReason: best.lessonsComplete
      ? ''
      : best.path === 'flagship'
        ? `First learn it, then practise it. This chat is taught in your Flagship lessons${
            workshop ? ` (${workshop.focus.toLowerCase()})` : ''
          }. Finish ${best.nextLesson ? `“${best.nextLesson.title}”` : 'the lessons'} first, then this practice unlocks.`
        : `First learn it, then practise it. This chat is taught in Workshop ${workshopNumber}${
            workshop ? ` — ${workshop.focus}` : ''
          }. Finish ${best.nextLesson ? `“${best.nextLesson.title}”` : 'the lessons'} first, then this practice unlocks.`,
  };
}

export interface DrillGateInput {
  mode: string;
  isCapstone: boolean;
  lessonsComplete: boolean;
  guidedDone: boolean;
  alreadyScored: boolean;
}

export interface DrillGate {
  allowed: boolean;
  reason: string;
}

/**
 * The sequence, enforced: teaching lessons → guided practice (labelled,
 * hints welcome, not counted toward certification) → scored attempt.
 * Retries after a scored attempt stay open.
 */
export function drillGate(input: DrillGateInput): DrillGate {
  const guided = input.mode === GUIDED_MODE;
  if (!input.lessonsComplete) {
    return {
      allowed: false,
      reason: 'Finish the teaching lessons first — you practise what you have been taught.',
    };
  }
  if (guided) return { allowed: true, reason: '' };
  if (!input.guidedDone && !input.alreadyScored) {
    return {
      allowed: false,
      reason:
        'Do one guided practice first. It is the same chat with hints and a worked example, and it does not count toward your certificate — it is there so the scored attempt is never your first try.',
    };
  }
  return { allowed: true, reason: '' };
}

/** Plain recap of what the teaching lessons covered, for the briefing. */
export function teachRecap(workshopNumber: number, criterionKeys: string[] = []) {
  const workshop = SPRINT_WORKSHOPS.find((w) => w.workshopNumber === workshopNumber);
  return {
    workshopTitle: workshop ? workshop.focus : `Workshop ${workshopNumber}`,
    learned: workshop ? workshop.publicOutcomes : [],
    skillsChecked: criterionKeys.map((k) => plainCriterion(k)),
  };
}

/**
 * Worked-example opening lines a newbie can copy and adapt. Generic
 * sentence starters per skill — rehearsal material, not answers to
 * the specific buyer (whose hidden facts stay server-side).
 */
export const SCRIPT_STARTERS: Record<string, string> = {
  offer_accuracy:
    '“Let me be exact about what is included, so there are no surprises later…” — then name only the approved facts.',
  buyer_fit_qualification:
    '“So I do not waste your time: how many enquiries do you get in a week, and who else decides on something like this?”',
  discovery:
    '“Walk me through what happens today when a new enquiry comes in. Where does it slow down?”',
  listening_checked_summaries:
    '“Let me check I understood: [repeat their problem in your words]. Did I get that right?”',
  value_explanation:
    '“You said [their problem]. That is exactly what this fixes, because…” — connect to their words, not features.',
  objection_diagnosis:
    '“That is fair. Can I ask what sits behind that — is it the price itself, the timing, or a past experience?”',
  decision_commercial:
    '“Here is a clear next step: we meet on [day] for 20 minutes with [person]. Does that work?”',
  records_handoff:
    'After the chat, write: what they need, what was agreed, the date, and who does what next.',
};

export function scriptStartersFor(criterionKeys: string[]) {
  return criterionKeys
    .filter((k) => SCRIPT_STARTERS[k])
    .map((k) => ({ skill: plainCriterion(k).name, line: SCRIPT_STARTERS[k] }));
}

/**
 * Starter teach status (Lesson 6 drills): taught by Starter Lessons
 * 1–5, open only to Starter enrolment. Starter practice is guided
 * coaching with feedback — there is no scored attempt and no pass
 * mark in Starter, so callers must only offer GUIDED_MODE.
 */
export async function getStarterTeachStatus(
  db: any,
  userId: string,
): Promise<TeachStatus> {
  const locked = (lockReason: string): TeachStatus => ({
    workshopNumber: 0,
    path: 'starter',
    courseSlug: STARTER_COURSE_SLUG,
    module: null,
    lessons: [],
    lessonsComplete: false,
    nextLesson: null,
    lockReason,
  });
  const enrolled = await enrolledCourseSlugs(db, userId);
  if (!enrolled || !enrolled.includes(STARTER_COURSE_SLUG)) {
    return locked(
      'These beginner practice chats belong to DSS Starter. Enrol in Starter, finish Lessons 1–5, and they open here.',
    );
  }
  const course = await db.course.findUnique({ where: { slug: STARTER_COURSE_SLUG } }).catch(() => null);
  if (!course) {
    return locked('Your Starter lessons are being prepared. Start from your student home, or contact admissions.');
  }
  const modules = await db.module.findMany({
    where: { courseId: course.id },
    include: { lessons: { orderBy: { orderIndex: 'asc' } } },
    orderBy: { orderIndex: 'asc' },
  }).catch(() => []);
  const teaching = modules
    .flatMap((m: any) => (m.lessons || []).map((l: any) => ({ ...l, moduleId: m.id })))
    .filter((l: any) => l.orderIndex < 5)
    .sort((a: any, b: any) => a.orderIndex - b.orderIndex);
  if (!teaching.length) {
    return locked('Your Starter lessons are being prepared. Start from your student home, or contact admissions.');
  }
  const progressIds = await studentProgressIds(db, userId);
  const progress = await db.lessonProgress.findMany({
    where: {
      studentId: { in: progressIds },
      lessonId: { in: teaching.map((l: any) => l.id) },
    },
  }).catch(() => []);
  const completedIds = new Set(
    progress.filter((p: any) => p.status === 'COMPLETED').map((p: any) => p.lessonId),
  );
  const lessons = teaching.map((l: any) => ({
    id: l.id,
    title: l.title,
    completed: completedIds.has(l.id),
  }));
  const next = teaching.find((l: any) => !completedIds.has(l.id)) || null;
  const moduleRow = modules[0] || null;
  return {
    workshopNumber: 0,
    path: 'starter',
    courseSlug: STARTER_COURSE_SLUG,
    module: moduleRow ? { id: moduleRow.id, title: moduleRow.title } : null,
    lessons,
    lessonsComplete: !next,
    nextLesson: next
      ? ({ id: next.id, title: next.title, moduleId: next.moduleId } as any)
      : null,
    lockReason: next
      ? `First learn it, then practise it. These chats use Starter Lessons 1–5. Finish “${next.title}” first, then practice opens.`
      : '',
  };
}
