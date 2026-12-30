'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { importAuditAction } from './actions';

/** Import the standalone checklist tool's JSON export. */
export default function AuditImportButton() {
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function onFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const text = await file.text();
      const result = await importAuditAction(text);
      if (result.ok) {
        router.push(`/admin/audits/${result.id}`);
      } else {
        setError(result.error);
      }
    } catch {
      setError('Could not read that file. Export the JSON again from the checklist tool.');
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <span className="inline-flex flex-col gap-1">
      <button
        type="button"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
        className="min-h-11 rounded-xl border border-outline-variant/60 px-5 py-2.5 text-sm font-bold text-on-surface disabled:opacity-60"
      >
        {busy ? 'Importing…' : 'Import checklist JSON'}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        aria-label="Import audit JSON exported from the standalone checklist tool"
        onChange={(e) => onFile(e.target.files?.[0])}
      />
      {error ? (
        <span role="alert" className="max-w-md text-xs font-semibold text-red-600">
          {error}
        </span>
      ) : null}
    </span>
  );
}
