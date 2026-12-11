import React from 'react';
import { PlayCircle, ExternalLink } from 'lucide-react';
import { getWorkshopVideos } from '@/lib/dss/youtube-resources';

/**
 * "Watch" block for a DSS workshop (Platform Upgrade Phase 1).
 *
 * Renders the curated YouTube videos for the workshop (see
 * src/lib/dss/youtube-resources.ts) as a first-class entry path at the
 * top of the lesson: some learners prefer video, so the block sits above
 * the lesson text. The assessed practice remains the core of DSS — the
 * videos are labelled optional and never presented as DSS's own content.
 * Renders nothing for workshops with no curated video.
 */
export default function WatchBlock({ workshopNumber }: { workshopNumber: number }) {
  const videos = getWorkshopVideos(workshopNumber);
  if (videos.length === 0) return null;

  return (
    <section
      aria-label={`Watch: videos for workshop ${workshopNumber}`}
      className="rounded-2xl border border-student-line bg-student-surface p-4 sm:p-6 shadow-[0_1px_2px_rgba(10,46,110,0.06)]"
    >
      <h3 className="flex items-center gap-2 text-base font-bold text-student-navy">
        <PlayCircle size={18} className="shrink-0 text-student-blue" /> Watch — learn this workshop on video
      </h3>
      <p className="mt-1 text-sm leading-relaxed text-student-muted">
        Prefer learning by video? Start here, then do the assessed practice — that is where the
        skill is proven. These are external YouTube videos, optional and free.
      </p>
      <ul className="mt-4 space-y-3">
        {videos.map((video) => (
          <li key={video.url + video.label}>
            <a
              href={video.url}
              target="_blank"
              rel="noreferrer"
              className="flex min-h-[48px] items-center gap-2.5 sm:gap-3 rounded-xl border border-student-line bg-student-raised px-4 py-3 transition-colors hover:border-student-blue"
            >
              <PlayCircle size={20} className="shrink-0 text-student-blue" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-student-navy">
                  {video.title}
                </span>
                <span className="mt-0.5 block text-xs text-student-muted">
                  {video.channel} · {video.duration}
                </span>
                {video.note && (
                  <span className="mt-1 block text-xs leading-relaxed text-student-muted">
                    {video.note}
                  </span>
                )}
              </span>
              <span
                className={
                  video.label === 'PRIMARY'
                    ? 'shrink-0 rounded-md bg-student-navy px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-white'
                    : 'shrink-0 rounded-md border border-student-line px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-student-muted'
                }
              >
                {video.label === 'PRIMARY' ? 'Primary' : 'Supplement'}
              </span>
              <ExternalLink size={14} className="shrink-0 text-student-muted" />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
