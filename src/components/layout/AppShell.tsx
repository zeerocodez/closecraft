'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Sidebar from './Sidebar';
import WorkspaceHeader from './WorkspaceHeader';
import { Icon } from '@/components/ui/Icon';
import { PRIMARY_NAV_ITEMS } from './primaryNav';

export interface AppShellProps {
  children: React.ReactNode;
  user: any;
}

export default function AppShell({ children, user }: AppShellProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const pathname = usePathname() || '';

  // Escape closes the mobile drawer (keyboard parity with the overlay tap).
  useEffect(() => {
    if (!isSidebarOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsSidebarOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isSidebarOpen]);

  useEffect(() => { setPendingHref(null); }, [pathname]);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const userRole = user?.role || 'MEMBER';
  const isExternalPro = userRole === 'EXTERNAL_PROFESSIONAL';

  // Product-Aware Mobile Bottom Navigation (Platform Upgrade Phase 4 —
  // one nav model): the workspace bottom nav renders the SAME five
  // primary destinations with the SAME labels as the sidebar, from the
  // shared PRIMARY_NAV_ITEMS list — the two surfaces cannot drift.
  // The partner view mirrors its own sidebar's labels the same way.
  const getBottomNavItems = () => {
    if (isExternalPro) {
      return [
        { href: '/work', icon: 'ClipboardList', label: 'My Work', exact: true },
        { href: '/rep/growth', icon: 'Briefcase', label: 'Growth Hub', exact: true },
        { href: '/growth/projects', icon: 'Layers', label: 'Projects' },
        { href: '/leads', icon: 'Users', label: 'Enquiries' },
        { href: '/settings', icon: 'Settings', label: 'Settings' },
      ];
    }

    // No DSS branch here (audit Finding 14, 2026-12-06): this shell only
    // mounts under the (saas) layout, which never serves /dss paths, so
    // the divergent DSS bottom nav that used to live here was
    // unreachable. TraineeNavClient is the single trainee nav truth.

    return PRIMARY_NAV_ITEMS;
  };

  const bottomNavItems = getBottomNavItems();
  // Inbox is the primary workspace: it owns the full viewport height.
  // No page padding, no outer scroll — the thread scrolls internally so
  // messages are never hidden behind cards or cut off at the bottom.
  const isInbox = pathname === '/inbox' || pathname.startsWith('/inbox/');

  return (
    <div className="flex h-dvh bg-canvas font-sans text-on-surface antialiased overflow-hidden relative">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-[60] focus:rounded-xl focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-on-primary"
      >
        Skip to main content
      </a>
      {/* Ambient brand glow behind the app chrome */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 hidden md:block">
        <div className="absolute -top-40 left-1/3 h-96 w-[42rem] rounded-full bg-emerald-500/[0.07] blur-3xl" />
        <div className="absolute bottom-0 right-0 h-80 w-[30rem] rounded-full bg-teal-500/[0.05] blur-3xl" />
      </div>
      <Sidebar
        user={user}
        isOpen={isSidebarOpen}
        setIsOpen={setIsSidebarOpen}
        isMobile={isMobile}
      />

      <div className="flex-1 flex flex-col relative w-full h-full bg-transparent overflow-hidden z-10 md:ml-[72px] lg:ml-[248px] transition-all duration-200 ease-out">
        <WorkspaceHeader
          user={user}
          onMenuClick={() => setIsSidebarOpen(true)}
          isMobile={isMobile}
          menuOpen={isSidebarOpen}
        />

        <main
          id="main-content"
          tabIndex={-1}
          className={isInbox
            ? 'flex-1 min-h-0 overflow-hidden w-full pb-[calc(4.5rem+env(safe-area-inset-bottom))] focus:outline-none md:pb-0'
            : 'flex-1 overflow-y-auto w-full pb-24 focus:outline-none md:pb-8'}
        >
          <div className={isInbox ? 'h-full w-full' : 'max-w-[1600px] mx-auto w-full p-4 sm:p-6 md:p-8'}>
            {children}
          </div>
        </main>

        {/* Mobile Bottom Navigation Bar (Visible only on mobile devices < 768px) */}
        <nav
          aria-label="Mobile Navigation Bar"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-surface-container-lowest border-t border-outline-variant/30 px-2 py-2 flex items-center justify-around shadow-2xl pb-safe"
        >
          {bottomNavItems.map((item) => {
            const isActive = item.exact ? pathname === item.href : pathname.startsWith(item.href);
            const isPending = pendingHref === item.href && !isActive;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setPendingHref(item.href)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex flex-col items-center justify-center py-1 px-1 rounded-xl transition-colors duration-75 touch-manipulation active:bg-surface-container-high min-w-[56px] min-h-[48px] select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  isActive || isPending ? 'text-primary font-bold' : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <div
                  className={`p-1 rounded-lg ${
                    isActive || isPending ? 'bg-primary/15' : ''
                  }`}
                >
                  <Icon
                    name={item.icon}
                    size={18}
                    className={isActive ? 'text-primary-fixed' : 'text-on-surface-variant'}
                  />
                </div>
                <span className="text-xs tracking-tight mt-0.5 whitespace-nowrap">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {isMobile && isSidebarOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-40 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setIsSidebarOpen(false)}
          aria-hidden="true"
        />
      )}
    </div>
  );
}
