'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { finishAndEvaluateSession } from '@/app/(saas)/practice-actions';
import { PLAIN_ERRORS, plainErrorMessage } from '@/lib/dss/student-copy';

export default function RetryScoreButton({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function retry() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res: any = await finishAndEvaluateSession({ sessionId });
      if (res?.success) {
        router.refresh();
        return;
      }
      setError(res?.error || PLAIN_ERRORS.scoring);
    } catch (err) {
      console.error(err);
      setError(plainErrorMessage(err, PLAIN_ERRORS.scoring));
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-2">
      <button
        type="button"
        onClick={retry}
        disabled={busy} aria-busy={busy || undefined}
        className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-xl bg-student-navy px-6 py-3 text-base font-bold text-white hover:bg-student-blue disabled:opacity-60"
      >
        {busy && <Loader2 size={20} className="animate-spin" />}
        {busy ? 'Scoring your chat…' : 'Get my score'}
      </button>
      {error && (
        <span role="alert" className="rounded-xl bg-student-danger-soft p-3 font-medium text-student-danger">
          {error}
        </span>
      )}
    </span>
  );
}
