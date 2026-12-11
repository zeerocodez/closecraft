'use client';

import React, { useEffect, useState } from 'react';
import { ChevronDown, ListVideo } from 'lucide-react';

/**
 * Lesson-page layout shell.
 *
 * On phones the lesson itself comes first and the curriculum list sits
 * below it, collapsed by default, so a new student lands straight in
 * the class instead of scrolling past every lesson to reach it
 * (Emmanuel, 11 Dec 2026). The toggle is labelled in plain words and
 * the student's choice is remembered for the browser session.
 * On desktop the side panel stays permanently visible.
 */
export default function ModuleLayoutClient({
  sidebar,
  content,
  progressSummary,
}: {
  sidebar: React.ReactNode;
  content: React.ReactNode;
  progressSummary: string;
}) {
  const [lessonsOpen, setLessonsOpen] = useState(false);

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem('dss-lessons-open') === '1') {
        setLessonsOpen(true);
      }
    } catch {
      // Session storage unavailable; default stays collapsed on mobile.
    }
  }, []);

  const toggle = () => {
    setLessonsOpen((open) => {
      const next = !open;
      try {
        window.sessionStorage.setItem('dss-lessons-open', next ? '1' : '0');
      } catch {
        // Non-fatal: the toggle still works for this page view.
      }
      return next;
    });
  };

  return (
    <div className="flex-1 flex flex-col lg:flex-row w-full max-w-[1440px] mx-auto lg:overflow-hidden">
      {/* Lesson first on mobile, right column on desktop */}
      <div className="order-1 lg:order-2 flex-1 flex flex-col min-w-0 lg:h-[calc(100vh-4rem)] lg:overflow-y-auto">
        {content}
      </div>

      {/* Mobile toggle bar: plain words, big tap target */}
      <div className="order-2 lg:hidden border-t border-white/5 bg-dss-inset px-4 py-3">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={lessonsOpen}
          aria-controls="dss-curriculum-panel"
          className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-left"
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <ListVideo size={18} className="shrink-0 text-brand-teal" />
            <span className="min-w-0">
              <span className="block text-sm font-bold text-white">
                {lessonsOpen ? 'Hide lessons' : 'Show all lessons'}
              </span>
              <span className="block truncate text-xs text-gray-400">{progressSummary}</span>
            </span>
          </span>
          <ChevronDown
            size={20}
            className={`shrink-0 text-brand-teal transition-transform ${lessonsOpen ? 'rotate-180' : ''}`}
          />
        </button>
      </div>

      {/* Curriculum panel: collapsible on mobile, permanent on desktop */}
      <aside
        id="dss-curriculum-panel"
        className={`order-3 lg:order-1 w-full lg:w-80 border-r border-white/5 bg-dss-inset flex-col shrink-0 lg:h-[calc(100vh-4rem)] lg:overflow-y-auto ${
          lessonsOpen ? 'flex' : 'hidden lg:flex'
        }`}
      >
        {sidebar}
      </aside>
    </div>
  );
}
