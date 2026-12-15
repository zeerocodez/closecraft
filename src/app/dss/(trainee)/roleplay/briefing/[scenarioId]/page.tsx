import React from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, ArrowRight, CheckCircle2, Lightbulb, Lock, ShieldCheck } from 'lucide-react';
import { auth } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { projectStudentScenario } from '@/lib/practice/scenarios';
import { getTeachStatus, getStarterTeachStatus, teachRecap, scriptStartersFor, GUIDED_MODE } from '@/lib/dss/teach-first';
import {
  enrolledCourseSlugsForUser,
  isDssAdminForOrg,
  scenarioAccessForSlugs,
} from '@/lib/dss/course-access';
import { resolveDssOrganizationId } from '@/lib/dss/home-org';
import { isStarterScenarioSlug } from '@/lib/practice/starter-scenarios';
import {
  plainDifficulty, plainChannel, plainRole, SCORE_STORY, passMarkFor,
} from '@/lib/dss/student-copy';
import { StudentPage, Card, btnPrimary, btnAccent, btnQuiet, LockedNote } from '../../../student-ui';
import LaunchDrillButton from '@/components/practice/LaunchDrillButton';

export const metadata = {
  title: 'Before you practise | Digital Sales School',
  description: 'What you learned, who you will talk to, and how scoring works — in plain words.',
};

/**
 * Drill briefing (11 Dec 2026): teach → guided practice → assessed
 * drill. Recaps the taught framework, shows a worked example and
 * script starters, explains scoring plainly, and only then offers
 * guided practice (labelled, not counted) or the scored attempt.
 */
export default async function DrillBriefingPage({
  params,
  searchParams,
}: {
  params: Promise<{ scenarioId: string }>;
  searchParams: Promise<{ lessonId?: string; moduleId?: string }>;
}) {
  const { scenarioId } = await params;
  const { lessonId, moduleId } = await searchParams;
  const session = await auth();
  if (!session?.user?.id) redirect('/login');

  const raw = await (prisma as any).practiceScenario.findUnique({ where: { id: scenarioId } });
  if (!raw || !raw.isPublished) notFound();
  const scenario = projectStudentScenario(raw);
  const workshopNumber = scenario.workshopNumber || 0;
  const isStarterDrill = isStarterScenarioSlug(scenario.slug);

  // Access follows enrolment (admins keep oversight access).
  const organizationId = await resolveDssOrganizationId(prisma as any, (session as any)?.organizationId);
  const enrolledSlugs = await enrolledCourseSlugsForUser(prisma as any, session.user.id);
  const isAdmin = await isDssAdminForOrg(prisma as any, session.user.id, organizationId);
  const access = scenarioAccessForSlugs(enrolledSlugs, scenario, { isAdmin });
  if (!access.allowed) {
    return (
      <StudentPage>
        <Card>
          <h1 className="text-2xl font-bold text-student-navy">This practice chat is not on your account</h1>
          <p className="mt-2 text-student-body">{access.reason}</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/dss/roleplay" className={btnPrimary}>My practice chats</Link>
            <Link href="/dss" className={btnQuiet}>See programmes</Link>
          </div>
        </Card>
      </StudentPage>
    );
  }

  const teach = isStarterDrill
    ? await getStarterTeachStatus(prisma as any, session.user.id)
    : workshopNumber
      ? await getTeachStatus(prisma, session.user.id, workshopNumber)
      : null;
  const prior = await (prisma as any).practiceSession.findMany({
    where: { userId: session.user.id, scenarioId: scenario.id },
    select: { mode: true, status: true },
  });
  const guidedDone = prior.some(
    (a: any) => a.mode === GUIDED_MODE && ['COMPLETED', 'AWAITING_EVALUATION'].includes(a.status),
  );
  const alreadyScored = prior.some(
    (a: any) => a.mode !== GUIDED_MODE && a.status === 'COMPLETED',
  );
  const lessonsComplete = (teach ? teach.lessonsComplete : false) || isAdmin;
  // Starter practice is guided coaching only — no scored attempt.
  const scoredUnlocked = !isStarterDrill && lessonsComplete && (guidedDone || alreadyScored);
  const recap = teachRecap(workshopNumber, scenario.applicableRubricKeys);
  const starters = scriptStartersFor(scenario.applicableRubricKeys);
  const skillsCount = scenario.applicableRubricKeys.length;
  const maxScore = skillsCount * 2;
  const returnQs = `${lessonId ? `&lessonId=${lessonId}` : ''}${moduleId ? `&moduleId=${moduleId}` : ''}`;

  return (
    <StudentPage>
      <div className="space-y-5">
        <div>
          <Link href="/dss/roleplay" className="inline-flex min-h-[44px] items-center gap-2 font-bold text-student-blue hover:underline">
            <ArrowLeft size={18} /> All practice chats
          </Link>
          <p className="mt-1 text-sm font-semibold text-student-muted">
            {scenario.isCapstone
              ? 'Final exam chat'
              : isStarterDrill
                ? 'Starter practice · Lesson 6'
                : `Workshop ${workshopNumber} practice`} ·{' '}
            {plainDifficulty(scenario.difficulty)} · {plainChannel(scenario.channel)} · about{' '}
            {scenario.estimatedMinutes} minutes
          </p>
          <h1 className="mt-1 text-2xl font-bold leading-tight text-student-navy sm:text-3xl">
            {scenario.title}
          </h1>
        </div>

        <Card>
          <h2 className="text-xl font-bold text-student-navy">Who you will talk to</h2>
          <p className="mt-2 text-student-body">
            <strong className="text-student-navy">{scenario.buyerPersona.name}</strong>,{' '}
            {scenario.buyerPersona.title} at {scenario.buyerPersona.company}. This is an AI
            buyer, not a real customer — it is safe to make mistakes here. That is the point.
          </p>
          <p className="mt-2 text-student-body">{plainRole(scenario.targetRole)}.</p>
          <p className="mt-2 text-student-body">{scenario.studentBrief}</p>
          <p className="mt-3 rounded-xl bg-student-raised p-4 text-student-body">
            <span className="font-bold text-student-navy">Your goal: </span>
            {scenario.learningObjective}
          </p>
        </Card>

        <Card>
          <h2 className="text-xl font-bold text-student-navy">
            {teach?.path === 'flagship'
              ? 'In your Flagship lessons you learned…'
              : isStarterDrill
                ? 'In Starter Lessons 1–5 you learned…'
                : `In Workshop ${workshopNumber} you learned…`}
          </h2>
          {teach?.path === 'flagship' && teach.lessons.length > 0 ? (
            <ul className="mt-3 space-y-2">
              {teach.lessons.map((lesson) => (
                <li key={lesson.id} className="flex items-start gap-2 text-student-body">
                  <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-student-success" />
                  <span>{lesson.title}</span>
                </li>
              ))}
            </ul>
          ) : isStarterDrill && teach && teach.lessons.length > 0 ? (
            <ul className="mt-3 space-y-2">
              {teach.lessons.map((lesson) => (
                <li key={lesson.id} className="flex items-start gap-2 text-student-body">
                  <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-student-success" />
                  <span>{lesson.title}</span>
                </li>
              ))}
            </ul>
          ) : recap.learned.length > 0 ? (
            <ul className="mt-3 space-y-2">
              {recap.learned.map((item) => (
                <li key={item} className="flex items-start gap-2 text-student-body">
                  <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-student-success" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-student-body">{recap.workshopTitle}</p>
          )}
          <p className="mt-3 font-semibold text-student-navy">Use that here. This chat checks:</p>
          <ul className="mt-2 space-y-2">
            {recap.skillsChecked.map((skill) => (
              <li key={skill.key} className="text-student-body">
                <strong className="text-student-navy">{skill.name}.</strong> {skill.whatGoodLooksLike}
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <h2 className="flex items-center gap-2 text-xl font-bold text-student-navy">
            <Lightbulb size={22} className="text-student-blue" /> Lines you can copy and adapt
          </h2>
          <p className="mt-2 text-student-body">
            Rehearse these out loud once. In the chat, change the words to fit what the buyer
            actually says — listening beats reciting.
          </p>
          <ul className="mt-3 space-y-3">
            {starters.map((s) => (
              <li key={s.skill} className="rounded-xl bg-student-raised p-4">
                <p className="text-sm font-bold text-student-navy">{s.skill}</p>
                <p className="mt-1 text-student-body">{s.line}</p>
              </li>
            ))}
          </ul>
          <div className="mt-4 rounded-xl border border-student-line p-4">
            <p className="font-bold text-student-navy">Facts you may use (never invent beyond these)</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-student-body">
              <li><strong>Offer:</strong> {scenario.approvedOfferFacts.name} — {scenario.approvedOfferFacts.price}</li>
              {(scenario.approvedOfferFacts.scope || []).map((item) => (
                <li key={item}>Included: {item}</li>
              ))}
              {(scenario.approvedOfferFacts.exclusions || []).map((item) => (
                <li key={item}>Not included — do not promise it: {item}</li>
              ))}
            </ul>
          </div>
        </Card>

        <Card>
          <h2 className="flex items-center gap-2 text-xl font-bold text-student-navy">
            <ShieldCheck size={22} className="text-student-blue" /> {isStarterDrill ? 'How feedback works' : 'How scoring works'}
          </h2>
          {isStarterDrill ? (
            <p className="mt-2 text-student-body">
              There is no pass mark in Starter. After the chat, feedback names what worked
              and one thing to improve. Read it, pick one fix, and run the chat again —
              improvement between attempts is the point. Assessed drills with a published
              pass mark live in the Sprint and Flagship.
            </p>
          ) : (
            <>
              <p className="mt-2 text-student-body">{SCORE_STORY}</p>
              <p className="mt-2 text-student-body">
                This chat checks {skillsCount} skills, so it is scored out of {maxScore}. Pass mark:{' '}
                {passMarkFor(maxScore)} of {maxScore}. Guided practice is rehearsal with hints — it
                never counts toward your certificate. The scored attempt is the one that counts.
              </p>
            </>
          )}
        </Card>

        {!lessonsComplete && teach ? (
          <LockedNote
            reason={teach.lockReason}
            href={teach.nextLesson ? `/dss/module/${(teach.nextLesson as any).moduleId || teach.module?.id}?lesson=${teach.nextLesson.id}` : '/dss/courses'}
            linkLabel={teach.nextLesson ? `Go to the lesson: ${teach.nextLesson.title}` : 'Go to my lessons'}
          />
        ) : (
          <Card className="border-student-blue/40">
            <h2 className="text-xl font-bold text-student-navy">{isStarterDrill ? 'Start your practice' : 'Choose how to start'}</h2>
            <div className={`mt-4 grid grid-cols-1 gap-4 ${isStarterDrill ? '' : 'sm:grid-cols-2'}`}>
              <div className="rounded-xl border border-student-line p-4">
                <p className="font-bold text-student-navy">{isStarterDrill ? 'Guided practice' : '1. Guided practice'}</p>
                <p className="mt-1 text-sm text-student-body">
                  {isStarterDrill
                    ? guidedDone
                      ? 'You have practised this one already. Run it again and apply your one fix from the feedback.'
                      : 'Hints on, worked example above, feedback at the end. Mistakes are free here.'
                    : <>Same chat, hints on, worked example above. Labelled practice — not scored
                      toward your certificate. {guidedDone ? 'You have done this already; rehearse again any time.' : 'Do this first.'}</>}
                </p>
                <LaunchDrillButton
                  scenarioId={scenario.id}
                  mode="GUIDED_PRACTICE"
                  lessonId={lessonId}
                  moduleId={moduleId}
                  variant="dss"
                  label="Start guided practice"
                  className="mt-3 w-full"
                />
              </div>
              {!isStarterDrill && (
              <div className="rounded-xl border border-student-line p-4">
                <p className="font-bold text-student-navy">2. Scored attempt</p>
                <p className="mt-1 text-sm text-student-body">
                  {scoredUnlocked
                    ? `This one counts. Pass mark ${passMarkFor(maxScore)} of ${maxScore}. You can retry after feedback.`
                    : 'Unlocks after one guided practice, so the scored attempt is never your first try.'}
                </p>
                {scoredUnlocked ? (
                  <LaunchDrillButton
                    scenarioId={scenario.id}
                    lessonId={lessonId}
                    moduleId={moduleId}
                    variant="dss"
                    label={scenario.isCapstone ? 'Start scored final exam' : 'Start scored attempt'}
                    className="mt-3 w-full"
                    primary
                  />
                ) : (
                  <p className="mt-3 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-student-raised px-5 font-bold text-student-muted">
                    <Lock size={18} /> Locked until guided practice is done
                  </p>
                )}
              </div>
              )}
            </div>
            {moduleId && (
              <Link href={`/dss/module/${moduleId}${lessonId ? `?lesson=${lessonId}` : ''}`} className={`${btnQuiet} mt-4`}>
                Back to the lesson
              </Link>
            )}
          </Card>
        )}
      </div>
    </StudentPage>
  );
}
