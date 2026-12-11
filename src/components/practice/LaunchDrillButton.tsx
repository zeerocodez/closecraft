'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, ArrowRight } from 'lucide-react';
import { startPracticeSession } from '@/app/(saas)/practice-actions';
import { PLAIN_ERRORS, plainErrorMessage } from '@/lib/dss/student-copy';

/**
 * Starts a practice chat. Failures are always plain words with a next
 * step — raw server errors (e.g. masked "Minified React error #441")
 * never reach the student (11 Dec 2026).
 */
export default function LaunchDrillButton({
  scenarioId,
  parentAttemptId,
  changedCondition,
  assignmentId,
  lessonId,
  moduleId,
  mode,
  variant = 'saas',
  className = '',
  label = 'Start practice chat',
  primary = false,
}: {
  scenarioId: string;
  parentAttemptId?: string;
  changedCondition?: string;
  assignmentId?: string;
  lessonId?: string;
  moduleId?: string;
  mode?: 'PRACTICE' | 'DRILL' | 'ASSIGNMENT' | 'CAPSTONE' | 'GUIDED_PRACTICE';
  variant?: 'saas' | 'dss';
  className?: string;
  label?: string;
  primary?: boolean;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLaunch = async () => {
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await startPracticeSession({
        scenarioId,
        parentAttemptId,
        changedCondition,
        assignmentId,
        lessonId,
        moduleId,
        mode,
      });
      if (res?.sessionId) {
        const qs = new URLSearchParams();
        if (lessonId && moduleId) qs.set('returnUrl', `/dss/module/${moduleId}?lesson=${lessonId}`);
        const suffix = qs.toString() ? `?${qs.toString()}` : '';
        router.push(
          variant === 'dss'
            ? `/dss/roleplay/session/${res.sessionId}${suffix}`
            : `/practice/session/${res.sessionId}`,
        );
        return;
      }
      setError(PLAIN_ERRORS.startDrill);
      setLoading(false);
    } catch (err: any) {
      console.error('Failed to launch drill:', err);
      // Teach-first gate messages are written for students; anything
      // else becomes a plain retry message.
      const raw = typeof err?.message === 'string' ? err.message : '';
      if (/finish the teaching|guided practice first|lessons first/i.test(raw)) {
        setError(raw);
      } else if (/unauthori[sz]ed|sign in/i.test(raw)) {
        router.push('/login');
        return;
      } else {
        setError(plainErrorMessage(err, PLAIN_ERRORS.startDrill));
      }
      setLoading(false);
    }
  };

  const styles = primary
    ? 'bg-student-blue text-white hover:bg-[#0259d6]'
    : 'bg-student-navy text-white hover:bg-[#0d3a8a]';

  return (
    <div className="flex w-full flex-col sm:inline-flex sm:w-auto">
      <button
        type="button"
        onClick={handleLaunch}
        disabled={loading}
        className={`inline-flex min-h-[52px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl px-6 py-3 text-base font-bold transition-colors disabled:cursor-wait disabled:opacity-70 sm:w-auto ${styles} ${className}`}
      >
        {loading ? (
          <>
            <Loader2 size={18} className="animate-spin" /> Starting your practice chat…
          </>
        ) : (
          <>
            {label} <ArrowRight size={18} />
          </>
        )}
      </button>
      {error && (
        <span role="alert" className="mt-2 rounded-xl bg-student-danger-soft p-3 text-sm font-medium text-student-danger">
          {error}
        </span>
      )}
    </div>
  );
}
