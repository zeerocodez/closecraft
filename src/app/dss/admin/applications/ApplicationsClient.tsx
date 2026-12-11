'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  ChevronDown,
  Mail,
  MessageCircle,
  Phone,
  Search,
  UserPlus,
} from 'lucide-react';
import type { ApplicationAction, ApplicationRow } from '@/lib/dss/admin-applications';

type Filter = 'waiting' | 'all' | 'approved' | 'declined';

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'waiting', label: 'Waiting for you' },
  { key: 'all', label: 'Everyone' },
  { key: 'approved', label: 'Approved' },
  { key: 'declined', label: 'Declined' },
];

const STATUS_TONES: Record<ApplicationRow['status'], string> = {
  NEW: 'border-admin-outcomes-bright/40 bg-admin-outcomes-bright/10 text-admin-outcomes',
  CONTACTED: 'border-blue-400/30 bg-blue-400/10 text-student-blue',
  QUALIFIED: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700',
  LOST: 'border-slate-300 bg-slate-100 text-slate-600',
  OTHER: 'border-blue-400/30 bg-blue-400/10 text-student-blue',
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Lagos',
  });
}

function whatsAppHref(app: ApplicationRow): string | null {
  if (!app.phone) return null;
  const digits = app.phone.replace(/[^\d]/g, '');
  if (digits.length < 7) return null;
  const first = app.name.split(' ')[0] || 'there';
  const text = encodeURIComponent(
    `Hello ${first}, this is Emmanuel from Digital Sales School. Thank you for applying — I have your application here and I would like to talk you through the next step. When is a good time?`,
  );
  return `https://wa.me/${digits}?text=${text}`;
}

function declineMailHref(app: ApplicationRow): string {
  const first = app.name.split(' ')[0] || 'there';
  const subject = encodeURIComponent('Your Digital Sales School application');
  const body = encodeURIComponent(
    `Hello ${first},\n\nThank you for applying to Digital Sales School and for your interest in learning remote sales.\n\nAfter reviewing your application, we are not able to offer you a place in this cohort. This is not a reflection of your worth — places are limited and we must match each cohort carefully.\n\nWe will keep your details and let you know when applications open again. In the meantime, our free masterclass is a good place to start.\n\nWith appreciation,\nEmmanuel\nDigital Sales School`,
  );
  return `mailto:${app.email}?subject=${subject}&body=${body}`;
}

export default function ApplicationsClient({ applications }: { applications: ApplicationRow[] }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('waiting');
  const [openId, setOpenId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const waitingCount = applications.filter((a) => a.needsAction).length;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return applications.filter((a) => {
      if (filter === 'waiting' && !a.needsAction && a.status !== 'CONTACTED') return false;
      if (filter === 'approved' && a.status !== 'QUALIFIED') return false;
      if (filter === 'declined' && a.status !== 'LOST') return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        (a.phone || '').includes(q)
      );
    });
  }, [applications, filter, query]);

  async function act(app: ApplicationRow, action: ApplicationAction) {
    setBusyId(app.leadId);
    setNotice(null);
    setError(null);
    try {
      const res = await fetch('/api/dss/admin/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadId: app.leadId, action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'That did not save. Please try again.');
        return;
      }
      setNotice(`${app.name}: ${data.message || 'Saved.'}`);
      router.refresh();
    } catch {
      setError('That did not save. Check your connection and try again.');
    } finally {
      setBusyId(null);
    }
  }

  const actionButton =
    'inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl px-3 text-sm font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-student-blue disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none sm:px-4';

  return (
    <div>
      <div className="relative mb-4 w-full sm:max-w-md">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name, email or phone…"
          aria-label="Search applicants by name, email or phone"
          className="min-h-[48px] w-full rounded-2xl border border-student-line bg-white py-3 pl-9 pr-4 text-base text-student-navy placeholder:text-slate-500 focus:border-student-blue focus:outline-none"
        />
      </div>

      <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="Filter applications">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            aria-pressed={filter === f.key}
            className={`inline-flex min-h-[48px] items-center rounded-full px-4 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-student-blue ${
              filter === f.key
                ? 'bg-gradient-to-r from-student-navy to-student-blue font-bold text-white shadow-sm'
                : 'bg-student-raised font-semibold text-student-navy hover:bg-student-blue-soft'
            }`}
          >
            {f.label}
            {f.key === 'waiting' && waitingCount > 0 ? ` (${waitingCount})` : ''}
          </button>
        ))}
      </div>

      {notice && (
        <p role="status" className="mb-4 flex items-start gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">
          <CheckCircle2 size={18} className="mt-0.5 shrink-0" aria-hidden /> {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="mb-4 rounded-2xl border border-red-300 bg-red-50 p-4 text-sm font-semibold text-red-800">
          {error}
        </p>
      )}

      {applications.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-student-line bg-white p-8 text-center text-sm leading-relaxed text-slate-600">
          No applications yet. When someone applies on the website, they appear here straight away —
          name, programme, readiness result and how to reach them.
        </p>
      ) : visible.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-student-line bg-white p-8 text-center text-sm text-slate-600">
          {query.trim()
            ? `Nobody matches “${query.trim()}”. Try the Everyone filter.`
            : filter === 'waiting'
              ? 'Nobody is waiting for you. Well done — new applications will land here.'
              : 'Nobody here yet.'}
        </p>
      ) : (
        <ul className="space-y-3">
          {visible.map((app) => {
            const wa = whatsAppHref(app);
            const open = openId === app.leadId;
            const busy = busyId === app.leadId;
            return (
              <li
                key={app.leadId}
                className={`rounded-3xl border bg-white p-5 shadow-sm ${
                  app.needsAction ? 'border-admin-outcomes-bright/60' : 'border-student-line'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="break-words text-lg font-extrabold text-student-navy">{app.name}</p>
                    <p className="break-all text-sm text-slate-600">{app.email}</p>
                    {app.phone && <p className="text-sm text-slate-600">{app.phone}</p>}
                  </div>
                  <span className={`shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-bold uppercase tracking-wide ${STATUS_TONES[app.status]}`}>
                    {app.statusLabel}
                  </span>
                </div>

                <dl className="mt-3 grid grid-cols-1 gap-1.5 text-sm text-slate-700 min-[480px]:grid-cols-2">
                  <div>
                    <dt className="inline font-bold text-student-navy">Applied for: </dt>
                    <dd className="inline">
                      {app.programme}
                      {app.route ? ` · ${app.route}` : ''} ({app.kindLabel})
                    </dd>
                  </div>
                  <div>
                    <dt className="inline font-bold text-student-navy">When: </dt>
                    <dd className="inline">{formatDate(app.appliedAt)} (Lagos)</dd>
                  </div>
                  <div>
                    <dt className="inline font-bold text-student-navy">Readiness: </dt>
                    <dd className="inline">
                      {app.readiness
                        ? `${app.readiness.resultLabel}${app.readiness.sponsoredInterest ? ' · asked about sponsored seat' : ''}`
                        : 'Readiness check not taken yet — invite them (button below)'}
                    </dd>
                  </div>
                  <div>
                    <dt className="inline font-bold text-student-navy">Reach them by: </dt>
                    <dd className="inline">{app.contactRoute || (app.phone ? 'WhatsApp / phone' : 'Email')}</dd>
                  </div>
                </dl>

                <button
                  type="button"
                  onClick={() => setOpenId(open ? null : app.leadId)}
                  aria-expanded={open}
                  className="mt-3 inline-flex min-h-[48px] items-center gap-1.5 rounded-xl px-2 text-sm font-bold text-student-blue focus:outline-none focus-visible:ring-2 focus-visible:ring-student-blue"
                >
                  {open ? 'Hide their answers' : 'Read their application'}
                  <ChevronDown size={16} className={open ? 'rotate-180 transition-transform' : 'transition-transform'} aria-hidden />
                </button>

                {open && (
                  <div className="mt-1 space-y-2 rounded-2xl bg-student-raised p-4 text-sm leading-relaxed text-slate-700">
                    {app.goal && (
                      <p>
                        <strong className="text-student-navy">Goal:</strong> {app.goal}
                      </p>
                    )}
                    {app.experience && (
                      <p>
                        <strong className="text-student-navy">Experience:</strong> {app.experience}
                      </p>
                    )}
                    {app.timezone && (
                      <p>
                        <strong className="text-student-navy">Time zone:</strong> {app.timezone}
                      </p>
                    )}
                    {app.sponsorship && (
                      <p>
                        <strong className="text-student-navy">Payment:</strong> {app.sponsorship}
                      </p>
                    )}
                    {app.referral && (
                      <p>
                        <strong className="text-student-navy">Referred by:</strong> {app.referral}
                      </p>
                    )}
                    {app.readiness && app.readiness.supportFlags.length > 0 && (
                      <p>
                        <strong className="text-student-navy">Support to plan for:</strong>{' '}
                        {app.readiness.supportFlags.join(', ')}
                      </p>
                    )}
                    {app.message && (
                      <p className="break-words">
                        <strong className="text-student-navy">Their words:</strong> {app.message}
                      </p>
                    )}
                    {!app.goal && !app.message && <p>No written answers on this record.</p>}
                    {app.duplicateCount > 0 && (
                      <p className="text-xs text-slate-500">
                        This person also left {app.duplicateCount} duplicate enquir
                        {app.duplicateCount === 1 ? 'y' : 'ies'} — shown once, here.
                      </p>
                    )}
                  </div>
                )}

                <div className="mt-4 flex flex-wrap gap-2">
                  {wa && (
                    <a
                      href={wa}
                      target="_blank"
                      rel="noreferrer"
                      className={`${actionButton} bg-emerald-600 text-white hover:bg-emerald-700`}
                    >
                      <MessageCircle size={18} aria-hidden /> WhatsApp them
                    </a>
                  )}
                  {app.phone && (
                    <a href={`tel:${app.phone}`} className={`${actionButton} bg-student-raised text-student-navy hover:bg-student-blue-soft`}>
                      <Phone size={18} aria-hidden /> Call
                    </a>
                  )}
                  <a href={`mailto:${app.email}`} className={`${actionButton} bg-student-raised text-student-navy hover:bg-student-blue-soft`}>
                    <Mail size={18} aria-hidden /> Email
                  </a>
                  {!app.readiness && (
                    <a
                      href={`mailto:${app.email}?subject=${encodeURIComponent('Your Digital Sales School application — one short check')}&body=${encodeURIComponent(`Hello ${app.name.split(' ')[0] || 'there'},\n\nThank you for applying to Digital Sales School. Before we confirm your place, please complete the short readiness check here: https://www.closecrafthq.com/dss/apply\n\nIt takes a few minutes and helps us support you properly from day one.\n\nEmmanuel\nDigital Sales School`)}`}
                      className={`${actionButton} bg-student-blue-soft text-student-navy hover:bg-student-raised`}
                    >
                      Invite to readiness check
                    </a>
                  )}
                  {app.status === 'NEW' && !app.readinessOnly && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => act(app, 'contacted')}
                      className={`${actionButton} bg-gradient-to-r from-student-navy to-student-blue text-white`}
                    >
                      {busy ? 'Saving…' : 'Mark contacted'}
                    </button>
                  )}
                  {(app.status === 'NEW' || app.status === 'CONTACTED') && !app.readinessOnly && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => act(app, 'approve')}
                      className={`${actionButton} border-2 border-emerald-600 bg-white text-emerald-700 hover:bg-emerald-50`}
                    >
                      {busy ? 'Saving…' : 'Approve'}
                    </button>
                  )}
                  {app.status === 'QUALIFIED' && (
                    <Link
                      href={`/dss/admin/students?compEmail=${encodeURIComponent(app.email)}#grant-access`}
                      className={`${actionButton} bg-gradient-to-r from-student-navy to-student-blue text-white`}
                    >
                      <UserPlus size={18} aria-hidden /> Enrol / grant access
                    </Link>
                  )}
                  {app.readinessOnly ? (
                    <span className="inline-flex min-h-[48px] items-center text-sm text-slate-500">
                      Recorded from their readiness check — contact them by email above.
                    </span>
                  ) : app.status !== 'LOST' ? (
                    <>
                      <a
                        href={declineMailHref(app)}
                        className={`${actionButton} bg-white text-slate-600 underline decoration-slate-300 underline-offset-4 hover:text-slate-800`}
                      >
                        Decline kindly (email draft)
                      </a>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => act(app, 'decline')}
                        className={`${actionButton} bg-white text-slate-600 underline decoration-slate-300 underline-offset-4 hover:text-slate-800`}
                      >
                        {busy ? 'Saving…' : 'Mark declined'}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => act(app, 'reopen')}
                      className={`${actionButton} bg-student-raised text-student-navy hover:bg-student-blue-soft`}
                    >
                      {busy ? 'Saving…' : 'Reopen'}
                    </button>
                  )}
                </div>
                {app.status === 'QUALIFIED' && (
                  <p className="mt-2 text-xs leading-relaxed text-slate-500">
                    Granting access needs their account first — they register or sign in with this
                    email, then you grant from Students. Paid places still go through checkout.
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
