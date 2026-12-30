'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronRight, Menu, X } from 'lucide-react';
import Logo from '@/components/ui/Logo';
import ThemeToggle from '@/components/marketing/ThemeToggle';

/**
 * Shared marketing header (Phase M-1 extraction, completed by Platform
 * Upgrade Phase 3) — every marketing route carries this same header.
 * Phase 3 finished the cross-page work M-1 deferred: the desktop nav is
 * route links (Platform, Services, Pricing, About Us, Live Demo, DSS
 * Academy), the duplicate Live Demo pill is gone, homepage-only section
 * anchors (#how-it-works / #solutions / #services-catalogue) no longer
 * appear in the global header, and Sign In is visible at every width.
 * Homepage-specific behaviour is still injected: the Services
 * dropdown's enquiry items and the mobile drawer's diagnostic CTA open
 * the homepage's modals when the callbacks are provided, and fall back
 * to plain links elsewhere.
 *
 * LIO light-theme redesign (Dec 2026): the header is themed through the
 * mk tokens — light by default, dark behind the ThemeToggle — and the
 * logo swaps by CSS off data-mkt-theme (see globals.css), so the right
 * logo shows in both themes without waiting for hydration.
 */
interface MarketingHeaderProps {
  onServiceEnquiry?: (service: string) => void;
  onOpenAudit?: () => void;
}

export default function MarketingHeader({ onServiceEnquiry, onOpenAudit }: MarketingHeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const closeMenu = () => setMobileMenuOpen(false);

  const enquiryItemClass =
    'w-full min-h-[48px] text-left p-2.5 rounded-xl hover:bg-mkt-raised transition-colors group/item cursor-pointer block';
  const renderEnquiryItem = (service: string, label: string, blurb: string) =>
    onServiceEnquiry ? (
      <button type="button" onClick={() => onServiceEnquiry(service)} className={enquiryItemClass}>
        <p className="text-xs font-bold text-mk-ink group-hover/item:text-mk-accent">{label}</p>
        <p className="text-xs text-mk-muted">{blurb}</p>
      </button>
    ) : (
      <Link href="/contact" className={enquiryItemClass}>
        <p className="text-xs font-bold text-mk-ink group-hover/item:text-mk-accent">{label}</p>
        <p className="text-xs text-mk-muted">{blurb}</p>
      </Link>
    );

  const navLinkClass = 'min-h-[48px] inline-flex items-center px-3 py-1.5 text-sm font-medium text-mk-muted hover:text-mk-ink transition-colors';

  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-mk-surface/85 backdrop-blur-xl border-b border-mk-line">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
        <div className="flex items-center gap-8">
          <Link href="/" className="min-h-[48px] inline-flex items-center group transition-opacity hover:opacity-90" aria-label="CloseCraft HQ Home">
            <span className="mkt-logo-for-light">
              <Logo variant="full" size="md" priority alt="CloseCraft HQ" theme="dark" />
            </span>
            <span className="mkt-logo-for-dark">
              <Logo variant="full" size="md" priority alt="CloseCraft HQ" />
            </span>
          </Link>

          <nav className="hidden lg:flex items-center gap-1">
            <Link href="/platform" className={navLinkClass}>
              Platform
            </Link>

            {/* Services Dropdown */}
            <div className="relative group">
              <Link
                href="/services"
                className="min-h-[48px] px-3 py-1.5 text-sm font-medium text-mk-muted hover:text-mk-ink transition-colors inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Services</span>
                <ChevronDown size={14} className="group-hover:rotate-180 transition-transform text-mk-faint" />
              </Link>
              <div className="absolute top-full left-0 mt-2 w-64 p-2 rounded-2xl bg-mkt-panel border border-mk-line shadow-2xl opacity-0 translate-y-2 pointer-events-none group-hover:opacity-100 group-hover:translate-y-0 group-hover:pointer-events-auto transition-all duration-150 z-50">
                <Link
                  href="/services"
                  className="block min-h-[48px] p-2.5 rounded-xl hover:bg-mkt-raised transition-colors group/item"
                >
                  <p className="text-xs font-bold text-mk-ink group-hover/item:text-mk-accent">Growth Services</p>
                  <p className="text-xs text-mk-muted">Ads, AI Video, Flyers, Landing Pages &amp; VSLs</p>
                </Link>
                {renderEnquiryItem('Team training', 'DSS Team Sprint', 'Train your in-house setters and closers')}
                {renderEnquiryItem('Ads + follow-up pilot', 'Ads + Follow-Up Pilot', 'From ₦250,000 + ad spend; we coach your closers')}
                {renderEnquiryItem('Lead Leak Audit', 'Lead Leak Audit', '₦50,000, credited within 30 days')}
              </div>
            </div>

            <Link href="/pricing" className={navLinkClass}>
              Pricing
            </Link>
            <Link href="/about" className={navLinkClass}>
              About Us
            </Link>
            <Link href="/demo" className="min-h-[48px] px-3 py-1.5 text-sm font-semibold text-mk-accent hover:text-mk-accent-strong transition-colors flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>Live Demo</span>
            </Link>
            <Link href="/dss" className="min-h-[48px] px-3 py-1.5 text-sm font-semibold text-mk-accent hover:underline transition-colors flex items-center gap-1">
              <span>DSS Academy</span>
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3">
          <ThemeToggle />

          <Link
            href="/login"
            className="min-h-[48px] inline-flex items-center px-3.5 py-2 text-sm font-medium text-mk-muted hover:text-mk-ink transition-colors"
          >
            Sign In
          </Link>

          <Link
            href="/signup"
            className="hidden sm:inline-flex min-h-[48px] items-center justify-center px-4 sm:px-5 py-2.5 rounded-xl bg-mk-accent hover:bg-mk-accent-strong text-mk-on-accent text-xs sm:text-sm font-bold shadow-lg shadow-mk-accent/20 transition-all active:scale-95"
          >
            START FREE TRIAL
          </Link>

          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden min-w-[48px] min-h-[48px] inline-flex items-center justify-center text-mk-ink hover:bg-mk-raised rounded-lg transition-colors ml-1 cursor-pointer"
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-mkt-drawer border-b border-mk-line px-6 py-5 flex flex-col gap-3 shadow-2xl animate-in slide-in-from-top-2 duration-150">
          <Link onClick={closeMenu} className="px-3 min-h-[48px] flex items-center text-mk-ink hover:bg-mkt-panel rounded-lg text-sm font-medium" href="/platform">
            Platform
          </Link>
          <Link onClick={closeMenu} className="px-3 min-h-[48px] flex items-center text-mk-ink hover:bg-mkt-panel rounded-lg text-sm font-medium" href="/services">
            Services
          </Link>
          <Link onClick={closeMenu} className="px-3 min-h-[48px] flex items-center text-mk-ink hover:bg-mkt-panel rounded-lg text-sm font-medium" href="/pricing">
            Pricing
          </Link>
          <Link onClick={closeMenu} className="px-3 min-h-[48px] flex items-center text-mk-ink hover:bg-mkt-panel rounded-lg text-sm font-medium" href="/about">
            About Us
          </Link>
          <Link onClick={closeMenu} className="px-3 min-h-[48px] rounded-lg bg-mk-accent-soft text-mk-accent font-bold text-sm flex items-center justify-between border border-mk-accent/30" href="/demo">
            <span className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Live Demo &amp; Evaluation</span>
            </span>
            <ChevronRight size={14} />
          </Link>
          <Link onClick={closeMenu} className="px-3 min-h-[48px] rounded-lg bg-mk-accent-soft text-mk-accent font-bold text-sm flex items-center justify-between border border-mk-accent/30" href="/dss">
            <span>Digital Sales School</span>
            <ChevronRight size={14} />
          </Link>

          <div className="pt-3 border-t border-mk-line flex flex-col gap-2.5">
            <Link onClick={closeMenu} className="px-3 min-h-[48px] flex items-center text-mk-muted hover:text-mk-ink rounded-lg text-sm font-medium" href="/login">
              Sign In
            </Link>
            {onOpenAudit ? (
              <button
                type="button"
                onClick={() => {
                  closeMenu();
                  onOpenAudit();
                }}
                className="w-full min-h-[48px] py-3 px-4 bg-mk-accent hover:bg-mk-accent-strong text-mk-on-accent text-center rounded-xl font-bold text-xs uppercase tracking-wider transition-all active:scale-95"
              >
                LET'S FIX YOUR FOLLOW-UP
              </button>
            ) : (
              <Link
                onClick={closeMenu}
                href="/signup"
                className="w-full min-h-[48px] py-3 px-4 bg-mk-accent hover:bg-mk-accent-strong text-mk-on-accent text-center rounded-xl font-bold text-xs uppercase tracking-wider transition-all active:scale-95"
              >
                START FREE TRIAL
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
