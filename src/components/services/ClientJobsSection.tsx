'use client';

import React from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowRight, Briefcase, Star } from 'lucide-react';
import type { ClientJob } from '@/lib/services/clientJobs';

/**
 * W-4: the unified client jobs view. Every job the signed-in
 * organisation has with CloseCraft — package services, concierge
 * projects and sales pilots — in one list, with record-derived
 * progress, a plain-language status, what needs the client's
 * attention, and a link into the track's existing detail/approval
 * flow. The data is assembled server-side (org from session) by
 * buildClientJobs; this component only renders it. It intentionally
 * contains no worker pay or rate information — clients never see it.
 */

const KIND_STYLES: Record<ClientJob['kind'], string> = {
  PACKAGE: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  CONCIERGE: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  PILOT: 'bg-teal-500/15 text-teal-300 border-teal-500/30',
};

function Stars({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`Rated ${rating} of 5`}>
      {[1, 2, 3, 4, 5].map((value) => (
        <Star
          key={value}
          size={11}
          className={value <= rating ? 'fill-amber-400 text-amber-400' : 'text-on-surface-variant/50'}
        />
      ))}
    </span>
  );
}

export default function ClientJobsSection({ jobs }: { jobs: ClientJob[] }) {
  const attentionCount = jobs.filter((job) => job.attention).length;

  return (
    <section className="space-y-4" aria-label="All my jobs">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-lg font-bold text-on-surface">My Jobs</h2>
          <p className="text-xs text-on-surface-variant">
            Everything you have running with CloseCraft — package services, concierge projects and sales
            pilots — in one place.
          </p>
        </div>
        {attentionCount > 0 && (
          <span className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
            <AlertCircle size={13} />
            {attentionCount} {attentionCount === 1 ? 'job needs' : 'jobs need'} your attention
          </span>
        )}
      </div>

      {jobs.length === 0 ? (
        <div className="p-8 rounded-3xl bg-surface-container-low border border-outline-variant/40 text-center flex flex-col items-center">
          <div className="w-12 h-12 rounded-2xl bg-surface-container flex items-center justify-center text-on-surface-variant mb-3">
            <Briefcase size={22} />
          </div>
          <h3 className="text-sm font-bold text-on-surface mb-1">No jobs yet</h3>
          <p className="text-xs text-on-surface-variant max-w-sm">
            When you purchase a package, request a concierge project, or start a sales pilot, it will appear
            here with its progress and anything waiting on you.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {jobs.map((job) => (
            <article
              key={`${job.kind}-${job.id}`}
              className="p-5 rounded-3xl bg-surface-container-low border border-outline-variant/40 hover:border-primary/40 transition-all space-y-3 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap min-w-0">
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${KIND_STYLES[job.kind]}`}
                  >
                    {job.kindLabel}
                  </span>
                  <span className="text-xs font-semibold text-on-surface-variant">{job.statusLabel}</span>
                </div>
                <span className="text-[11px] text-on-surface-variant">
                  Started {new Date(job.createdAt).toLocaleDateString()}
                </span>
              </div>

              <div className="min-w-0">
                <h3 className="text-base font-bold text-on-surface truncate">{job.title}</h3>
                {job.subtitle && (
                  <p className="text-xs text-on-surface-variant mt-0.5 truncate">{job.subtitle}</p>
                )}
              </div>

              {job.progressPercent !== null && job.progressLabel && (
                <div className="space-y-1.5 max-w-md">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-on-surface-variant">{job.progressLabel}</span>
                    <span className="text-primary font-bold">{job.progressPercent}%</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-surface-container-high overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full transition-all duration-300"
                      style={{ width: `${job.progressPercent}%` }}
                    />
                  </div>
                </div>
              )}

              {job.attention && (
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                  <AlertCircle size={13} />
                  {job.attention}
                </p>
              )}

              {job.reviews.length > 0 && (
                <div className="space-y-1.5 pt-1 border-t border-outline-variant/20">
                  {job.reviews.map((review) => (
                    <p key={review.sourceId} className="text-xs text-on-surface-variant flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-on-surface">Your rating for “{review.sourceTitle}”:</span>
                      <Stars rating={review.rating} />
                      {review.comment && <span className="italic">“{review.comment}”</span>}
                    </p>
                  ))}
                </div>
              )}

              <div>
                <Link
                  href={job.href}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline"
                >
                  {job.hrefLabel}
                  <ArrowRight size={13} />
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
