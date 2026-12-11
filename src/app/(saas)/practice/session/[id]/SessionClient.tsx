'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft, BookOpen, CheckCircle2, Lightbulb, Loader2, NotebookPen, Send, Target,
} from 'lucide-react';
import {
  submitPracticeTurn, finishAndEvaluateSession, recordPracticeHintAction,
} from '@/app/(saas)/practice-actions';
import { PLAIN_ERRORS, plainErrorMessage, plainCriterion } from '@/lib/dss/student-copy';

/**
 * Practice chat (11 Dec 2026 rebuild): goal always visible, plain
 * controls with one-line explanations, hint when stuck, consistent
 * naming, and failure states that never lose the student's work or
 * show raw errors.
 */
export default function SessionClient({
  initialData,
  variant = 'saas',
  returnUrl,
}: {
  initialData: any;
  variant?: 'saas' | 'dss';
  returnUrl?: string;
}) {
  const router = useRouter();
  const { session, scenario } = initialData;
  const guided = session.mode === 'GUIDED_PRACTICE' || session.mode === 'GUIDED';

  const [turns, setTurns] = useState<any[]>(initialData.turns || []);
  const [inputText, setInputText] = useState('');
  const [notes, setNotes] = useState<string>(session.submittedNotes || '');
  const [showNotes, setShowNotes] = useState<boolean>(
    Boolean(scenario.requiredSubmissions?.length || session.submittedNotes),
  );
  const [showFacts, setShowFacts] = useState(false);
  const [hintsUsed, setHintsUsed] = useState<number>(session.hintsUsed || 0);
  const [activeHint, setActiveHint] = useState<string | null>(null);
  const [loadingHint, setLoadingHint] = useState(false);
  const [sending, setSending] = useState(false);
  const [scoring, setScoring] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scoreRetry, setScoreRetry] = useState<boolean>(Boolean(initialData.scorePending));
  const [replyRetry, setReplyRetry] = useState<{ clientRequestId: string; content: string } | null>(null);
  const [showBriefing, setShowBriefing] = useState(
    () =>
      !initialData.scorePending &&
      initialData.session?.status !== 'COMPLETED' &&
      initialData.session?.status !== 'AWAITING_EVALUATION' &&
      !(initialData.turns || []).some((t: any) => t.senderType === 'STUDENT'),
  );

  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [turns, sending]);

  const myMessages = turns.filter((t) => t.senderType === 'STUDENT').length;
  const maxTurns = scenario.maxTurns || 6;
  // maxTurns counts conversation turns; students think in their own
  // messages. Show plain progress and warn near the end.
  const nearEnd = turns.length >= maxTurns - 1;
  const backDestination = returnUrl || (variant === 'dss' ? '/dss/roleplay' : '/practice');
  const buyerName = scenario.buyerPersona?.name || 'the buyer';

  async function requestHint() {
    if (loadingHint) return;
    setLoadingHint(true);
    setError(null);
    try {
      const res: any = await recordPracticeHintAction(session.id);
      if (res?.success) {
        setActiveHint(res.hint);
        setHintsUsed(res.hintsUsed);
      } else {
        setError(PLAIN_ERRORS.hint);
      }
    } catch (err) {
      console.error(err);
      setError(plainErrorMessage(err, PLAIN_ERRORS.hint));
    } finally {
      setLoadingHint(false);
    }
  }

  async function send(content: string, clientRequestId: string) {
    setSending(true);
    setError(null);
    try {
      const res: any = await submitPracticeTurn({ sessionId: session.id, clientRequestId, content });
      if (res?.studentTurn) {
        setTurns((prev) => {
          const withoutTemp = prev.filter((t) => t.id !== `temp_${clientRequestId}`);
          const hasStudent = withoutTemp.some((t) => t.id === res.studentTurn.id);
          const next = hasStudent ? withoutTemp : [...withoutTemp, res.studentTurn];
          if (res.buyerTurn && !next.some((t) => t.id === res.buyerTurn.id)) next.push(res.buyerTurn);
          return next;
        });
      }
      if (res?.success) {
        setReplyRetry(null);
        if (res.hint) setActiveHint(res.hint);
      } else {
        setReplyRetry({ clientRequestId, content });
        setError(res?.error || PLAIN_ERRORS.buyerReply);
      }
    } catch (err) {
      console.error(err);
      setTurns((prev) => prev.filter((t) => t.id !== `temp_${clientRequestId}`));
      setInputText(content);
      setError(plainErrorMessage(err, PLAIN_ERRORS.sendMessage));
    } finally {
      setSending(false);
    }
  }

  function handleSend(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const content = inputText.trim();
    if (!content || sending || scoring) return;
    const clientRequestId =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `req_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    setTurns((prev) => [
      ...prev,
      {
        id: `temp_${clientRequestId}`,
        turnNumber: prev.length + 1,
        senderType: 'STUDENT',
        content,
        clientRequestId,
      },
    ]);
    setInputText('');
    void send(content, clientRequestId);
  }

  async function finishAndScore() {
    if (scoring) return;
    setScoring(true);
    setError(null);
    try {
      const res: any = await finishAndEvaluateSession({
        sessionId: session.id,
        submittedNotes: notes.trim() || undefined,
      });
      if (res?.success) {
        const qs = returnUrl ? `?returnUrl=${encodeURIComponent(returnUrl)}` : '';
        router.push(
          variant === 'dss' ? `/dss/roleplay/review/${session.id}${qs}` : `/practice/review/${session.id}`,
        );
        return;
      }
      setScoreRetry(true);
      setError(res?.error || PLAIN_ERRORS.scoring);
      setScoring(false);
    } catch (err) {
      console.error(err);
      setScoreRetry(true);
      setError(plainErrorMessage(err, PLAIN_ERRORS.scoring));
      setScoring(false);
    }
  }

  return (
    <div className="dss-student space-y-4">
      <div className="rounded-2xl border border-student-line bg-student-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <Link href={backDestination} className="inline-flex min-h-[44px] items-center gap-2 font-bold text-student-blue hover:underline">
              <ArrowLeft size={18} /> {returnUrl ? 'Back to the lesson' : 'All practice chats'}
            </Link>
            <h1 className="text-xl font-bold leading-tight text-student-navy">{scenario.title}</h1>
            <p className="mt-1 text-sm text-student-muted">
              {guided
                ? 'Guided practice — rehearsal with hints. This does not count toward your certificate.'
                : scenario.isCapstone
                  ? 'Scored final exam chat. This one counts.'
                  : 'Scored attempt. This one counts toward your progress.'}
            </p>
          </div>
          <span className="rounded-full bg-student-blue-soft px-3 py-1.5 text-sm font-bold text-student-navy">
            Your messages: {myMessages}
            {hintsUsed > 0 ? ` · Hints used: ${hintsUsed}` : ''}
          </span>
        </div>
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-student-raised p-3 text-student-body">
          <Target size={20} className="mt-0.5 shrink-0 text-student-blue" />
          <span>
            <strong className="text-student-navy">Your goal:</strong> {scenario.learningObjective}
          </span>
        </p>
        <p className="mt-2 text-sm text-student-muted">
          You are chatting with {buyerName} (an AI buyer — safe to make mistakes). This chat
          checks: {(scenario.applicableRubricKeys || []).map((k: string) => plainCriterion(k).name).join(' · ')}.
        </p>
      </div>

      {showBriefing && (
        <div className="rounded-2xl border border-student-line bg-student-surface p-4 sm:p-5">
          <h2 className="font-bold text-student-navy">Before you start — how this works</h2>
          <ul className="mt-2 list-disc space-y-2 pl-5 leading-relaxed text-student-body">
            <li>
              <strong className="text-student-navy">Who you are talking to:</strong>{' '}
              {buyerName}
              {scenario.buyerPersona?.title ? `, ${scenario.buyerPersona.title}` : ''}
              {scenario.buyerPersona?.company ? ` at ${scenario.buyerPersona.company}` : ''}.
              They are played by AI, like a real buyer would talk.
            </li>
            <li>
              <strong className="text-student-navy">Your job:</strong> reply as the sales rep, one
              message at a time. Ask questions, listen, and guide them to a clear next step. Do
              not invent prices or promises — use only the facts in “Facts you may use”.
            </li>
            <li>
              <strong className="text-student-navy">How long:</strong> a short chat, about{' '}
              {scenario.estimatedMinutes || 6} minutes.
            </li>
            <li>
              <strong className="text-student-navy">How you are scored:</strong>{' '}
              {guided
                ? 'this is guided practice, so you get feedback and hints, not a pass or fail. It does not count toward your certificate.'
                : scenario.isCapstone
                  ? 'the final exam checks 8 skills, 2 points each, 16 in total. 12 or more passes. Using a hint is allowed; it just marks the attempt as helped.'
                  : 'only the skills you have been taught so far count toward your score, and you pass with at least 75% of those points. Using a hint is allowed; it just marks the attempt as helped.'}
            </li>
            <li>
              <strong className="text-student-navy">When you are done:</strong> tap “Finish &amp;
              get my score”. You will see your score and exactly what to improve. You can
              practise again as many times as you like.
            </li>
          </ul>
          <button type="button" onClick={() => setShowBriefing(false)}
            className="mt-4 inline-flex min-h-[52px] w-full items-center justify-center rounded-xl bg-student-blue px-6 py-3 font-bold text-white hover:bg-[#0259d6] sm:w-auto">
            I understand — start chatting
          </button>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {(!scenario.isCapstone || guided) && (
          <button type="button" onClick={requestHint} disabled={loadingHint || scoring}
            className="inline-flex min-h-[52px] items-center gap-2 rounded-xl border border-student-line bg-student-surface px-4 py-2 font-bold text-student-navy hover:bg-student-raised disabled:opacity-50">
            {loadingHint ? <Loader2 size={18} className="animate-spin" /> : <Lightbulb size={18} className="text-student-blue" />}
            Stuck? See a hint
          </button>
        )}
        <button type="button" onClick={() => setShowFacts(!showFacts)} aria-expanded={showFacts}
          className="inline-flex min-h-[52px] items-center gap-2 rounded-xl border border-student-line bg-student-surface px-4 py-2 font-bold text-student-navy hover:bg-student-raised">
          <BookOpen size={18} className="text-student-blue" />
          {showFacts ? 'Hide the facts' : 'Facts you may use'}
        </button>
        <button type="button" onClick={() => setShowNotes(!showNotes)} aria-expanded={showNotes}
          className="inline-flex min-h-[52px] items-center gap-2 rounded-xl border border-student-line bg-student-surface px-4 py-2 font-bold text-student-navy hover:bg-student-raised">
          <NotebookPen size={18} className="text-student-blue" />
          {showNotes ? 'Hide your notes' : 'Write your notes'}
        </button>
      </div>

      {activeHint && (
        <div className="rounded-2xl border border-student-warn/40 bg-student-warn-soft p-4 text-student-warn">
          <p className="font-bold">Hint{hintsUsed > 1 ? ` (${hintsUsed} used)` : ''}</p>
          <p className="mt-1 leading-relaxed">{activeHint}</p>
          <p className="mt-1 text-sm">
            {guided
              ? 'Hints are part of guided practice — use them freely.'
              : 'Using hints is fine in practice. Your feedback will note that you had help.'}
          </p>
        </div>
      )}

      {showFacts && (
        <div className="rounded-2xl border border-student-line bg-student-surface p-4 sm:p-5">
          <h2 className="font-bold text-student-navy">Facts you may use — never invent beyond these</h2>
          <p className="mt-1 text-sm text-student-muted">If the buyer asks for something not listed here, say you will confirm — do not promise it.</p>
          {scenario.studentBrief && (
            <p className="mt-3 text-student-body">
              <strong className="text-student-navy">The situation:</strong> {scenario.studentBrief}
            </p>
          )}
          <p className="mt-2 text-student-body">
            <strong className="text-student-navy">Who you are talking to:</strong> {buyerName}
            {scenario.buyerPersona?.title ? ` (${scenario.buyerPersona.title}` : ''}
            {scenario.buyerPersona?.company ? `, ${scenario.buyerPersona.company})` : scenario.buyerPersona?.title ? ')' : ''}
          </p>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-student-body">
            <li><strong>Offer:</strong> {scenario.approvedOfferFacts?.name} — {scenario.approvedOfferFacts?.price}</li>
            {(scenario.approvedOfferFacts?.scope || []).map((item: string) => (
              <li key={item}>Included: {item}</li>
            ))}
            {(scenario.approvedOfferFacts?.exclusions || []).map((item: string) => (
              <li key={item}>Not included — do not promise it: {item}</li>
            ))}
          </ul>
        </div>
      )}

      {showNotes && (
        <div className="rounded-2xl border border-student-line bg-student-surface p-4 sm:p-5">
          <label htmlFor="student-notes" className="font-bold text-student-navy">
            Your notes after the chat
          </label>
          <p className="mt-1 text-sm text-student-muted">
            Write what the buyer needs, what was agreed, and the next step with a date. Clear
            notes are one of the skills checked. ({notes.length} characters)
          </p>
          <textarea
            id="student-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            disabled={scoring}
            rows={4}
            placeholder="Example: Amara loses enquiries in busy afternoons. Agreed: 20-minute call Thursday with her operations lead. I send the summary today."
            className="mt-3 w-full rounded-xl border border-student-line bg-student-canvas p-3 text-base text-student-body placeholder:text-student-muted focus:outline-2 focus:outline-student-blue disabled:opacity-50"
          />
        </div>
      )}

      <section aria-label={`Chat with ${buyerName}`} className="rounded-2xl border border-student-line bg-student-surface">
        <div className="max-h-[55dvh] space-y-5 overflow-y-auto p-4 sm:p-5">
          {turns.map((turn: any) => {
            const mine = turn.senderType === 'STUDENT';
            return (
              <div key={turn.id || turn.turnNumber} className={`flex gap-3 ${mine ? 'flex-row-reverse' : ''}`}>
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${mine ? 'bg-student-navy text-white' : 'bg-student-raised text-student-navy'}`}>
                  {mine ? 'You' : buyerName.substring(0, 1)}
                </span>
                <div className={`min-w-0 max-w-[85%] ${mine ? 'text-right' : ''}`}>
                  <p className="text-sm font-semibold text-student-muted">
                    {mine ? 'You (the sales rep)' : buyerName}
                  </p>
                  <div className={`mt-1 rounded-2xl p-4 text-left leading-relaxed ${mine ? 'rounded-tr-none bg-student-blue text-white' : 'rounded-tl-none bg-student-raised text-student-body'}`}>
                    <p className="whitespace-pre-wrap break-words">{turn.content}</p>
                  </div>
                </div>
              </div>
            );
          })}
          {sending && (
            <p className="flex items-center gap-2 text-student-muted">
              <Loader2 size={18} className="animate-spin text-student-blue" />
              {buyerName} is replying…
            </p>
          )}
          <div ref={endRef} />
        </div>

        {nearEnd && !scoreRetry && (
          <div className="border-t border-student-line bg-student-warn-soft px-4 py-3 font-medium text-student-warn">
            <p>
              {turns.length >= maxTurns
                ? 'You have reached the end of this practice chat. Add your notes above if you have not, then get your score.'
                : 'You are near the end of this practice chat. Write your final message, add your notes above if you have not, then tap “Finish & get my score”.'}
            </p>
            {turns.length >= maxTurns && myMessages > 0 && (
              <button type="button" onClick={finishAndScore} disabled={scoring}
                className="mt-2 inline-flex min-h-[48px] items-center rounded-xl bg-student-navy px-4 py-2 font-bold text-white disabled:opacity-50">
                {scoring ? 'Scoring your chat…' : 'Finish & get my score'}
              </button>
            )}
          </div>
        )}

        {error && (
          <div role="alert" className="border-t border-student-line bg-student-danger-soft px-4 py-3 text-student-danger">
            <p className="font-medium">{error}</p>
            {replyRetry && (
              <button type="button" disabled={sending}
                onClick={() => void send(replyRetry.content, replyRetry.clientRequestId)}
                className="mt-2 inline-flex min-h-[48px] items-center rounded-xl bg-student-navy px-4 py-2 font-bold text-white disabled:opacity-50">
                Get the buyer’s reply
              </button>
            )}
          </div>
        )}

        <form onSubmit={handleSend} className="border-t border-student-line p-4">
          <label htmlFor="reply-box" className="font-bold text-student-navy">
            Your reply to {buyerName}
          </label>
          <textarea
            id="reply-box"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            rows={3}
            disabled={sending || scoring || scoreRetry}
            placeholder={nearEnd ? 'Write your final message…' : `Type your reply to ${buyerName}…`}
            className="mt-2 w-full resize-none rounded-xl border border-student-line bg-student-canvas p-3 text-base text-student-body placeholder:text-student-muted focus:outline-2 focus:outline-student-blue disabled:opacity-50"
          />
          <p className="mt-1 text-sm text-student-muted">{inputText.length} characters · Enter sends</p>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <Link href={backDestination} className="inline-flex min-h-[48px] items-center font-bold text-student-blue hover:underline">
              Save & come back later
            </Link>
            <button type="submit" disabled={!inputText.trim() || sending || scoring || scoreRetry}
              className="inline-flex min-h-[52px] items-center gap-2 rounded-xl bg-student-blue px-6 py-3 font-bold text-white hover:bg-[#0259d6] disabled:cursor-not-allowed disabled:opacity-50">
              {sending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
              Send reply
            </button>
          </div>
        </form>
      </section>

      <div className="rounded-2xl border border-student-line bg-student-surface p-4 sm:p-5">
        <h2 className="font-bold text-student-navy">
          {scoreRetry ? 'Your chat is saved — get your score' : 'Finished chatting?'}
        </h2>
        <p className="mt-1 text-student-body">
          {scoreRetry
            ? 'Scoring did not finish last time. Your chat and notes are saved, so tap below to try scoring again. You do not need to redo the chat.'
            : guided
              ? 'Tap below for feedback on this rehearsal. It does not count toward your certificate.'
              : 'Tap below to finish and get your score and feedback. Make sure your notes are written first.'}
        </p>
        <button type="button" onClick={finishAndScore} disabled={scoring || myMessages === 0}
          className="mt-4 inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-xl bg-student-navy px-6 py-3 text-base font-bold text-white hover:bg-[#0d3a8a] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto">
          {scoring ? <Loader2 size={20} className="animate-spin" /> : <CheckCircle2 size={20} />}
          {scoring ? 'Scoring your chat…' : scoreRetry ? 'Get my score' : 'Finish & get my score'}
        </button>
        {myMessages === 0 && (
          <p className="mt-2 text-sm text-student-muted">Reply to {buyerName} at least once first.</p>
        )}
      </div>
    </div>
  );
}
