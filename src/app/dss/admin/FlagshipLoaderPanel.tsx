'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, CheckCircle2, AlertCircle, Loader2, RefreshCw } from 'lucide-react';

type LoadStatus = { loaded: boolean; courseId: string | null; modules: number; lessons: number };

/**
 * Admin control for the DSS Flagship content loader (LMS readiness build, 11 Dec 2026).
 * Publishes/refreshes the flagship curriculum for the admin's own
 * organisation via POST /api/dss/admin/load-flagship. Idempotent.
 */
export default function FlagshipLoaderPanel() {
  const router = useRouter();
  const [status, setStatus] = useState<LoadStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/dss/admin/load-flagship');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatusError(data.error || 'Could not read the curriculum status.');
        return;
      }
      setStatus(data.status as LoadStatus);
      setStatusError(null);
    } catch {
      setStatusError('Could not read the curriculum status.');
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/dss/admin/load-flagship');
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        if (!res.ok) {
          setStatusError(data.error || 'Could not read the curriculum status.');
          return;
        }
        setStatus(data.status as LoadStatus);
        setStatusError(null);
      } catch {
        if (active) setStatusError('Could not read the curriculum status.');
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const runLoader = async () => {
    setRunning(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch('/api/dss/admin/load-flagship', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'The loader failed. Please try again.');
        return;
      }
      const s = data.summary;
      setMessage(
        `Flagship curriculum published: ${s.totals.modules} modules, ${s.totals.lessons} lessons. ` +
          `Created ${s.created.modules} modules / ${s.created.lessons} lessons, refreshed ${s.updated.modules} / ${s.updated.lessons}.`,
      );
      await fetchStatus();
      router.refresh();
    } catch {
      setError('The loader failed. Please try again.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <section className="rounded-2xl border border-outline-variant bg-surface-container p-6 shadow-xl">
      <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
        <div className="max-w-xl">
          <h2 className="flex items-center gap-2 text-lg font-bold text-on-surface">
            <BookOpen size={18} className="text-teal" /> Flagship Curriculum Loader
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-on-surface-variant">
            Publish the DSS 8-Week Flagship (Foundations, Setter, Closer Core, Closer Professional) into the LMS for your organisation —
            1 course, 8 modules, 32 lessons, in week order. Safe to re-run: it refreshes
            content in place and never deletes anything.
          </p>
          <p className="mt-3 text-sm font-semibold text-on-surface" role="status">
            {statusError ? (
              <span className="inline-flex items-center gap-2 text-red-400">
                <AlertCircle size={16} /> {statusError}
              </span>
            ) : status === null ? (
              <span className="inline-flex items-center gap-2 text-on-surface-variant">
                <Loader2 size={16} className="animate-spin" /> Checking publication status…
              </span>
            ) : status.loaded ? (
              <span className="inline-flex items-center gap-2 text-teal">
                <CheckCircle2 size={16} /> Published — {status.modules} modules · {status.lessons} lessons
              </span>
            ) : (
              <span className="inline-flex items-center gap-2 text-amber-400">
                <AlertCircle size={16} /> Not published yet
                {status.modules > 0 ? ` (${status.modules} modules found — re-run to complete)` : ''}
              </span>
            )}
          </p>
          {message && (
            <p className="mt-2 text-sm text-teal" role="status">
              {message}
            </p>
          )}
          {error && (
            <p className="mt-2 text-sm text-red-400" role="alert">
              {error}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={runLoader}
          disabled={running || Boolean(statusError)}
          className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 font-bold text-on-primary transition-colors hover:bg-primary-fixed disabled:cursor-not-allowed disabled:opacity-50"
        >
          {running ? <Loader2 size={18} className="animate-spin" /> : <RefreshCw size={18} />}
          {status?.loaded ? 'Re-run loader (refresh content)' : 'Publish Flagship curriculum'}
        </button>
      </div>
    </section>
  );
}
