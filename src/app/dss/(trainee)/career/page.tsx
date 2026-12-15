import React from 'react';
import Link from 'next/link';
import { ArrowRight, Compass } from 'lucide-react';
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import {
  DSS_CAREER_PILLARS,
  DSS_PROJECTS,
  DSS_CAREER_HONESTY,
} from '@/lib/dss/career-programme';

/**
 * Student mentors/projects/career/interview page (15 Dec 2026).
 * One dominant next action, plain language, no dead ends: every
 * pillar links to the real surface where the work happens.
 */
const NEXT_LINKS: Record<string, { href: string; label: string }> = {
  mentors: { href: '/dss/help-room', label: 'Open your Help Room' },
  projects: { href: '/dss/assignments', label: 'See your assignments & portfolio' },
  career: { href: '/dss/placement', label: 'Check work placement' },
  interviews: { href: '/dss/roleplay', label: 'Practise in the Practice Studio' },
};

export default async function CareerPage() {
  const session = await auth();
  if (!session?.user?.id) redirect('/login');

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-28 pt-8 sm:px-6 sm:pt-12">
      <p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-student-blue">
        <Compass size={16} /> Mentors · Projects · Career · Interviews
      </p>
      <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-student-navy sm:text-4xl">
        Your path from lessons to work
      </h1>
      <p className="mt-3 text-base leading-relaxed text-student-muted">
        Your mentor, your portfolio projects, interview preparation and career
        support — what each one is, and where to do it. Your move: keep your
        current project moving; your mentor reviews it within 24 hours.
      </p>

      <Link
        href="/dss/assignments"
        className="mt-6 flex min-h-[56px] items-center justify-center gap-2 rounded-full bg-student-navy px-6 py-3.5 text-base font-bold text-white"
      >
        Go to my current project <ArrowRight size={18} />
      </Link>

      <section className="mt-8 space-y-4" aria-label="Your career programme">
        {DSS_CAREER_PILLARS.map((pillar) => (
          <article
            key={pillar.id}
            className="rounded-2xl border border-student-line bg-student-surface p-5 sm:p-6"
          >
            <p className="text-xs font-extrabold uppercase tracking-widest text-student-blue">
              {pillar.plain}
            </p>
            <h2 className="mt-1 text-xl font-extrabold text-student-navy">{pillar.title}</h2>
            <p className="mt-2 text-[15px] leading-relaxed text-student-muted">{pillar.summary}</p>
            <ul className="mt-3 space-y-1.5 text-[15px] leading-relaxed text-student-body">
              {pillar.points.map((point) => (
                <li key={point}>✓ {point}</li>
              ))}
            </ul>
            <Link
              href={NEXT_LINKS[pillar.id].href}
              className="mt-4 inline-flex min-h-[48px] items-center gap-2 rounded-full border border-student-line px-5 py-2.5 font-bold text-student-navy"
            >
              {NEXT_LINKS[pillar.id].label} <ArrowRight size={16} />
            </Link>
          </article>
        ))}
      </section>

      <section className="mt-8 rounded-2xl border border-student-line bg-student-raised p-5 sm:p-6" aria-label="Your portfolio projects">
        <h2 className="text-xl font-extrabold text-student-navy">Your portfolio projects</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-student-muted">
          Flagship students add an end-to-end capstone campaign after these.
        </p>
        <ol className="mt-4 space-y-3">
          {DSS_PROJECTS.map((project) => (
            <li key={project.title} className="rounded-xl bg-student-surface p-4">
              <p className="text-xs font-extrabold uppercase tracking-widest text-student-blue">
                {project.week}
              </p>
              <p className="mt-0.5 font-bold text-student-navy">{project.title}</p>
              <p className="mt-1 text-sm leading-relaxed text-student-muted">{project.deliverable}</p>
            </li>
          ))}
        </ol>
      </section>

      <p className="mt-6 text-sm leading-relaxed text-student-muted">{DSS_CAREER_HONESTY}</p>
    </div>
  );
}
