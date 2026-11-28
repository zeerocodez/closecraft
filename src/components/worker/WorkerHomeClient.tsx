'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  claimDeliveryTaskAction,
  claimProjectRequestAction,
} from '@/app/(saas)/work/actions';

/**
 * W-3: the unified worker home. One page for both fulfilment pools —
 * my delivery tasks (staff), my concierge projects and milestones
 * (professional), the claim board for unassigned work, and my pay.
 * Everything rendered here was scoped server-side to the signed-in
 * user's own StaffProfile / ProfessionalProfile; this component only
 * displays it and fires the claim actions.
 */

export interface WorkerTaskRow {
  id: string;
  title: string;
  category: string;
  status: string;
  priority: string;
  dueDate: string | null;
  workerRate: number | null;
  organizationName: string | null;
  serviceName: string | null;
}

export interface WorkerProjectRow {
  id: string;
  reference: string;
  status: string;
  services: string[];
  businessName: string | null;
  industry: string | null;
  createdAt: string;
}

export interface WorkerMilestoneRow {
  id: string;
  title: string;
  serviceType: string;
  status: string;
  workerRate: number | null;
  projectReference: string;
  projectStatus: string;
}

export interface WorkerPayableRow {
  id: string;
  sourceTitle: string;
  sourceType: string;
  amount: number;
  currency: string;
  status: string;
  payoutReference: string | null;
  createdAt: string;
}

export interface WorkerReviewRow {
  rating: number;
  sourceTitle: string;
  sourceType: string;
  comment: string | null;
  createdAt: string;
}

export interface WorkerReviewSummary {
  count: number;
  average: number | null;
  recent: WorkerReviewRow[];
}

function ReviewStars({ rating }: { rating: number }) {
  return (
    <span className="text-amber-400 tracking-tight" aria-label={`Rated ${rating} of 5`}>
      {'★'.repeat(rating)}
      <span className="text-on-surface-variant/40">{'★'.repeat(5 - rating)}</span>
    </span>
  );
}

function formatNgn(amount: number): string {
  return `₦${amount.toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;
}

function formatDate(iso: string | null): string {
  if (!iso) return 'No due date';
  return new Date(iso).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
}

const STATUS_STYLES: Record<string, string> = {
  TODO: 'bg-slate-500/15 text-slate-300',
  PENDING: 'bg-slate-500/15 text-slate-300',
  IN_PROGRESS: 'bg-sky-500/15 text-sky-300',
  IN_REVIEW: 'bg-amber-500/15 text-amber-300',
  SUBMITTED: 'bg-amber-500/15 text-amber-300',
  COMPLETED: 'bg-emerald-500/15 text-emerald-300',
  APPROVED: 'bg-emerald-500/15 text-emerald-300',
  BLOCKED: 'bg-rose-500/15 text-rose-300',
  REVISION: 'bg-rose-500/15 text-rose-300',
  EARNED: 'bg-amber-500/15 text-amber-300',
  OPERATOR_APPROVED: 'bg-sky-500/15 text-sky-300',
  PAID_OUT: 'bg-emerald-500/15 text-emerald-300',
  DISPUTED: 'bg-rose-500/15 text-rose-300',
};

function StatusPill({ status }: { status: string }) {
  return (
    <span className={`text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full ${STATUS_STYLES[status] || 'bg-slate-500/15 text-slate-300'}`}>
      {status.replace(/_/g, ' ')}
    </span>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-outline-variant/30 bg-surface-container-lowest p-5 space-y-3">
      <h2 className="text-sm font-bold text-on-surface">{title}</h2>
      {children}
    </section>
  );
}

export default function WorkerHomeClient({
  workerName,
  hasStaff,
  hasProfessional,
  staffEligible,
  professionalEligible,
  myTasks,
  claimableTasks,
  myProjects,
  myMilestones,
  claimableProjects,
  myPayables,
  reviewSummary,
}: {
  workerName: string;
  hasStaff: boolean;
  hasProfessional: boolean;
  staffEligible: boolean;
  professionalEligible: boolean;
  myTasks: WorkerTaskRow[];
  claimableTasks: WorkerTaskRow[];
  myProjects: WorkerProjectRow[];
  myMilestones: WorkerMilestoneRow[];
  claimableProjects: WorkerProjectRow[];
  myPayables: WorkerPayableRow[];
  reviewSummary: WorkerReviewSummary;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const claim = (kind: 'task' | 'project', id: string) => {
    setNotice(null);
    startTransition(async () => {
      const res = kind === 'task' ? await claimDeliveryTaskAction(id) : await claimProjectRequestAction(id);
      setNotice({ ok: res.success, text: res.message });
      if (res.success) router.refresh();
    });
  };

  const payTotals = myPayables.reduce(
    (acc, p) => {
      acc[p.status] = (acc[p.status] || 0) + p.amount;
      return acc;
    },
    {} as Record<string, number>
  );

  if (!hasStaff && !hasProfessional) {
    return (
      <div className="max-w-3xl mx-auto py-10 px-4">
        <div className="rounded-2xl border border-outline-variant/30 bg-surface-container-lowest p-8 text-center space-y-3">
          <h1 className="text-xl font-bold text-on-surface">My Work</h1>
          <p className="text-sm text-on-surface-variant leading-relaxed">
            This is the home for CloseCraft's remote workforce — delivery tasks, concierge projects and worker pay.
            Your account doesn't have a staff or partner profile yet, so there's nothing here to show. If you were
            expecting work to appear, ask an operator to set up your worker profile.
          </p>
          <Link href="/dashboard" className="inline-block text-sm font-semibold text-primary hover:underline">
            Back to Overview
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto py-8 px-4 space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold text-on-surface">My Work</h1>
        <p className="text-sm text-on-surface-variant">
          Everything assigned to you, {workerName} — across delivery tasks and concierge projects — plus work you can
          claim and the pay you've earned.
        </p>
      </header>

      {notice && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            notice.ok
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
          }`}
        >
          {notice.text}
        </div>
      )}

      {hasStaff && (
        <Section title="My delivery tasks">
          {myTasks.length === 0 ? (
            <p className="text-sm text-on-surface-variant">No tasks assigned to you yet. Claim one from the board below.</p>
          ) : (
            <ul className="divide-y divide-outline-variant/20">
              {myTasks.map((t) => (
                <li key={t.id} className="py-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-on-surface truncate">{t.title}</p>
                    <p className="text-xs text-on-surface-variant">
                      {t.category.replace(/_/g, ' ')}
                      {t.serviceName ? ` · ${t.serviceName}` : ''}
                      {t.organizationName ? ` · ${t.organizationName}` : ''} · Due {formatDate(t.dueDate)}
                    </p>
                  </div>
                  {t.workerRate ? (
                    <span className="text-sm font-bold text-on-surface">{formatNgn(t.workerRate)}</span>
                  ) : (
                    <span className="text-xs text-on-surface-variant">No rate set</span>
                  )}
                  <StatusPill status={t.status} />
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-on-surface-variant">
            Work a task from the <Link href="/operator" className="text-primary hover:underline">workforce board</Link> —
            submit it there and, once approved, your pay appears below.
          </p>
        </Section>
      )}

      {hasProfessional && (
        <Section title="My concierge projects">
          {myProjects.length === 0 && myMilestones.length === 0 ? (
            <p className="text-sm text-on-surface-variant">No projects assigned to you yet. Claim one from the board below.</p>
          ) : (
            <div className="space-y-4">
              {myProjects.length > 0 && (
                <ul className="divide-y divide-outline-variant/20">
                  {myProjects.map((p) => (
                    <li key={p.id} className="py-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-on-surface">
                          {p.reference}
                          {p.businessName ? <span className="font-normal text-on-surface-variant"> · {p.businessName}</span> : null}
                        </p>
                        <p className="text-xs text-on-surface-variant">{p.services.join(', ').replace(/_/g, ' ')}</p>
                      </div>
                      <StatusPill status={p.status} />
                    </li>
                  ))}
                </ul>
              )}
              {myMilestones.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant pb-1">My milestones</h3>
                  <ul className="divide-y divide-outline-variant/20">
                    {myMilestones.map((m) => (
                      <li key={m.id} className="py-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-on-surface truncate">{m.title}</p>
                          <p className="text-xs text-on-surface-variant">
                            {m.projectReference} · {m.serviceType.replace(/_/g, ' ')}
                          </p>
                        </div>
                        {m.workerRate ? (
                          <span className="text-sm font-bold text-on-surface">{formatNgn(m.workerRate)}</span>
                        ) : (
                          <span className="text-xs text-on-surface-variant">No rate set</span>
                        )}
                        <StatusPill status={m.status} />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
          <p className="text-xs text-on-surface-variant">
            Run consultations, proposals and milestone delivery from the{' '}
            <Link href="/rep/growth" className="text-primary hover:underline">Growth Hub</Link>.
          </p>
        </Section>
      )}

      {(hasStaff || hasProfessional) && (
        <Section title="Claim board — unassigned work">
          {hasStaff && !staffEligible && (
            <p className="text-sm text-amber-300">Your staff profile isn't active, so task claiming is paused. Ask an operator to reactivate it.</p>
          )}
          {hasProfessional && !professionalEligible && (
            <p className="text-sm text-amber-300">Your partner profile isn't pool-approved yet, so project claiming is locked until an operator approves you for the talent pool.</p>
          )}

          {staffEligible && (
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant pb-1">Delivery tasks</h3>
              {claimableTasks.length === 0 ? (
                <p className="text-sm text-on-surface-variant">No unassigned tasks right now.</p>
              ) : (
                <ul className="divide-y divide-outline-variant/20">
                  {claimableTasks.map((t) => (
                    <li key={t.id} className="py-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-on-surface truncate">{t.title}</p>
                        <p className="text-xs text-on-surface-variant">
                          {t.category.replace(/_/g, ' ')}
                          {t.organizationName ? ` · ${t.organizationName}` : ''} · Due {formatDate(t.dueDate)}
                        </p>
                      </div>
                      {t.workerRate ? (
                        <span className="text-sm font-bold text-on-surface">{formatNgn(t.workerRate)}</span>
                      ) : (
                        <span className="text-xs text-on-surface-variant">Rate set on claim</span>
                      )}
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => claim('task', t.id)}
                        className="text-xs font-bold px-3 py-1.5 rounded-lg bg-primary text-on-primary hover:opacity-90 disabled:opacity-50"
                      >
                        Claim task
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {professionalEligible && (
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant pb-1 pt-2">Concierge projects</h3>
              {claimableProjects.length === 0 ? (
                <p className="text-sm text-on-surface-variant">No unassigned projects right now.</p>
              ) : (
                <ul className="divide-y divide-outline-variant/20">
                  {claimableProjects.map((p) => (
                    <li key={p.id} className="py-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-on-surface">
                          {p.reference}
                          {p.businessName ? <span className="font-normal text-on-surface-variant"> · {p.businessName}</span> : null}
                        </p>
                        <p className="text-xs text-on-surface-variant">
                          {p.services.join(', ').replace(/_/g, ' ')}
                          {p.industry ? ` · ${p.industry}` : ''} · Requested {formatDate(p.createdAt)}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => claim('project', p.id)}
                        className="text-xs font-bold px-3 py-1.5 rounded-lg bg-primary text-on-primary hover:opacity-90 disabled:opacity-50"
                      >
                        Claim project
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-xs text-on-surface-variant pt-1">
                Claiming a project makes you its partner: you run the consultation and proposal, and the delivery
                milestones (and their pay rates) are created under you when the client accepts.
              </p>
            </div>
          )}
        </Section>
      )}

      <Section title="My pay">
        {myPayables.length === 0 ? (
          <p className="text-sm text-on-surface-variant">
            Nothing earned yet. When a task or milestone of yours is approved, the pay for it appears here.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {(['EARNED', 'OPERATOR_APPROVED', 'PAID_OUT'] as const).map((s) =>
                payTotals[s] ? (
                  <span key={s} className="text-xs font-semibold text-on-surface-variant">
                    {s.replace(/_/g, ' ')}: <span className="text-on-surface font-bold">{formatNgn(payTotals[s])}</span>
                  </span>
                ) : null
              )}
            </div>
            <ul className="divide-y divide-outline-variant/20">
              {myPayables.map((p) => (
                <li key={p.id} className="py-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-on-surface truncate">{p.sourceTitle}</p>
                    <p className="text-xs text-on-surface-variant">
                      {p.sourceType === 'DELIVERY_TASK' ? 'Delivery task' : 'Project milestone'} · Earned {formatDate(p.createdAt)}
                      {p.status === 'PAID_OUT' && p.payoutReference ? ` · Payout ref: ${p.payoutReference}` : ''}
                    </p>
                  </div>
                  <span className="text-sm font-bold text-on-surface">{formatNgn(p.amount)}</span>
                  <StatusPill status={p.status} />
                </li>
              ))}
            </ul>
            <p className="text-xs text-on-surface-variant">
              Pay is earned when your deliverable is approved, then approved for payout by an operator, then paid out
              by transfer — the reference appears here once it's recorded.
            </p>
          </div>
        )}
      </Section>

      <Section title="Client feedback">
        {reviewSummary.count === 0 || reviewSummary.average === null ? (
          <p className="text-sm text-on-surface-variant">
            No client ratings yet. When a client approves your work, they can leave a rating — it will show here.
          </p>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-on-surface-variant">
              Average <span className="text-on-surface font-bold">{reviewSummary.average.toFixed(1)} / 5</span>{' '}
              from {reviewSummary.count} client {reviewSummary.count === 1 ? 'rating' : 'ratings'}
            </p>
            <ul className="divide-y divide-outline-variant/20">
              {reviewSummary.recent.map((review, idx) => (
                <li key={`${review.sourceTitle}-${review.createdAt}-${idx}`} className="py-3 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <p className="text-sm font-semibold text-on-surface truncate">{review.sourceTitle}</p>
                    <ReviewStars rating={review.rating} />
                  </div>
                  <p className="text-xs text-on-surface-variant">
                    {review.sourceType === 'DELIVERY_TASK' ? 'Delivery task' : 'Project milestone'} ·{' '}
                    {formatDate(review.createdAt)}
                  </p>
                  {review.comment && (
                    <p className="text-sm text-on-surface-variant italic">“{review.comment}”</p>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Section>
    </div>
  );
}
