import Link from 'next/link';
import DSSLogo from '@/components/ui/DSSLogo';

// Phase 5: the Phase 0 DSS landing footer, shared by the DSS public pages.
// Copy and link set mirror the landing footer exactly.
export default function DSSPublicFooter() {
  return (
    <footer className="border-t border-white/10 bg-dss-ink py-14 text-xs text-slate-400">
      <div className="mx-auto max-w-7xl space-y-10 px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-6 border-b border-white/10 pb-8 md:flex-row md:items-center">
          <div>
            <div className="mb-2 flex items-center gap-3">
              <DSSLogo variant="full" size="md" />
            </div>
            <p className="text-xs text-slate-300">Practical sales training powered by Closecraft.</p>
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <Link href="/" className="transition-colors hover:text-white">
              Closecraft Home
            </Link>
            <Link href="/login" className="transition-colors hover:text-white">
              Student Login
            </Link>
            <Link href="/dss/affiliate" className="font-medium text-dss-sky transition-colors hover:text-white">
              Affiliate Programme
            </Link>
            <Link href="/dss/help" className="transition-colors hover:text-white">
              Help Centre
            </Link>
            <a href="mailto:dss@closecrafthq.com" className="transition-colors hover:text-white">
              Contact
            </a>
          </div>
        </div>

        <div className="flex flex-col items-center justify-between gap-4 text-[11px] sm:flex-row">
          <div className="flex flex-wrap items-center gap-6">
            <Link href="/terms" className="transition-colors hover:text-white">
              Learner Terms
            </Link>
            <Link href="/privacy" className="transition-colors hover:text-white">
              Privacy Notice
            </Link>
            <Link href="/refund-policy" className="transition-colors hover:text-white">
              Refund Policy
            </Link>
          </div>
          <div>&copy; {new Date().getFullYear()} Zeerocodes Automation Limited. All rights reserved.</div>
        </div>
      </div>
    </footer>
  );
}
