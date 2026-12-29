'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { AlertTriangle, RefreshCw, LayoutDashboard } from 'lucide-react';

/**
 * Workspace error boundary. Recovery first: retry the same view, or go
 * to Today — never a dead end. Semantic tokens only (the previous
 * hardcoded near-black card with white text broke on a light shell),
 * and focus lands on the retry button so keyboard users can act.
 */
export default function SaasErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const retryRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    console.error('[CloseCraft SaaS ErrorBoundary]:', error?.message, 'digest:', error?.digest);
    retryRef.current?.focus();
  }, [error]);

  return (
    <div className="flex min-h-[65vh] items-center justify-center p-4 font-sans sm:p-6">
      <div
        role="alert"
        className="w-full max-w-md space-y-5 rounded-3xl border border-outline-variant/40 bg-surface-container p-6 text-center shadow-xl sm:p-8"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-warning/40 bg-warning/10 text-warning">
          <AlertTriangle size={24} aria-hidden="true" />
        </div>
        <div className="space-y-2">
          <h2 className="font-heading text-xl font-bold text-on-surface">This view didn&apos;t load</h2>
          <p className="text-sm leading-relaxed text-on-surface-variant">
            Your workspace data is safe. A temporary server or connection problem interrupted loading — retrying
            usually fixes it.
          </p>
          {error?.digest && (
            <p className="font-mono text-xs text-on-surface-variant">Reference: {error.digest}</p>
          )}
        </div>
        <div className="flex flex-col items-center justify-center gap-3 pt-2 sm:flex-row">
          <button
            ref={retryRef}
            type="button"
            onClick={() => reset()}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-on-primary shadow-sm transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:w-auto"
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>Retry this view</span>
          </button>
          <Link
            href="/today"
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-outline-variant/50 bg-surface-container px-5 py-2.5 text-sm font-semibold text-on-surface transition hover:bg-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:w-auto"
          >
            <LayoutDashboard size={14} aria-hidden="true" />
            <span>Go to Today</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
