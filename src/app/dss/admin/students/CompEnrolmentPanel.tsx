'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { BadgePercent, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';

/**
 * Admin control for DSS comp (₦0) enrolments (Phase 1).
 * Grants an existing user ACTIVE access to the published Sprint course,
 * audit-marked as COMP. Never records a payment.
 */
const COURSE_OPTIONS = [
  { value: 'both', label: 'Both — Sprint + Flagship (bundle access)' },
  { value: 'dss-starter', label: 'DSS Starter (7 lessons)' },
  { value: 'dss-remote-sales-sprint', label: '4-Week Career Sprint' },
  { value: 'dss-founding-cohort', label: '8-Week Flagship' },
];

export default function CompEnrolmentPanel({ initialEmail = '' }: { initialEmail?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState(initialEmail);
  const [reason, setReason] = useState('');
  const [courseSlug, setCourseSlug] = useState('both');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch('/api/dss/admin/enrolments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), reason: reason.trim(), courseSlug }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'The comp enrolment failed. Please try again.');
        return;
      }
      const courseLabel =
        COURSE_OPTIONS.find((o) => o.value === courseSlug)?.label || 'the selected course';
      setMessage(
        data.created
          ? `Comp enrolment granted — ${email.trim()} now has active access to ${courseLabel}. Recorded as COMP (₦0) with your reason in the audit log.`
          : `${email.trim()} is already actively enrolled for ${courseLabel} — no change made.`,
      );
      setEmail('');
      setReason('');
      router.refresh();
    } catch {
      setError('The comp enrolment failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mb-8 rounded-2xl border border-outline-variant bg-surface-container p-6 shadow-xl">
      <h2 className="flex items-center gap-2 text-lg font-bold text-on-surface">
        <BadgePercent size={18} className="text-teal" /> Grant a comp enrolment (₦0)
      </h2>
      <p className="mt-1 max-w-2xl text-sm leading-relaxed text-on-surface-variant">
        For demo and staff enrolments. Publish the course content first (DSS Admin curriculum
        loaders). The student must already have an account (they register or sign in first). This
        never records a payment — the enrolment is marked COMP, with who granted it and why, in
        the audit log. Paid enrolments continue through checkout as normal.
      </p>
      <form onSubmit={submit} className="mt-5 flex flex-col gap-3 lg:flex-row lg:items-end">
        <label className="flex flex-1 flex-col gap-2">
          <span className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">
            Student email
          </span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="student@example.com"
            className="min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface px-4 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-teal focus:outline-none"
          />
        </label>
        <label className="flex flex-1 flex-col gap-2">
          <span className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">
            Reason (kept in the audit log)
          </span>
          <input
            type="text"
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Founder demo enrolment"
            className="min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface px-4 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-teal focus:outline-none"
          />
        </label>
        <label className="flex flex-1 flex-col gap-2">
          <span className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">
            Course access
          </span>
          <select
            value={courseSlug}
            onChange={(e) => setCourseSlug(e.target.value)}
            className="min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface px-4 text-sm text-on-surface focus:border-teal focus:outline-none"
          >
            {COURSE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          disabled={submitting} aria-busy={submitting || undefined}
          className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 font-bold text-on-primary transition-colors hover:bg-primary-fixed disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? <Loader2 size={18} className="animate-spin" /> : <BadgePercent size={18} />}
          Grant comp enrolment
        </button>
      </form>
      {message && (
        <p className="mt-4 inline-flex items-start gap-2 text-sm text-teal" role="status">
          <CheckCircle2 size={16} className="mt-0.5 shrink-0" /> {message}
        </p>
      )}
      {error && (
        <p className="mt-4 inline-flex items-start gap-2 text-sm text-red-700" role="alert">
          <AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}
        </p>
      )}
    </section>
  );
}
