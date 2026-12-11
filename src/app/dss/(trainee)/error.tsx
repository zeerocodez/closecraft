'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { RefreshCw } from 'lucide-react';
import { StudentPage, Card, btnPrimary, btnQuiet } from './student-ui';

/** Plain-words error state for the student area. Raw errors are logged, never shown. */
export default function TraineeError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[DSS student error]:', error?.message, 'digest:', error?.digest);
  }, [error]);

  return (
    <StudentPage>
      <Card>
        <h1 className="text-2xl font-bold text-student-navy">This page did not load</h1>
        <p className="mt-2 text-student-body">
          Sorry about that. Your lessons, chats and progress are saved. Tap “Try again”, or go
          back to your home page and continue from there.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button type="button" onClick={() => reset()} className={btnPrimary}>
            <RefreshCw size={18} /> Try again
          </button>
          <Link href="/dss/dashboard" className={btnQuiet}>Go to my home page</Link>
        </div>
      </Card>
    </StudentPage>
  );
}
