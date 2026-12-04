import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { auth } from '@/lib/auth';
import DSSLogo from '@/components/ui/DSSLogo';
import DSSAdminNav from './DSSAdminNav';

/**
 * DSS admin surfaces are operator-only. Keep them out of search indexes
 * (the public DSS landing and marketing pages live outside /dss/admin).
 */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

// Phase 5 (Platform Upgrade Plan §3, item T3): the DSS admin header is defined
// once, here. Every admin page previously inlined its own copy of this header
// (five variants, raw hex, serif wordmarks); pages now render only their
// content inside this shell, on the shared Phase 2 design tokens.
export default async function DSSAdminLayout({ children }: { children: ReactNode }) {
  const session = await auth();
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
    <div className="flex min-h-screen flex-col bg-dss-canvas font-sans text-on-surface antialiased">
      <header className="sticky top-0 z-40 border-b border-white/5 bg-canvas/95 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between">
            <div className="flex items-center gap-3">
              <DSSLogo variant="full" size="md" />
              <span className="hidden border-l border-white/10 pl-3 text-xs font-bold uppercase tracking-widest text-on-surface-variant sm:inline">
                Faculty Portal
              </span>
            </div>
            <div className="flex items-center gap-4 sm:gap-6">
              <Link
                href="/dss"
                className="hidden text-sm text-on-surface-variant transition-colors hover:text-white md:inline"
              >
                View Site
              </Link>
              <Link
                href="/dashboard"
                className="hidden text-sm text-on-surface-variant transition-colors hover:text-white md:inline"
              >
                Dashboard
              </Link>
              <div
                className="flex h-9 w-9 items-center justify-center rounded-full border border-brand-teal/30 bg-accent-deep text-xs font-bold text-white"
                title={displayName}
              >
                {initials}
              </div>
            </div>
          </div>
          <DSSAdminNav />
        </div>
      </header>
      {children}
    </div>
  );
}
