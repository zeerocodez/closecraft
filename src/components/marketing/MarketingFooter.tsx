import Link from 'next/link';
import { Download } from 'lucide-react';
import Logo from '@/components/ui/Logo';

/**
 * Shared marketing footer (Phase M-1) — extracted from the homepage so
 * every marketing page carries the same footer. The Services columns
 * list the real catalogue with correct labels: Ads Management links to
 * /services/ads-management (it previously pointed the "Meta Ads
 * Management" label at /services/lead-generation), Lead Generation is
 * labelled as itself, and the introductory services (AI flyers, AI UGC
 * video, landing pages, VSLs) are linked for the first time.
 *
 * LIO light-theme redesign (Dec 2026): themed through the mk tokens —
 * light by default, dark behind the header toggle — and the logo swaps
 * by CSS off data-mkt-theme (see globals.css).
 */
export default function MarketingFooter() {
  const linkClass = 'min-h-[48px] inline-flex items-center hover:text-mk-ink transition-colors';

  return (
    <footer className="bg-mk-surface border-t border-mk-line py-16 text-xs text-mk-muted">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="grid grid-cols-2 md:grid-cols-6 gap-8">
          {/* Brand Col */}
          <div className="col-span-2 space-y-4">
            <Link href="/" className="min-h-[48px] inline-flex items-center" aria-label="CloseCraft HQ">
              <span className="mkt-logo-for-light">
                <Logo variant="full" size="md" alt="CloseCraft HQ" theme="dark" />
              </span>
              <span className="mkt-logo-for-dark">
                <Logo variant="full" size="md" alt="CloseCraft HQ" />
              </span>
            </Link>
            <p className="text-xs text-mk-muted max-w-sm leading-relaxed">
              CloseCraft HQ is the AI revenue operations, lead recovery, and fulfilment platform connecting customer acquisition with accountable sales conversion.
            </p>
            <p className="text-xs text-mk-faint">
              CloseCraft HQ is a revenue operations platform for businesses. It is not affiliated with CloseCraft App.
            </p>
            <p className="text-xs text-mk-faint">
              Zeerocodes Automation Limited. RC 8181339.
            </p>
            <div className="pt-1">
              <a
                href="https://wa.me/2349026365853"
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[48px] inline-flex items-center gap-2 text-xs font-semibold text-mk-accent hover:underline"
              >
                <span>Official WhatsApp Support: +234 902 636 5853</span>
              </a>
            </div>
          </div>

          {/* Col 1: Platform & Products */}
          <div className="space-y-3">
            <h4 className="font-bold text-mk-ink text-xs uppercase tracking-wider">Products</h4>
            <ul className="space-y-0">
              <li><Link href="/demo" className="min-h-[48px] text-mk-accent font-bold hover:underline flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />Live Demonstration</Link></li>
              <li><Link href="/platform" className={linkClass}>CloseCraft Workspace</Link></li>
              <li><Link href="/revenue-engine" className={linkClass}>Revenue Engine</Link></li>
              <li><Link href="/dss" className="min-h-[48px] inline-flex items-center text-mk-accent font-semibold hover:underline">Digital Sales School</Link></li>
              <li><Link href="/pricing" className={linkClass}>Software Pricing</Link></li>
              <li><a href="/guides/CloseCraft-From-Enquiry-To-Customer-Guide.pdf" download="CloseCraft-From-Enquiry-To-Customer-Guide.pdf" className="min-h-[48px] text-mk-accent font-semibold hover:underline flex items-center gap-1.5"><Download size={13} />Free User Guide (22p PDF)</a></li>
              <li><Link href="/#how-it-works" className={linkClass}>How It Works</Link></li>
            </ul>
          </div>

          {/* Col 2: Growth Services */}
          <div className="space-y-3">
            <h4 className="font-bold text-mk-ink text-xs uppercase tracking-wider">Growth Services</h4>
            <ul className="space-y-0">
              <li><Link href="/services" className={linkClass}>Services Catalogue</Link></li>
              <li><Link href="/services/ads-management" className={linkClass}>Ads Management</Link></li>
              <li><Link href="/services/lead-generation" className={linkClass}>Lead Generation</Link></li>
              <li><Link href="/services/ai-flyers" className={linkClass}>AI Flyers</Link></li>
              <li><Link href="/services/ai-video" className={linkClass}>AI UGC Video</Link></li>
              <li><Link href="/services/landing-pages" className={linkClass}>Landing Pages</Link></li>
              <li><Link href="/services/vsl-design" className={linkClass}>VSL Design</Link></li>
            </ul>
          </div>

          {/* Col 3: Sales Services */}
          <div className="space-y-3">
            <h4 className="font-bold text-mk-ink text-xs uppercase tracking-wider">Sales Services</h4>
            <ul className="space-y-0">
              <li><Link href="/services/appointment-setting" className={linkClass}>Setter Training & System</Link></li>
              <li><Link href="/services/sales-closing" className={linkClass}>Closing Coaching</Link></li>
              <li><Link href="/services/sales-training" className={linkClass}>DSS Team Sprint</Link></li>
              <li><Link href="/services/sales-outsourcing" className={linkClass}>Sales Team System</Link></li>
              <li><Link href="/services/lead-management" className={linkClass}>Lead Management</Link></li>
            </ul>
          </div>

          {/* Col 4: Company & Legal */}
          <div className="space-y-3">
            <h4 className="font-bold text-mk-ink text-xs uppercase tracking-wider">Company &amp; Legal</h4>
            <ul className="space-y-0">
              <li><Link href="/about" className={linkClass}>About Us</Link></li>
              <li><Link href="/contact" className={linkClass}>Contact</Link></li>
              <li><Link href="/blog" className={linkClass}>Blog &amp; Insights</Link></li>
              <li><Link href="/terms" className={linkClass}>Terms of Service</Link></li>
              <li><Link href="/privacy" className={linkClass}>Privacy Policy</Link></li>
              <li><Link href="/refund-policy" className={linkClass}>Refund Policy</Link></li>
            </ul>
          </div>
        </div>

        <div className="pt-8 border-t border-mk-line flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-mk-faint">
          <p>&copy; {new Date().getFullYear()} CloseCraft HQ (Zeerocodes Automation Limited). All rights reserved.</p>
          <div className="flex items-center gap-4">
            <Link href="/cookies" className={linkClass}>Cookie Settings</Link>
            <span>&bull;</span>
            <Link href="/terms" className={linkClass}>Terms</Link>
            <span>&bull;</span>
            <Link href="/privacy" className={linkClass}>Privacy</Link>
            <span>&bull;</span>
            <Link href="/login" className={linkClass}>Sign In</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
