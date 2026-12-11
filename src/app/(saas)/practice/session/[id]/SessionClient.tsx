'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { 
  submitPracticeTurn, 
  finishAndEvaluateSession, 
  recordPracticeHintAction 
} from '@/app/(saas)/practice-actions';

interface SessionClientProps {
  initialData: any;
  variant?: 'saas' | 'dss';
  returnUrl?: string;
}

export default function SessionClient({ initialData, variant = 'saas', returnUrl }: SessionClientProps) {
  const router = useRouter();
  const { session, scenario } = initialData;

  const [turns, setTurns] = useState<any[]>(initialData.turns || []);
  const [inputText, setInputText] = useState('');
  const [submittedNotes, setSubmittedNotes] = useState<string>(session.submittedNotes || '');
  const [showNotesPanel, setShowNotesPanel] = useState<boolean>(
    Boolean(scenario.requiredSubmissions?.length || session.submittedNotes)
  );
  const [hintsUsed, setHintsUsed] = useState<number>(session.hintsUsed || 0);
  const [isAssisted, setIsAssisted] = useState<boolean>(Boolean(session.isAssisted));
  const [activeHint, setActiveHint] = useState<string | null>(null);
  const [isLoadingHint, setIsLoadingHint] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showBriefPanel, setShowBriefPanel] = useState(false);
  const [showBriefing, setShowBriefing] = useState(
    () => initialData.session?.status !== 'COMPLETED' && !(initialData.turns || []).some((t: any) => t.senderType === 'STUDENT'),
  );

  const turnsEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    turnsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns, isSubmitting]);

  const currentTurnCount = turns.length;
  const maxTurns = scenario.maxTurns || 6;
  const isTurnLimitReached = currentTurnCount >= maxTurns;

  const handleRequestHint = async () => {
    if (isLoadingHint || scenario.isCapstone) return;
    setIsLoadingHint(true);
    setErrorMessage(null);

    try {
      const res = await recordPracticeHintAction(session.id);
      if (res.success) {
        setActiveHint(res.hint);
        setHintsUsed(res.hintsUsed);
        setIsAssisted(true);
      }
    } catch (err: any) {
      console.error('Hint failed:', err); setErrorMessage('Sorry, the hint could not load. Please try again.');
    } finally {
      setIsLoadingHint(false);
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const content = inputText.trim();
    if (!content || isSubmitting || isEvaluating) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    const clientRequestId = typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `req_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

    // Optimistically show student turn
    const tempStudentTurn = {
      id: `temp_${Date.now()}`,
      turnNumber: currentTurnCount + 1,
      senderType: 'STUDENT',
      content,
      createdAt: new Date().toISOString(),
      clientRequestId,
    };

    setTurns((prev) => [...prev, tempStudentTurn]);
    setInputText('');

    try {
      const res = await submitPracticeTurn({
        sessionId: session.id,
        clientRequestId,
        content,
      });

      if (res.success) {
        setTurns((prev) => {
          // Replace temp turn with authoritative student turn and append buyer turn
          const filtered = prev.filter((t) => t.id !== tempStudentTurn.id);
          const nextList = [...filtered, res.studentTurn];
          if (res.buyerTurn) {
            nextList.push(res.buyerTurn);
          }
          return nextList;
        });
      }
    } catch (err: any) {
      console.error('Send failed:', err); setErrorMessage('Sorry, your message did not send. Check your connection and tap Send again — your words are still in the box.');
      // Rollback optimistic turn on failure
      setTurns((prev) => prev.filter((t) => t.id !== tempStudentTurn.id));
      setInputText(content);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleFinishAndEvaluate = async () => {
    if (isEvaluating) return;
    setIsEvaluating(true);
    setErrorMessage(null);

    try {
      const res = await finishAndEvaluateSession({
        sessionId: session.id,
        submittedNotes: submittedNotes.trim() || undefined,
      });
      if (res.success) {
        if (variant === 'dss') {
          const qs = returnUrl ? `?returnUrl=${encodeURIComponent(returnUrl)}` : '';
          router.push(`/dss/roleplay/review/${session.id}${qs}`);
        } else {
          router.push(`/practice/review/${session.id}`);
        }
      } else {
        console.error('Evaluation failed:', res.error); setErrorMessage('Sorry, scoring did not finish. Your conversation is saved — tap Finish again in a moment.');
        setIsEvaluating(false);
      }
    } catch (err: any) {
      console.error('Evaluation failed:', err); setErrorMessage('Sorry, scoring did not finish. Your conversation is saved — tap Finish again in a moment.');
      setIsEvaluating(false);
    }
  };

  const backDestination = returnUrl || (variant === 'dss' ? '/dss/roleplay' : '/practice');

  return (
    <div className="space-y-4">
      {/* Top Session Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-outline-variant/30 bg-surface-container-lowest shadow-sm">
        <div className="flex min-w-0 items-start gap-3">
          <Link
            href={backDestination}
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors"
            title="Return to Practice Studio"
          >
            <Icon name="ArrowLeft" size={20} />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold px-2 py-1 rounded bg-primary/10 text-primary border border-primary/20">
                {scenario.difficulty === 'FOUNDATIONAL' ? 'Beginner friendly' : scenario.difficulty}
              </span>
              <span className="text-xs text-on-surface-variant">
                Reply {Math.min(currentTurnCount, maxTurns)} of {maxTurns}
              </span>
              {isAssisted && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30">
                  Using hints ({hintsUsed})
                </span>
              )}
            </div>
            <h1 className="text-base font-bold leading-snug text-on-surface mt-1 break-words">
              {scenario.title}
            </h1>
          </div>
        </div>

        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
          {!scenario.isCapstone && (
            <button
              type="button"
              onClick={handleRequestHint}
              disabled={isLoadingHint || isEvaluating}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-surface-container-high text-amber-300 hover:bg-surface-container-highest transition-colors border border-amber-500/30"
              title="Request a coaching hint for this turn (marks attempt as assisted)"
            >
              {isLoadingHint ? (
                <Icon name="Loader2" size={14} className="animate-spin" />
              ) : (
                <Icon name="Lightbulb" size={14} />
              )}
              Stuck? See a hint
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowNotesPanel(!showNotesPanel)}
            className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors border ${
              showNotesPanel 
                ? 'bg-primary/15 text-primary border-primary/30' 
                : 'bg-surface-container-high text-on-surface border-outline-variant/30 hover:bg-surface-container-highest'
            }`}
          >
            <Icon name="FileText" size={14} />
            My notes
          </button>

          <button
            type="button"
            onClick={() => setShowBriefPanel(!showBriefPanel)}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-surface-container-high text-on-surface hover:bg-surface-container-highest transition-colors border border-outline-variant/30"
          >
            <Icon name={showBriefPanel ? 'EyeOff' : 'BookOpen'} size={14} />
            {showBriefPanel ? 'Hide facts' : 'Facts you may use'}
          </button>

          <button
            type="button"
            onClick={handleFinishAndEvaluate}
            disabled={isEvaluating || turns.filter((t) => t.senderType === 'STUDENT').length === 0}
            className="col-span-2 inline-flex min-h-[48px] items-center justify-center gap-1.5 px-4 py-2 text-sm font-bold rounded-lg bg-emerald-600 sm:col-span-1 text-white hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
          >
            {isEvaluating ? (
              <>
                <Icon name="Loader2" size={15} className="animate-spin" />
                Scoring your chat…
              </>
            ) : (
              <>
                <Icon name="CheckCircle2" size={15} />
                Finish & get my score
              </>
            )}
          </button>
        </div>
      </div>

      {/* Finished but not scored yet: the chat is saved, scoring retries */}
      {session.status === 'COMPLETED' && initialData.latestEvaluation?.state !== 'COMPLETED' && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5 space-y-3">
          <h2 className="text-base font-bold text-on-surface">Your practice chat is saved</h2>
          <p className="text-sm leading-relaxed text-on-surface-variant">
            You finished this drill, but your score did not come through. You do not need to do
            the drill again — tap the button and we will score the conversation you already had.
          </p>
          <button
            type="button"
            onClick={handleFinishAndEvaluate}
            disabled={isEvaluating}
            className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-60 sm:w-auto"
          >
            {isEvaluating ? 'Scoring your chat…' : 'Tap to get my score'}
          </button>
        </div>
      )}

      {/* Goal reminder: always on screen */}
      <div className="rounded-xl border border-primary/25 bg-primary/5 px-4 py-3">
        <p className="text-xs leading-relaxed text-on-surface">
          <strong>Your goal:</strong> {scenario.learningObjective || scenario.studentBrief}
        </p>
        <p className="mt-1 text-[11px] text-on-surface-variant">
          This is safe practice with an AI buyer — not a real customer. Nothing you say here can
          go wrong for real.
        </p>
      </div>

      {/* Pre-drill briefing */}
      {showBriefing && (
        <div className="space-y-3 rounded-2xl border border-primary/30 bg-surface-container-lowest p-5">
          <h2 className="text-base font-bold text-on-surface">Before you start — how this works</h2>
          <ul className="space-y-2 text-sm leading-relaxed text-on-surface-variant">
            <li>
              <strong className="text-on-surface">Who you are talking to:</strong>{' '}
              {scenario.buyerPersona.name}, {scenario.buyerPersona.title} at{' '}
              {scenario.buyerPersona.company}. They are played by AI, like a real buyer would talk.
            </li>
            <li>
              <strong className="text-on-surface">Your job:</strong> reply as the sales rep, one
              message at a time. Ask questions, listen, and guide them to a clear next step. Do
              not invent prices or promises — use only the facts in &ldquo;Facts you may use&rdquo;.
            </li>
            <li>
              <strong className="text-on-surface">How long:</strong> up to {maxTurns} replies,
              about {scenario.estimatedMinutes || 6} minutes.
            </li>
            <li>
              <strong className="text-on-surface">How you are scored:</strong> 8 things are
              checked (2 points each, 16 total) — things like asking good questions, handling
              worries honestly, and agreeing a next step. <strong className="text-on-surface">12
              or more passes.</strong> Using a hint is allowed; it just marks the attempt as
              helped.
            </li>
            <li>
              <strong className="text-on-surface">When you are done:</strong> tap &ldquo;Finish
              &amp; get my score&rdquo;. You will see your score and exactly what to improve. You
              can practise again as many times as you like.
            </li>
          </ul>
          <button
            type="button"
            onClick={() => setShowBriefing(false)}
            className="inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-primary-contrast sm:w-auto"
          >
            I understand — start chatting
          </button>
        </div>
      )}

      {/* Active Practice Hint Drawer */}
      {activeHint && (
        <div className="p-4 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-200 text-xs flex items-start justify-between gap-3 animate-in fade-in duration-200">
          <div className="flex items-start gap-2.5">
            <Icon name="Lightbulb" size={18} className="text-amber-400 shrink-0 mt-0.5" />
            <div>
              <strong className="font-bold text-amber-300 block mb-0.5">Hint — try this direction:</strong>
              <p className="leading-relaxed">{activeHint}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveHint(null)}
            className="text-amber-400 hover:text-amber-200 p-1"
          >
            <Icon name="X" size={16} />
          </button>
        </div>
      )}

      {/* Handoff Notes & CRM Summary Panel */}
      {showNotesPanel && (
        <div className="p-4 rounded-xl border border-outline-variant/30 bg-surface-container-lowest space-y-2 animate-in fade-in duration-200">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Icon name="ClipboardList" size={16} className="text-primary" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-on-surface">
                My notes for my teammate
              </h2>
            </div>
            <span className="text-[11px] text-on-surface-variant font-mono">
              {submittedNotes.length} characters
            </span>
          </div>
          <p className="text-xs text-on-surface-variant">
            After the chat, write what you learned and what was agreed, as if handing over to a
            teammate. This note is scored too (it is one of the 8 checks), so do not skip it.
          </p>
          <textarea
            value={submittedNotes}
            onChange={(e) => setSubmittedNotes(e.target.value)}
            disabled={isEvaluating}
            rows={3}
            placeholder="Example: Buyer needs X. Budget is Y. We agreed to speak again on Friday at 10am. Watch out for Z…"
            className="w-full resize-none p-3 text-sm rounded-xl bg-surface-container-high border border-outline-variant/40 text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary disabled:opacity-50"
          />
        </div>
      )}

      {/* Collapsible Student Brief & Approved Terms Drawer */}
      {showBriefPanel && (
        <div className="p-5 rounded-xl border border-primary/30 bg-surface-container-lowest space-y-4 animate-in fade-in duration-200">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-sm font-bold text-on-surface flex items-center gap-2">
                <Icon name="ShieldCheck" size={18} className="text-primary" />
                Facts you may use — do not invent others
              </h2>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Only say things that are true from this list. If the buyer asks something not
                covered here, say you will confirm and get back to them.
              </p>
            </div>
            <button
              onClick={() => setShowBriefPanel(false)}
              className="text-on-surface-variant hover:text-on-surface p-1"
            >
              <Icon name="X" size={16} />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-3 p-3.5 rounded-lg bg-surface-container-high/50 border border-outline-variant/20">
              <div>
                <strong className="text-on-surface uppercase tracking-wider text-[10px] font-mono">
                  Your goal
                </strong>
                <p className="text-on-surface-variant mt-1 leading-relaxed">
                  {scenario.learningObjective}
                </p>
              </div>
              <div>
                <strong className="text-on-surface uppercase tracking-wider text-[10px] font-mono">
                  The situation
                </strong>
                <p className="text-on-surface-variant mt-1 leading-relaxed">
                  {scenario.studentBrief}
                </p>
              </div>
            </div>

            <div className="space-y-2 p-3.5 rounded-lg bg-surface-container-high/50 border border-outline-variant/20">
              <div>
                <strong className="text-on-surface uppercase tracking-wider text-[10px] font-mono">
                  What you are selling
                </strong>
                <ul className="mt-1 space-y-1 text-on-surface-variant">
                  <li>• <strong>Product:</strong> {scenario.approvedOfferFacts.name}</li>
                  <li>• <strong>Price:</strong> {scenario.approvedOfferFacts.price}</li>
                  <li>• <strong>Includes:</strong> {scenario.approvedOfferFacts.scope.join(', ')}</li>
                  <li className="text-amber-400">• <strong>Not included:</strong> {scenario.approvedOfferFacts.exclusions.join(', ')}</li>
                </ul>
              </div>
              <div>
                <strong className="text-on-surface uppercase tracking-wider text-[10px] font-mono">
                  Who you are talking to
                </strong>
                <p className="text-on-surface-variant mt-1">
                  {scenario.buyerPersona.name} ({scenario.buyerPersona.title}, {scenario.buyerPersona.company})
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Conversation Stream */}
      <div className="rounded-2xl border border-outline-variant/30 bg-surface-container-lowest flex flex-col h-[70vh] min-h-[480px] shadow-sm overflow-hidden">
        {/* Messages Scroll Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {turns.map((turn: any) => {
            const isStudent = turn.senderType === 'STUDENT';
            return (
              <div
                key={turn.id || turn.turnNumber}
                className={`flex w-full gap-2.5 sm:gap-3 max-w-3xl ${isStudent ? 'ml-auto flex-row-reverse' : 'mr-auto'}`}
              >
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-xs font-bold ${
                    isStudent
                      ? 'bg-primary text-primary-contrast'
                      : 'bg-surface-container-highest text-on-surface border border-outline-variant/40'
                  }`}
                >
                  {isStudent ? 'You' : scenario.buyerPersona.name.substring(0, 1)}
                </div>

                <div className={`min-w-0 flex-1 space-y-1 ${isStudent ? 'items-end' : 'items-start'}`}>
                  <div className={`flex items-center gap-2 text-[11px] ${isStudent ? 'justify-end' : 'justify-start'}`}>
                    <span className="font-semibold text-on-surface">
                      {isStudent ? 'You' : scenario.buyerPersona.name}
                    </span>

                  </div>

                  <div
                    className={`p-4 rounded-2xl text-sm leading-relaxed ${
                      isStudent
                        ? 'bg-primary text-primary-contrast rounded-tr-none'
                        : 'bg-surface-container-high text-on-surface rounded-tl-none border border-outline-variant/30'
                    }`}
                  >
                    <p className="whitespace-pre-wrap break-words">{turn.content}</p>
                  </div>
                </div>
              </div>
            );
          })}

          {isSubmitting && (
            <div className="flex gap-3 max-w-xl mr-auto animate-pulse">
              <div className="w-8 h-8 rounded-full bg-surface-container-highest text-on-surface flex items-center justify-center text-xs font-bold border border-outline-variant/40">
                {scenario.buyerPersona.name.substring(0, 1)}
              </div>
              <div className="p-3.5 rounded-2xl bg-surface-container-high text-xs text-on-surface-variant flex items-center gap-2 rounded-tl-none border border-outline-variant/30">
                <Icon name="Loader2" size={14} className="animate-spin text-primary" />
                {scenario.buyerPersona.name} is typing…
              </div>
            </div>
          )}

          <div ref={turnsEndRef} />
        </div>

        {/* Turn Limit Warning */}
        {isTurnLimitReached && (
          <div className="px-4 py-2 bg-amber-500/10 border-t border-amber-500/20 text-xs text-amber-400 flex items-center justify-between">
            <span>
              You have used all {maxTurns} replies. Tap &ldquo;Finish &amp; get my score&rdquo; to see how you did.
            </span>
            <button
              onClick={handleFinishAndEvaluate}
              disabled={isEvaluating}
              className="text-xs underline font-bold hover:text-amber-300"
            >
              Finish & get my score
            </button>
          </div>
        )}

        {/* Error Alert */}
        {errorMessage && (
          <div className="px-4 py-2.5 bg-red-500/10 border-t border-red-500/20 text-xs text-red-400 flex items-center justify-between">
            <span>{errorMessage}</span>
            <button
              onClick={() => setErrorMessage(null)}
              className="text-xs hover:text-red-300"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Input Bar */}
        <div className="p-3 sm:p-4 border-t border-outline-variant/30 bg-surface-container-high/30">
          <form onSubmit={handleSend} className="space-y-2">
            <div className="relative">
              <textarea
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  isTurnLimitReached
                    ? 'Write your final message…'
                    : `Reply to ${scenario.buyerPersona.name} as the sales rep…`
                }
                rows={3}
                disabled={isSubmitting || isEvaluating}
                className="w-full resize-none p-3.5 text-sm rounded-xl bg-surface-container-lowest border border-outline-variant/40 text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary disabled:opacity-50"
              />
            </div>

            <div className="flex items-center justify-between">
              <div className="text-xs text-on-surface-variant">
                {inputText.length} characters · Enter sends
              </div>

              <div className="flex items-center gap-2">
                <Link
                  href={backDestination}
                  className="inline-flex min-h-[44px] items-center px-3 py-2 text-xs font-medium text-on-surface-variant hover:text-on-surface transition-colors"
                >
                  Save & come back later
                </Link>
                <button
                  type="submit"
                  disabled={!inputText.trim() || isSubmitting || isEvaluating}
                  className="inline-flex min-h-[48px] items-center gap-2 px-5 py-2 text-sm font-bold rounded-xl bg-primary text-primary-contrast hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-sm active:scale-95"
                >
                  {isSubmitting ? (
                    <>
                      <Icon name="Loader2" size={14} className="animate-spin" />
                      Sending...
                    </>
                  ) : (
                    <>
                      <Icon name="Send" size={14} />
                      Send
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
