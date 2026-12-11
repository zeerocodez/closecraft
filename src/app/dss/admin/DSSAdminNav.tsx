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

export default function DSSAdminNav() {
  const pathname = usePathname();

  return (
    <nav className="flex items-center gap-1 sm:gap-2 overflow-x-auto pb-3" aria-label="DSS admin sections">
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
            className={`inline-flex min-h-[48px] items-center whitespace-nowrap rounded-lg px-3 text-sm transition-colors ${
              active
                ? 'border-b-2 border-brand-teal bg-white/5 font-semibold text-white'
                : 'text-on-surface-variant hover:text-white'
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
