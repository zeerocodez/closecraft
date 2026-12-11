import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { requireDssAdmin } from '@/lib/dss/admin-guard';
import { db } from '@/lib/db';
import DSSLogo from '@/components/ui/DSSLogo';
import DSSAdminNav from './DSSAdminNav';
import { getAdminNavBadges, type AdminNavBadges, type NavBadgesDb } from '@/lib/dss/admin-nav-badges';

/**
 * DSS admin surfaces are operator-only. Keep them out of search indexes
 * (the public DSS landing and marketing pages live outside /dss/admin).
 */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

// DSS admin shell (11 Dec 2026): mobile-first, almost-clear light theme
// with colour as the highlight (Emmanuel: "add colour cards", "make the
// admin dashboard mobile first"). The .dss-admin scope in globals.css
// remaps the dark tokens to light values and defines the student-*
// variables the overview cards use — outside that scope they were
// undefined and card numbers rendered near-white on white.
export default async function DSSAdminLayout({ children }: { children: ReactNode }) {
  const session = await auth();
  // SECURITY (11 Dec 2026): the admin shell itself is the gate. Before
  // this, the layout checked nothing and admin pages checked sign-in
  // only — any signed-in student could render applicant, student and
  // email data. Only OWNER/ADMIN members of the session organisation
  // (or a platform SUPER_ADMIN) may render anything under /dss/admin;
  // the same guard the admin write APIs already used.
  if (!session?.user) redirect('/login');
  const admin = await requireDssAdmin();
  if (!admin) redirect('/dss/dashboard');
  // Nav badges (new applications / reports / overdue feedback). Every
  // count is failure-isolated in getAdminNavBadges — a missing table
  // hides its badge, it never crashes the admin shell.
  let badges: AdminNavBadges | undefined;
  const organizationId = (session as any)?.organizationId as string | undefined;
  if (session?.user && organizationId) {
    badges = await getAdminNavBadges(db as unknown as NavBadgesDb, organizationId).catch(
      () => undefined,
    );
  }
  const displayName = session?.user?.name || session?.user?.email || 'Admin';
  const initials =
    displayName
      .split(' ')
      .map((part) => part[0])
      .filter(Boolean)
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'A';

  return (
    <div className="dss-admin flex min-h-screen flex-col bg-canvas font-sans text-student-body antialiased">
      <header className="sticky top-0 z-40 border-b border-student-line bg-white/95 backdrop-blur-md">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex min-h-[56px] items-center justify-between gap-3 py-2">
            <div className="flex min-w-0 items-center gap-3">
              <DSSLogo variant="full" size="md" theme="dark" />
              <span className="hidden border-l border-student-line pl-3 text-xs font-bold uppercase tracking-widest text-student-navy sm:inline">
                Faculty Portal
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
              <Link
                href="/dss"
                className="inline-flex min-h-[44px] items-center rounded-full px-3 text-sm font-semibold text-on-surface-variant transition-colors hover:bg-student-blue-soft hover:text-student-navy"
              >
                View Site
              </Link>
              <Link
                href="/dashboard"
                className="hidden min-h-[44px] items-center rounded-full px-3 text-sm font-semibold text-on-surface-variant transition-colors hover:bg-student-blue-soft hover:text-student-navy md:inline-flex"
              >
                Dashboard
              </Link>
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-student-navy to-student-blue text-xs font-bold text-white shadow-sm"
                title={displayName}
              >
                {initials}
              </div>
            </div>
          </div>
          <DSSAdminNav badges={badges} />
        </div>
      </header>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
