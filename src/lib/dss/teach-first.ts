import { SPRINT_WORKSHOPS } from './sprint-curriculum';
import { SPRINT_COURSE_SLUG } from './sprint-content';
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

export async function getTeachStatus(
  db: any,
  userId: string,
  workshopNumber: number,
): Promise<TeachStatus> {
  const course = await db.course.findUnique({ where: { slug: SPRINT_COURSE_SLUG } });
  if (!course) {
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

  // Final exam (workshop 12) is taught by the whole Sprint: every
  // workshop's lessons must be complete, not just workshop 12's.
  const modules = await db.module.findMany({
    where: { courseId: course.id },
    include: { lessons: { orderBy: { orderIndex: 'asc' } } },
    orderBy: { orderIndex: 'asc' },
  });
  const teachingModules =
    workshopNumber >= 12 ? modules : modules.filter((m: any) => m.orderIndex === workshopNumber - 1);
  const moduleRow = teachingModules[teachingModules.length - 1] || null;
  const allLessons = teachingModules.flatMap((m: any) =>
    (m.lessons || []).map((l: any) => ({ ...l, moduleId: m.id })),
  );

  const progressIds = await studentProgressIds(db, userId);
  const progress = allLessons.length
    ? await db.lessonProgress.findMany({
        where: {
          studentId: { in: progressIds },
          lessonId: { in: allLessons.map((l: any) => l.id) },
        },
      })
    : [];
  const completedIds = new Set(
    progress.filter((p: any) => p.status === 'COMPLETED').map((p: any) => p.lessonId),
  );

  const lessons = allLessons.map((l: any) => ({
    id: l.id,
    title: l.title,
    moduleId: l.moduleId,
    completed: completedIds.has(l.id),
  }));
  const nextLesson = lessons.find((l: any) => !l.completed) || null;
  const lessonsComplete = lessons.length > 0 && !nextLesson;
  const workshop = SPRINT_WORKSHOPS.find((w) => w.workshopNumber === workshopNumber);

  return {
    workshopNumber,
    module: moduleRow ? { id: moduleRow.id, title: moduleRow.title } : null,
    lessons,
    lessonsComplete,
    nextLesson: nextLesson
      ? { id: nextLesson.id, title: nextLesson.title, moduleId: nextLesson.moduleId } as any
      : null,
    lockReason: lessonsComplete
      ? ''
      : `First learn it, then practise it. This chat is taught in Workshop ${workshopNumber}${
          workshop ? ` — ${workshop.focus}` : ''
        }. Finish ${nextLesson ? `“${nextLesson.title}”` : 'the lessons'} first, then this practice unlocks.`,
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
