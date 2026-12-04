'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronRight, Download, Menu, X } from 'lucide-react';
import Logo from '@/components/ui/Logo';

/**
 * Shared marketing header (Phase M-1) — extracted from the homepage so
 * every marketing page carries the same navigation. Homepage-specific
 * behaviour is injected: the Services dropdown's enquiry items and the
 * mobile drawer's diagnostic CTA open the homepage's modals when the
 * callbacks are provided, and fall back to plain links elsewhere.
 * Section anchors keep the homepage's original #… form in M-1 (the
 * header's first home is the homepage); cross-page anchor handling is
 * part of the M-2 adoption work.
 */
interface MarketingHeaderProps {
  onServiceEnquiry?: (service: string) => void;
  onOpenAudit?: () => void;
}

export default function MarketingHeader({ onServiceEnquiry, onOpenAudit }: MarketingHeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const closeMenu = () => setMobileMenuOpen(false);

  const enquiryItemClass =
    'w-full text-left p-2.5 rounded-xl hover:bg-mkt-raised transition-colors group/item cursor-pointer block';
  const renderEnquiryItem = (service: string, label: string, blurb: string) =>
    onServiceEnquiry ? (
      <button type="button" onClick={() => onServiceEnquiry(service)} className={enquiryItemClass}>
        <p className="text-xs font-bold text-white group-hover/item:text-brand-teal">{label}</p>
        <p className="text-xs text-zinc-400">{blurb}</p>
      </button>
    ) : (
      <Link href="/contact" className={enquiryItemClass}>
        <p className="text-xs font-bold text-white group-hover/item:text-brand-teal">{label}</p>
        <p className="text-xs text-zinc-400">{blurb}</p>
      </Link>
    );

  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-black/90 backdrop-blur-xl border-b border-mkt-line">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
        <div className="flex items-center gap-8">
          <Link href="/" className="inline-flex items-center group transition-opacity hover:opacity-90" aria-label="CloseCraft HQ Home">
            <Logo variant="full" size="md" priority alt="CloseCraft HQ" />
          </Link>

          <nav className="hidden lg:flex items-center gap-1">
            <Link href="/" className="px-3 py-1.5 text-sm font-medium text-white hover:text-brand-teal transition-colors">
              Home
            </Link>
            <Link href="/demo" className="px-3 py-1.5 text-sm font-semibold text-emerald-400 hover:text-emerald-300 transition-colors flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>Live Demo</span>
            </Link>
            <a href="#how-it-works" className="px-3 py-1.5 text-sm font-medium text-zinc-400 hover:text-white transition-colors">
              How It Works
            </a>
            <a href="#solutions" className="px-3 py-1.5 text-sm font-medium text-zinc-400 hover:text-white transition-colors">
              Solutions
            </a>

            {/* Services Dropdown */}
            <div className="relative group">
              <a
                href="#services"
                className="px-3 py-1.5 text-sm font-medium text-zinc-400 hover:text-white transition-colors inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Services</span>
                <ChevronDown size={14} className="group-hover:rotate-180 transition-transform text-zinc-500" />
              </a>
              <div className="absolute top-full left-0 mt-2 w-64 p-2 rounded-2xl bg-mkt-panel border border-mkt-line shadow-2xl opacity-0 translate-y-2 pointer-events-none group-hover:opacity-100 group-hover:translate-y-0 group-hover:pointer-events-auto transition-all duration-150 z-50">
                <a
                  href="#services-catalogue"
                  className="block p-2.5 rounded-xl hover:bg-mkt-raised transition-colors group/item"
                >
                  <p className="text-xs font-bold text-white group-hover/item:text-brand-teal">Growth Services</p>
                  <p className="text-xs text-zinc-400">Ads, AI Video, Flyers, Landing Pages &amp; VSLs</p>
                </a>
                {renderEnquiryItem('Team training', 'Team Training', 'Train your team to follow up consistently')}
                {renderEnquiryItem('Managed sales', 'Managed Sales', 'Dedicated closing and follow-up support')}
                {renderEnquiryItem('External closer', 'External Sales Professionals', 'External setters and closers for your leads')}
              </div>
            </div>

            <Link href="/dss" className="px-3 py-1.5 text-sm font-semibold text-brand-teal hover:underline transition-colors flex items-center gap-1">
              <span>DSS Academy</span>
            </Link>
            <a
              href="/guides/CloseCraft-From-Enquiry-To-Customer-Guide.pdf"
              download="CloseCraft-From-Enquiry-To-Customer-Guide.pdf"
              className="px-3 py-1.5 text-sm font-medium text-zinc-400 hover:text-brand-teal transition-colors flex items-center gap-1.5"
              title="Download Free 22-Page User Guide (PDF)"
            >
              <Download size={14} className="text-brand-teal" />
              <span>User Guide</span>
            </a>
            <Link href="/about" className="px-3 py-1.5 text-sm font-medium text-zinc-400 hover:text-white transition-colors">
              About
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3">
          <Link
            href="/demo"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-accent-lime/15 hover:bg-accent-lime/25 text-accent-lime border border-accent-lime/30 text-xs sm:text-sm font-bold transition-all shadow-sm hover:border-accent-lime"
            title="Interactive AI Startup Challenge Demonstration Workspace"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-accent-lime animate-pulse" />
            <span>Live Demo</span>
          </Link>

          <Link
            href="/login"
            className="hidden sm:inline-flex items-center px-3.5 py-2 text-sm font-medium text-zinc-400 hover:text-white transition-colors"
          >
            Sign In
          </Link>

          <Link
            href="/signup"
            className="hidden sm:inline-flex items-center justify-center px-4 sm:px-5 py-2.5 rounded-xl bg-accent-lime hover:bg-accent-lime-soft text-deep-ink text-xs sm:text-sm font-extrabold shadow-lg shadow-accent-lime/20 transition-all active:scale-95"
          >
            START FREE TRIAL
          </Link>

          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden min-w-[48px] min-h-[48px] inline-flex items-center justify-center text-white hover:bg-white/10 rounded-lg transition-colors ml-1 cursor-pointer"
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-mkt-drawer border-b border-mkt-line px-6 py-5 flex flex-col gap-3 shadow-2xl animate-in slide-in-from-top-2 duration-150">
          <Link onClick={closeMenu} className="px-3 min-h-[48px] flex items-center text-white hover:bg-mkt-panel rounded-lg text-sm font-medium" href="/">
            Home
          </Link>
          <Link onClick={closeMenu} className="px-3 min-h-[48px] rounded-lg bg-emerald-500/15 text-emerald-400 font-bold text-sm flex items-center justify-between border border-emerald-500/30" href="/demo">
            <span className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Live Demo &amp; Evaluation</span>
            </span>
            <ChevronRight size={14} />
          </Link>
          <a onClick={closeMenu} className="px-3 min-h-[48px] flex items-center text-white hover:bg-mkt-panel rounded-lg text-sm font-medium" href="#how-it-works">
            How It Works
          </a>
          <a onClick={closeMenu} className="px-3 min-h-[48px] flex items-center text-white hover:bg-mkt-panel rounded-lg text-sm font-medium" href="#solutions">
            Solutions
          </a>
          <a onClick={closeMenu} className="px-3 min-h-[48px] flex items-center text-white hover:bg-mkt-panel rounded-lg text-sm font-medium" href="#services-catalogue">
            Professional Services
          </a>
          <Link onClick={closeMenu} className="px-3 min-h-[48px] rounded-lg bg-accent-deep/15 text-brand-teal font-bold text-sm flex items-center justify-between border border-accent-deep/30" href="/dss">
            <span>Digital Sales School</span>
            <ChevronRight size={14} />
          </Link>
          <a
            onClick={closeMenu}
            className="px-3 min-h-[48px] text-brand-teal hover:bg-mkt-panel rounded-lg text-sm font-medium flex items-center gap-2"
            href="/guides/CloseCraft-From-Enquiry-To-Customer-Guide.pdf"
            download="CloseCraft-From-Enquiry-To-Customer-Guide.pdf"
          >
            <Download size={14} />
            <span>Download User Guide (PDF)</span>
          </a>
          <Link onClick={closeMenu} className="px-3 min-h-[48px] flex items-center text-white hover:bg-mkt-panel rounded-lg text-sm font-medium" href="/about">
            About Us
          </Link>

          <div className="pt-3 border-t border-mkt-line flex flex-col gap-2.5">
            <Link onClick={closeMenu} className="px-3 min-h-[48px] flex items-center text-zinc-400 hover:text-white rounded-lg text-sm font-medium" href="/login">
              Sign In
            </Link>
            {onOpenAudit ? (
              <button
                type="button"
                onClick={() => {
                  closeMenu();
                  onOpenAudit();
                }}
                className="w-full py-3 px-4 bg-accent-lime hover:bg-accent-lime-soft text-deep-ink text-center rounded-xl font-bold text-xs uppercase tracking-wider transition-all active:scale-95"
              >
                LET'S FIX YOUR FOLLOW-UP
              </button>
            ) : (
              <Link
                onClick={closeMenu}
                href="/signup"
                className="w-full py-3 px-4 bg-accent-lime hover:bg-accent-lime-soft text-deep-ink text-center rounded-xl font-bold text-xs uppercase tracking-wider transition-all active:scale-95"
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
