'use client';

import React, { useEffect } from 'react';
import { TriangleAlert, RefreshCw } from 'lucide-react';

/**
 * Last-resort error page. Plain words, real next steps, and never the
 * raw error message — masked server errors ("Minified React error
 * #441", "network error") must not reach a student (11 Dec 2026).
 * Details go to the console/logs for support.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[CloseCraft GlobalError]:', error?.message, 'digest:', error?.digest);
  }, [error]);

  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-[#F7FAFC] p-6 font-sans text-[#24344D] antialiased">
        <div className="w-full max-w-md space-y-5 rounded-3xl border border-[#DCE6F2] bg-white p-8 text-center shadow-[0_1px_2px_rgba(10,46,110,0.08)]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF4E0] text-[#8A5A00]">
            <TriangleAlert size={24} />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-bold text-[#0A2E6E]">This page did not load</h2>
            <p className="leading-relaxed">
              Sorry about that. Your work and progress are saved. Tap “Try again”, or go back to
              your home page and continue from there.
            </p>
            {error?.digest && (
              <p className="text-xs text-[#5B6B82]">Reference: {error.digest}</p>
            )}
          </div>
          <div className="flex flex-col justify-center gap-3 pt-2 sm:flex-row">
            <button
              type="button"
              onClick={() => reset()}
              className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#0A2E6E] sm:w-auto px-6 py-3 font-bold text-white hover:bg-[#0d3a8a]"
            >
              <RefreshCw size={16} /> Try again
            </button>
            <a
              href="/dss/dashboard"
              className="inline-flex min-h-[52px] w-full items-center justify-center rounded-xl border border-[#DCE6F2] sm:w-auto bg-white px-6 py-3 font-bold text-[#0A2E6E] hover:bg-[#EEF4FB]"
            >
              Go to my home page
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
