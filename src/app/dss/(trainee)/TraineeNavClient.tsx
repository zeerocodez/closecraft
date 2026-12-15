'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Home, BookOpen, MessagesSquare, TrendingUp, Award,
  BadgeCheck, Briefcase, Compass, FileText, LifeBuoy, HeartHandshake, Settings, Menu, X,
} from 'lucide-react';
import { DSSLogo } from '@/components/ui/Logo';

/**
 * Student shell (11 Dec 2026 rebuild): almost-clear canvas, plain
 * labels a newbie understands, one obvious place for everything.
 * The help button is labelled and pages carry bottom padding so it
 * never covers a button.
 */
export default function TraineeNavClient({
  user, businessMembership, children,
}: {
  user: { name?: string | null; email?: string | null; id?: string };
  businessMembership?: { organization: { name: string; id: string } } | null;
  children: React.ReactNode;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname() || '';
  const isActive = (href: string) =>
    href === '/dss/dashboard'
      ? pathname === '/dss/dashboard' || pathname === '/dss'
      : pathname.startsWith(href);

  const mainLinks = [
    { href: '/dss/dashboard', label: 'Home', icon: Home },
    { href: '/dss/courses', label: 'My lessons', icon: BookOpen },
    { href: '/dss/roleplay', label: 'Practice chats', icon: MessagesSquare },
    { href: '/dss/analytics', label: 'My progress', icon: TrendingUp },
    { href: '/dss/examinations', label: 'Final exam & certificate', icon: Award },
  ];
  const moreLinks = [
    { href: '/dss/certificates', label: 'My certificate', icon: BadgeCheck },
    { href: '/dss/career', label: 'Mentors, projects & career', icon: Compass },
    { href: '/dss/placement', label: 'Work Placement', icon: Briefcase },
    { href: '/dss/help-room', label: 'Help room — classmates', icon: HeartHandshake },
    { href: '/dss/resources', label: 'Guides & scripts', icon: FileText },
    { href: '/dss/ask', label: 'Ask for help', icon: LifeBuoy },
    { href: '/dss/settings', label: 'Settings', icon: Settings },
  ];
  const linkClass = (href: string) =>
    `flex min-h-[52px] items-center gap-3 rounded-xl px-4 py-3 text-base font-semibold transition-colors ${
      isActive(href) ? 'bg-student-blue-soft text-student-navy' : 'text-student-body hover:bg-student-raised'
    }`;

  return (
    <div className="dss-student flex h-dvh flex-col md:flex-row">
      <header className="z-40 flex shrink-0 items-center justify-between gap-3 border-b border-student-line bg-student-surface px-4 py-3 md:hidden">
        <Link href="/dss/dashboard" className="flex min-h-[48px] min-w-0 items-center gap-2">
          <DSSLogo variant="icon" size="sm" alt="Digital Sales School" />
          <span className="truncate text-base font-bold text-student-navy">Digital Sales School</span>
        </Link>
        <button type="button" onClick={() => setMenuOpen(!menuOpen)} aria-expanded={menuOpen}
          className="flex min-h-[48px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-student-line px-3 font-semibold text-student-navy">
          {menuOpen ? <X size={20} /> : <Menu size={20} />} Menu
        </button>
      </header>

      {menuOpen && (
        <button type="button" aria-label="Close menu" onClick={() => setMenuOpen(false)}
          data-dss-no-press className="fixed inset-0 z-40 bg-student-navy/40 md:hidden" />
      )}

      <aside className={`fixed inset-y-0 left-0 z-50 flex h-full w-[280px] shrink-0 flex-col overflow-y-auto border-r border-student-line bg-student-surface transition-transform duration-200 md:static md:translate-x-0 ${menuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex items-center justify-between p-5 pb-3">
          <Link href="/dss/dashboard" onClick={() => setMenuOpen(false)} aria-label="Digital Sales School home">
            <DSSLogo variant="full" size="md" alt="Digital Sales School" />
          </Link>
          <button type="button" onClick={() => setMenuOpen(false)} aria-label="Close menu"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-student-muted hover:bg-student-raised md:hidden">
            <X size={20} />
          </button>
        </div>
        <div className="px-4 pb-4">
          <div className="flex items-center gap-3 rounded-xl bg-student-raised p-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-student-navy font-bold text-white">
              {(user.name || 'Student').substring(0, 2).toUpperCase()}
            </span>
            <span className="min-w-0">
              <span className="block truncate font-bold text-student-navy">{user.name || 'Student'}</span>
              <span className="block text-sm text-student-muted">DSS student</span>
            </span>
          </div>
        </div>
        <nav aria-label="Student menu" className="flex flex-1 flex-col gap-1 px-3 pb-4">
          {mainLinks.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setMenuOpen(false)} className={linkClass(l.href)}>
              <l.icon size={20} className={isActive(l.href) ? 'text-student-blue' : 'text-student-muted'} />
              {l.label}
            </Link>
          ))}
          <p className="px-4 pb-1 pt-5 text-sm font-bold uppercase tracking-wide text-student-muted">More</p>
          {moreLinks.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setMenuOpen(false)} className={linkClass(l.href)}>
              <l.icon size={20} className={isActive(l.href) ? 'text-student-blue' : 'text-student-muted'} />
              {l.label}
            </Link>
          ))}
          {businessMembership && (
            <Link href="/today" onClick={() => setMenuOpen(false)}
              className="mt-5 flex min-h-[52px] items-center gap-3 rounded-xl border border-student-line px-4 py-3 text-sm font-semibold text-student-navy hover:bg-student-raised">
              Switch to {businessMembership.organization.name}
            </Link>
          )}
        </nav>
      </aside>

      <main className="relative min-w-0 flex-1 overflow-y-auto">{children}</main>

      <Link href="/dss/ask" aria-label="Ask for help"
        style={{ bottom: 'calc(1rem + env(safe-area-inset-bottom))' }}
        className="fixed right-4 z-30 inline-flex min-h-[52px] items-center gap-2 rounded-full bg-student-navy px-5 py-3 font-bold text-white shadow-lg hover:bg-student-blue sm:right-6">
        <LifeBuoy size={20} /> Ask for help
      </Link>
    </div>
  );
}
