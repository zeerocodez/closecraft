import { ADMIN_NOT_AVAILABLE } from '@/lib/dss/admin-safe';

/**
 * Honest degraded section (11 Dec 2026 failure isolation): shown when
 * one admin query fails — e.g. a table whose migration has not been
 * applied yet. The rest of the page stays live; raw errors never show.
 */
export default function AdminNotAvailable({ what }: { what: string }) {
  return (
    <p
      role="status"
      className="rounded-3xl border border-amber-300 bg-amber-50 p-5 text-sm leading-relaxed text-amber-900"
    >
      <strong className="font-bold">{what} — not available yet.</strong> {ADMIN_NOT_AVAILABLE}
    </p>
  );
}
