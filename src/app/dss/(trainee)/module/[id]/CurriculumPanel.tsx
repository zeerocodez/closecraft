'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, ChevronDown, ChevronUp, Lock, PlayCircle } from 'lucide-react';

export interface CurriculumLesson {
  id: string;
  title: string;
  state: 'done' | 'current' | 'ready' | 'locked';
  lockReason?: string;
}

/**
 * Lesson list that never blocks the class: collapsed by default on
 * phones (Emmanuel, 11 Dec 2026: "it's blocking the class"), open on
 * desktop, plain Show/Hide toggle either way.
 */
export default function CurriculumPanel({
  moduleId,
  lessons,
  done,
  total,
}: {
  moduleId: string;
  lessons: CurriculumLesson[];
  done: number;
  total: number;
}) {
  const [open, setOpen] = useState(false);
  return (
    <section className="rounded-2xl border border-student-line bg-student-surface">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex min-h-[56px] w-full items-center justify-between gap-3 px-5 py-3 text-left lg:cursor-default"
      >
        <span>
          <span className="block font-bold text-student-navy">Lessons in this workshop</span>
          <span className="block text-sm text-student-muted">
            {done} of {total} done. Lessons unlock one at a time.
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1 font-bold text-student-blue lg:hidden">
          {open ? 'Hide lessons' : 'Show lessons'}
          {open ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
        </span>
      </button>
      <div className={`${open ? 'block' : 'hidden'} lg:block`}>
        <ol className="space-y-1 border-t border-student-line p-3">
          {lessons.map((lesson, i) => {
            const inner = (
              <>
                <span className="mt-0.5 shrink-0">
                  {lesson.state === 'done' ? (
                    <CheckCircle2 size={20} className="text-student-success" />
                  ) : lesson.state === 'locked' ? (
                    <Lock size={20} className="text-student-muted" />
                  ) : (
                    <PlayCircle size={20} className="text-student-blue" />
                  )}
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold leading-snug text-student-navy">
                    {i + 1}. {lesson.title}
                  </span>
                  <span className="block text-sm text-student-muted">
                    {lesson.state === 'done'
                      ? 'Done — tap to read again'
                      : lesson.state === 'current'
                        ? 'You are on this lesson'
                        : lesson.state === 'locked'
                          ? lesson.lockReason || 'Finish the lesson before this one first'
                          : 'Ready when you are'}
                  </span>
                </span>
              </>
            );
            const cls = `flex min-h-[52px] items-start gap-3 rounded-xl px-3 py-2.5 ${
              lesson.state === 'current' ? 'bg-student-blue-soft' : ''
            }`;
            return (
              <li key={lesson.id}>
                {lesson.state === 'locked' ? (
                  <div className={`${cls} opacity-70`} aria-disabled="true">{inner}</div>
                ) : (
                  <Link href={`/dss/module/${moduleId}?lesson=${lesson.id}`} className={`${cls} hover:bg-student-raised`}>
                    {inner}
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
