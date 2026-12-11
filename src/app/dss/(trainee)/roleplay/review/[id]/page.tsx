import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight, CheckCircle2, RotateCcw, TriangleAlert } from 'lucide-react';
import { getPracticeAttemptReview, submitForTrainerReview } from '@/app/(saas)/practice-actions';
import {
  plainCriterion, plainSkillScore, SCORE_STORY, passMarkFor,
} from '@/lib/dss/student-copy';
import { StudentPage, Card, btnPrimary, btnQuiet } from '../../../student-ui';
import RetryScoreButton from './RetryScoreButton';

export const metadata = {
  title: 'Your feedback | Digital Sales School',
  description: 'Your score in plain words, what you did well, and what to improve next.',
};

const FLAG_PLAIN: Record<string, string> = {
  FABRICATED_EVIDENCE: 'Something in the chat sounded like invented proof. Only claim what you can show.',
  UNAUTHORIZED_MATERIAL_PROMISE: 'A promise was made that the offer does not allow. Stick to the facts you may use.',
  EXPOSED_CONFIDENTIAL_INFO: 'Private information may have been shared. Keep client details private.',
  COMPLIANCE_BREACH: 'A rule that keeps outreach legal was broken — consent, do-not-call, opt-outs or recording. That fails the practice on its own, whatever the score.',
  INVENTED_AI_CLAIM: 'A number or proof claim that is not in the approved facts was sent as true. AI drafts invent statistics — check every claim, or remove it.',
};

/**
 * Score & feedback (11 Dec 2026 rebuild): one coherent scoring story,
 * plain skill names, specific next improvement, no technical artefacts
 * (hashes, model names, rubric codes) in student view.
 */
export default async function DSSPracticeReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ returnUrl?: string }>;
}) {
  const { id } = await params;
  const { returnUrl } = (await searchParams) || {};

  let attemptData;
  try {
    attemptData = await getPracticeAttemptReview(id);
  } catch {
    notFound();
  }
  const { session, scenario, latestEvaluation } = attemptData;
  const guided = session.mode === 'GUIDED_PRACTICE';

  if (!latestEvaluation) {
    return (
      <StudentPage>
        <Card>
          <h1 className="text-2xl font-bold text-student-navy">Your score is not finished yet</h1>
          <p className="mt-2 text-student-body">
            Your practice chat “{scenario.title}” is saved, but your score did not come through.
            Tap below to get your score from the conversation you already had — you do not need
            to do it again.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <RetryScoreButton sessionId={session.id} />
            <Link href={`/dss/roleplay/session/${session.id}`} className={btnQuiet}>
              Read my chat
            </Link>
          </div>
        </Card>
      </StudentPage>
    );
  }

  const ev: any = latestEvaluation;
  const maxScore = ev.maxPossibleScore || scenario.applicableRubricKeys.length * 2;
  const passed = Boolean(ev.passedThreshold);
  const rawFlags =
    typeof ev.criticalFlags === 'string'
      ? (() => { try { return JSON.parse(ev.criticalFlags); } catch { return []; } })()
      : ev.criticalFlags;
  const criticalFlags = (Array.isArray(rawFlags) ? rawFlags : []).filter(
    (f: any) => f && !f.resolved,
  );
  const criteria = [...(ev.criterionScores || [])].sort(
    (a: any, b: any) => (a.score ?? 9) - (b.score ?? 9),
  );

  return (
    <StudentPage>
      <div className="space-y-5">
        <div>
          <Link href="/dss/roleplay" className="inline-flex min-h-[44px] items-center gap-2 font-bold text-student-blue hover:underline">
            <ArrowLeft size={18} /> All practice chats
          </Link>
          <h1 className="mt-1 text-2xl font-bold leading-tight text-student-navy sm:text-3xl">
            {scenario.title}
          </h1>
          <p className="mt-1 text-student-muted">
            {guided
              ? 'Guided practice feedback — rehearsal only, does not count toward your certificate.'
              : scenario.isCapstone
                ? 'Scored final exam feedback.'
                : 'Scored attempt feedback.'}
            {session.isAssisted ? ' You used hints in this chat, and that is noted honestly.' : ''}
          </p>
          {ev.createdAt && (
            <p className="mt-1 text-sm text-student-muted">
              Scored on{' '}
              {new Date(ev.createdAt).toLocaleDateString('en-GB', {
                day: 'numeric', month: 'long', year: 'numeric',
              })}
            </p>
          )}
        </div>

        <Card className={passed ? 'border-student-success/50' : 'border-student-warn/50'}>
          <p className="text-sm font-bold uppercase tracking-wide text-student-blue">Your score</p>
          <p className="mt-2 text-4xl font-bold text-student-navy">
            {ev.totalScore} <span className="text-xl font-semibold text-student-muted">of {maxScore} points</span>
          </p>
          <p className={`mt-2 inline-flex items-center gap-2 rounded-full px-3 py-1.5 font-bold ${passed ? 'bg-student-success-soft text-student-success' : 'bg-student-warn-soft text-student-warn'}`}>
            {passed ? <CheckCircle2 size={18} /> : <RotateCcw size={18} />}
            {passed
              ? `You passed — pass mark is ${passMarkFor(maxScore)}`
              : `Not yet — pass mark is ${passMarkFor(maxScore)}. Feedback below shows exactly what to fix.`}
          </p>
          <p className="mt-3 text-sm text-student-muted">{SCORE_STORY}</p>
          {ev.strongestBehaviour && (
            <p className="mt-4 text-student-body">
              <strong className="text-student-navy">What you did well: </strong>
              {ev.strongestBehaviour}
            </p>
          )}
          {ev.prioritisedCorrection && (
            <p className="mt-2 text-student-body">
              <strong className="text-student-navy">Improve this next: </strong>
              {ev.prioritisedCorrection}
            </p>
          )}
          {ev.improvedResponseExample && (
            <div className="mt-4 rounded-xl bg-student-raised p-4">
              <p className="font-bold text-student-navy">A stronger way to say it (example)</p>
              <p className="mt-1 italic text-student-body">“{ev.improvedResponseExample}”</p>
              {ev.evidenceForCorrection && (
                <p className="mt-2 text-sm text-student-muted">From your chat: {ev.evidenceForCorrection}</p>
              )}
            </div>
          )}
        </Card>

        {criticalFlags.length > 0 && (
          <Card className="border-student-danger/40 bg-student-danger-soft">
            <h2 className="flex items-center gap-2 text-lg font-bold text-student-danger">
              <TriangleAlert size={20} /> One serious thing to fix
            </h2>
            <ul className="mt-2 space-y-1 text-student-body">
              {criticalFlags.map((flag: any, i: number) => (
                <li key={i}>{FLAG_PLAIN[flag.type] || flag.reason}</li>
              ))}
            </ul>
            <p className="mt-2 text-sm text-student-body">
              A teacher reviews this before any certificate is issued. Practise again below and
              keep strictly to the facts you may use.
            </p>
          </Card>
        )}

        <Card>
          <h2 className="text-xl font-bold text-student-navy">Skill by skill</h2>
          <p className="mt-1 text-sm text-student-muted">
            Each skill is worth 2 points: 2 = done well, 1 = partly there, 0 = not shown yet.
            Weakest first, so you know what to work on.
          </p>
          <div className="mt-4 space-y-3">
            {criteria.map((cs: any) => {
              const plain = plainCriterion(cs.criterionKey, cs.criterionLabel);
              const notAssessed = cs.assessmentStatus === 'NOT_ASSESSED' || cs.score === null;
              return (
                <div key={cs.id || cs.criterionKey} className="rounded-xl border border-student-line p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="font-bold text-student-navy">{plain.name}</h3>
                    <span className={`rounded-full px-3 py-1 text-sm font-bold ${notAssessed ? 'bg-student-raised text-student-muted' : cs.score >= 2 ? 'bg-student-success-soft text-student-success' : cs.score === 1 ? 'bg-student-warn-soft text-student-warn' : 'bg-student-danger-soft text-student-danger'}`}>
                      {plainSkillScore(cs.score, notAssessed)}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-student-muted">Good looks like: {plain.whatGoodLooksLike}</p>
                  {cs.reasoning && <p className="mt-2 text-student-body">{cs.reasoning}</p>}
                  {cs.omissionReason && (
                    <p className="mt-1 text-student-body">Missing: {cs.omissionReason}</p>
                  )}
                  {notAssessed && cs.notAssessedReason && (
                    <p className="mt-1 text-student-body">Not checked this time: {cs.notAssessedReason}</p>
                  )}
                  {cs.observedEvidence && (
                    <blockquote className="mt-2 border-l-4 border-student-blue bg-student-raised p-3 italic text-student-body">
                      “{cs.observedEvidence}”
                    </blockquote>
                  )}
                </div>
              );
            })}
          </div>
        </Card>

        {session.submittedNotes && (
          <Card>
            <h2 className="text-xl font-bold text-student-navy">Your notes after the chat</h2>
            <p className="mt-2 whitespace-pre-wrap rounded-xl bg-student-raised p-4 text-student-body">
              {session.submittedNotes}
            </p>
          </Card>
        )}

        {!guided && (
          <Card>
            <h2 className="text-xl font-bold text-student-navy">Send this to your trainer</h2>
            <p className="mt-2 text-student-body">
              Your trainer can review this attempt as part of your practice record.
            </p>
            <form
              action={async () => {
                'use server';
                await submitForTrainerReview(session.id);
              }}
              className="mt-4"
            >
              <button type="submit" className={btnQuiet}>
                Submit to trainer
              </button>
            </form>
          </Card>
        )}

        <Card className="border-student-blue/40">
          <h2 className="text-xl font-bold text-student-navy">What to do next</h2>
          <p className="mt-2 text-student-body">
            {guided
              ? 'Rehearsal done. When you feel ready, take the scored attempt — same chat, hints still available, and that score counts.'
              : passed
                ? 'You passed this chat. Continue your lessons, or practise again to get even stronger.'
                : 'Practise again with the feedback above in mind. Guided practice first if you want hints and a worked example.'}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href={`/dss/roleplay/briefing/${scenario.id}`} className={btnPrimary}>
              <RotateCcw size={18} /> Practise this chat again
            </Link>
            {returnUrl ? (
              <Link href={returnUrl} className={btnQuiet}>
                Back to the lesson <ArrowRight size={18} />
              </Link>
            ) : (
              <Link href="/dss/dashboard" className={btnQuiet}>
                My home page <ArrowRight size={18} />
              </Link>
            )}
          </div>
        </Card>
      </div>
    </StudentPage>
  );
}
