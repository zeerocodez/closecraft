'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import DSSLogo from '@/components/ui/DSSLogo';

const SECTION_LINKS = [
  { href: '/dss#curriculum', label: 'Curriculum' },
  { href: '/dss#sprint-facts', label: 'Sprint Facts' },
  { href: '/dss/masterclass', label: 'Free Masterclass' },
  { href: '/dss#faq', label: 'FAQ' },
];

// Phase 5 (Platform Upgrade Plan §3): the Phase 0 DSS landing header/footer
// pattern, extracted into shared components. The DSS public remainder pages
// (apply, clinic, register, verify, affiliate, /services/dss) previously each
// carried their own header copy — or none — and now render this one header.
export default function DSSPublicHeader() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="dss-public sticky top-0 z-50 border-b border-white/5 bg-dss-ink/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link href="/dss" aria-label="Digital Sales School — home" className="flex shrink-0 items-center">
          <span className="hidden sm:block">
            <DSSLogo variant="full" size="lg" priority />
          </span>
          <span className="sm:hidden">
            <DSSLogo variant="icon" size="lg" priority />
          </span>
        </Link>

        <nav className="hidden items-center gap-7 text-sm text-slate-200 lg:flex" aria-label="DSS sections">
          {SECTION_LINKS.map((link) => (
            <Link key={link.href} href={link.href} className="transition-colors hover:text-white">
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <Link
            href="/login"
            className="hidden min-h-[44px] items-center rounded-xl px-3 py-2 text-sm font-semibold text-slate-100 transition-colors hover:bg-white/10 hover:text-white md:inline-flex"
          >
            Student Login
          </Link>
          <Link
            href="/dss#apply"
            className="hidden min-h-[44px] items-center rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white shadow-lg transition-colors hover:bg-emerald-400 hover:text-emerald-950 sm:inline-flex"
          >
            Apply for the Sprint
          </Link>
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-100 transition-colors hover:bg-white/10 lg:hidden"
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="border-t border-white/5 bg-dss-ink px-4 pb-4 pt-2 lg:hidden">
          <nav className="flex flex-col" aria-label="DSS sections mobile">
            {SECTION_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className="flex min-h-[48px] items-center border-b border-white/5 text-sm font-medium text-slate-100"
              >
                {link.label}
              </Link>
            ))}
            <Link
              href="/login"
              onClick={() => setMenuOpen(false)}
              className="flex min-h-[48px] items-center border-b border-white/5 text-sm font-medium text-slate-100"
            >
              Student Login
            </Link>
            <Link
              href="/dss#apply"
              onClick={() => setMenuOpen(false)}
              className="mt-3 inline-flex min-h-[48px] items-center justify-center rounded-xl bg-primary px-4 text-sm font-bold text-white"
            >
              Apply for the Sprint
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
