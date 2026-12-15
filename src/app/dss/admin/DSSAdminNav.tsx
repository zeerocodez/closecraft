'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Award,
  BookOpen,
  Briefcase,
  ClipboardCheck,
  FolderOpen,
  GraduationCap,
  Inbox,
  LayoutDashboard,
  LifeBuoy,
  Mail,
  Menu,
  Tag,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { AdminNavBadges } from '@/lib/dss/admin-nav-badges';
import { totalNavBadge } from '@/lib/dss/admin-nav-badges';

type NavItem = {
  href: string;
  label: string;
  hint: string;
  icon: LucideIcon;
  badgeKey?: keyof AdminNavBadges;
  badgeLabel?: string;
};

/**
 * Every admin section, plainly named. Applications sits second — new
 * students must be findable in one tap (Emmanuel, 11 Dec 2026:
 * "Put the tabs in a hamburger etc. I can't find the new student").
 */
const NAV_ITEMS: NavItem[] = [
  { href: '/dss/admin', label: 'Overview', hint: 'The school at a glance', icon: LayoutDashboard },
  {
    href: '/dss/admin/applications',
    label: 'Applications',
    hint: 'New students waiting for you',
    icon: Inbox,
    badgeKey: 'applications',
    badgeLabel: 'new waiting',
  },
  { href: '/dss/admin/students', label: 'Students', hint: 'Enrolled students and progress', icon: Users },
  {
    href: '/dss/admin/claims',
    label: 'Claims',
    hint: 'Nestuge/Selar buyers to verify',
    icon: ClipboardCheck,
    badgeKey: 'pendingClaims',
    badgeLabel: 'claims waiting',
  },
  {
    href: '/dss/admin/cohorts',
    label: 'Cohorts',
    hint: 'Classes, pods and coach feedback',
    icon: GraduationCap,
    badgeKey: 'overdueFeedback',
    badgeLabel: 'feedback overdue',
  },
  { href: '/dss/admin/courses', label: 'Courses', hint: 'Course builder', icon: BookOpen },
  { href: '/dss/admin/assessments', label: 'Assessments', hint: 'Grades waiting for your decision', icon: ClipboardCheck },
  { href: '/dss/admin/placement', label: 'Placement', hint: 'Graduates into paid practice', icon: Briefcase },
  { href: '/dss/admin/certificates', label: 'Certificates', hint: 'Issued, revoke, reissue', icon: Award },
  {
    href: '/dss/admin/help-room',
    label: 'Help Room',
    hint: 'Student questions and reports',
    icon: LifeBuoy,
    badgeKey: 'helpRoomReports',
    badgeLabel: 'reports open',
  },
  { href: '/dss/admin/resources', label: 'Resources', hint: 'Files for students', icon: FolderOpen },
  { href: '/dss/admin/roleplays', label: 'AI Scenarios', hint: 'Practice buyer scenarios', icon: Award },
  { href: '/dss/admin/money', label: 'Money', hint: 'Tagged split: DSS vs CloseCraft', icon: Wallet },
  { href: '/dss/admin/campaigns', label: 'Pricing', hint: 'What checkout charges', icon: Tag },
  { href: '/dss/admin/emails', label: 'Email Previews', hint: 'Every email the school sends', icon: Mail },
];

function Badge({ count, label }: { count: number; label?: string }) {
  return (
    <span
      className="inline-flex min-h-[24px] min-w-[24px] shrink-0 items-center justify-center rounded-full bg-admin-outcomes-bright px-1.5 text-xs font-extrabold text-white"
      aria-label={label ? `${count} ${label}` : `${count} waiting`}
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}

/**
 * Mobile-first admin nav (11 Dec 2026, Emmanuel: "Put the tabs in a
 * hamburger"). On phones: one bar naming the current section, a 48px
 * menu button (with the total waiting count), and a plain list of
 * every section with icons and action badges. It closes on select,
 * on Escape, and on backdrop tap. Desktop keeps the chip row.
 */
export default function DSSAdminNav({ badges }: { badges?: AdminNavBadges }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const isActive = (item: NavItem) =>
    item.href === '/dss/admin' ? pathname === '/dss/admin' : pathname?.startsWith(item.href);
  const current = NAV_ITEMS.find(isActive) || NAV_ITEMS[0];
  const total = badges ? totalNavBadge(badges) : 0;

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const badgeFor = (item: NavItem): number => {
    if (!badges || !item.badgeKey) return 0;
    const value = badges[item.badgeKey];
    return typeof value === 'number' && value > 0 ? value : 0;
  };

  return (
    <>
      {/* Phone: current section + hamburger */}
      <div className="relative pb-3 md:hidden">
        <div className="flex items-center gap-2">
          <span className="flex min-h-[48px] min-w-0 flex-1 items-center gap-2.5 rounded-2xl bg-student-raised px-4">
            <current.icon size={20} className="shrink-0 text-student-navy" aria-hidden />
            <span className="min-w-0">
              <span className="block truncate text-sm font-extrabold text-student-navy">
                {current.label}
              </span>
              <span className="block truncate text-xs text-slate-600">{current.hint}</span>
            </span>
          </span>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls="dss-admin-menu"
            aria-label={open ? 'Close admin menu' : `Open admin menu${total > 0 ? `, ${total} waiting for you` : ''}`}
            className="relative inline-flex min-h-[48px] shrink-0 items-center gap-2 rounded-2xl bg-gradient-to-r from-student-navy to-student-blue px-4 text-sm font-bold text-white shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-student-blue"
          >
            {open ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
            Menu
            {total > 0 && (
              <span className="absolute -right-1.5 -top-1.5">
                <Badge count={total} label="waiting for you" />
              </span>
            )}
          </button>
        </div>

        {open && (
          <>
            <button
              type="button"
              aria-label="Close admin menu"
              onClick={() => setOpen(false)}
              data-dss-no-press className="fixed inset-0 z-30 cursor-default bg-student-navy/30"
            />
            <nav
              id="dss-admin-menu"
              aria-label="DSS admin sections"
              className="absolute inset-x-0 top-full z-40 mt-1 max-h-[70vh] overflow-y-auto rounded-3xl border border-student-line bg-white p-2 shadow-xl"
            >
              {NAV_ITEMS.map((item) => {
                const active = isActive(item);
                const count = badgeFor(item);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-[56px] items-center gap-3 rounded-2xl px-3 py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-student-blue ${
                      active
                        ? 'bg-gradient-to-r from-student-navy to-student-blue text-white'
                        : 'text-student-navy hover:bg-student-blue-soft'
                    }`}
                  >
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                        active ? 'bg-white/20 text-white' : 'bg-student-raised text-student-navy'
                      }`}
                    >
                      <item.icon size={20} aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-base font-bold">{item.label}</span>
                      <span className={`block truncate text-xs ${active ? 'text-white/85' : 'text-slate-600'}`}>
                        {item.hint}
                      </span>
                    </span>
                    {count > 0 && <Badge count={count} label={item.badgeLabel} />}
                  </Link>
                );
              })}
            </nav>
          </>
        )}
      </div>

      {/* Desktop: chip row, same sections and badges */}
      <nav
        className="hidden flex-wrap items-center gap-2 pb-3 md:flex"
        aria-label="DSS admin sections"
      >
        {NAV_ITEMS.map((item) => {
          const active = isActive(item);
          const count = badgeFor(item);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={`inline-flex min-h-[48px] shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-student-blue ${
                active
                  ? 'bg-gradient-to-r from-student-navy to-student-blue font-bold text-white shadow-sm'
                  : 'bg-student-raised font-semibold text-student-navy hover:bg-student-blue-soft'
              }`}
            >
              <item.icon size={16} aria-hidden />
              {item.label}
              {count > 0 && <Badge count={count} label={item.badgeLabel} />}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
