'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const NAV_ITEMS = [
  { href: '/dss/admin', label: 'Overview' },
  { href: '/dss/admin/students', label: 'Students' },
  { href: '/dss/admin/cohorts', label: 'Cohorts' },
  { href: '/dss/admin/courses', label: 'Courses' },
  { href: '/dss/admin/assessments', label: 'Assessments' },
  { href: '/dss/admin/placement', label: 'Placement' },
  { href: '/dss/admin/help-room', label: 'Help Room' },
  { href: '/dss/admin/resources', label: 'Resources' },
  { href: '/dss/admin/roleplays', label: 'AI Scenarios' },
  { href: '/dss/admin/campaigns', label: 'Pricing' },
  { href: '/dss/admin/emails', label: 'Email Previews' },
];

/**
 * Mobile-first admin nav (11 Dec 2026): tappable chips in one
 * thumb-scrollable row — 44px targets, active chip filled navy.
 * Desktop expands from the same chips; no cramped desktop tab row.
 */
export default function DSSAdminNav() {
  const pathname = usePathname();

  return (
    <nav
      className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:flex-wrap sm:px-0"
      aria-label="DSS admin sections"
    >
      {NAV_ITEMS.map((item) => {
        const active =
          item.href === '/dss/admin'
            ? pathname === '/dss/admin'
            : pathname?.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={`inline-flex min-h-[48px] shrink-0 items-center whitespace-nowrap rounded-full px-4 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-student-blue ${
              active
                ? 'bg-gradient-to-r from-student-navy to-student-blue font-bold text-white shadow-sm'
                : 'bg-student-raised font-semibold text-student-navy hover:bg-student-blue-soft'
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
