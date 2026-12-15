import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

/**
 * DSS homepage bridge card (13 Dec 2026 density pass).
 *
 * The homepage's job is the software sale; a business owner should not
 * have to scroll a full student-recruitment section (programme detail,
 * four price presentations, earnings figures) to reach SaaS pricing
 * and the closing CTA. This card carries only the bridge: who DSS
 * trains, the published standard, Stage 5 eligibility, the first-cohort
 * scholarship in full/pay/save form, and one link to /dss where the
 * full programme, prices and honest small print live.
 *
 * Palette from the DSS logo: bright #036DFF as the sparing accent,
 * deep navy #0A2E6E primary, neutrals from the homepage mk tokens.
 * No earnings figures, placement rates or guarantees are claimed here.
 */

const DSS_BLUE = '#036DFF';
const DSS_NAVY = '#0A2E6E';
const DSS_NAVY_DEEP = '#06204E';

export default function DssHomepageSection() {
  return (
    <section id="digital-sales-school" className="scroll-mt-20 border-b border-mk-line">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
        <div className="rounded-3xl bg-mk-surface border border-mk-line p-6 sm:p-10 shadow-sm grid grid-cols-1 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-8 items-center">
          <div className="space-y-4 min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.18em]" style={{ color: DSS_BLUE }}>
              Digital Sales School by CloseCraft
            </p>
            <h2 className="font-serif-display text-3xl sm:text-4xl font-semibold tracking-tight text-mk-ink leading-tight">
              Need people who can close? We train them.
            </h2>
            <p className="text-base sm:text-lg text-mk-muted leading-relaxed">
              DSS trains setters and closers against AI buyers, scores them on one
              published rubric (pass mark: 12 of 16), and certifies only those who pass.
              Graduates become eligible for Stage 5 live practice; employer placement is future and conditional only, with no hire guarantee. For businesses, DSS Team Sprint trains your in-house sales team.
            </p>
            <p className="text-sm sm:text-base leading-relaxed text-mk-muted">
              <strong className="text-mk-ink">First-cohort scholarship (locked rate):</strong>{' '}
              Sprint full tuition ₦150,000 · you pay ₦50,000 · you save ₦100,000 — mentor, projects, interview prep included.{' '}
              Both routes full tuition ₦250,000 · you pay ₦75,000 · you save ₦175,000.
            </p>
          </div>
          <div className="flex flex-col gap-3 min-w-0">
            <Link
              href="/dss"
              className="w-full min-h-[52px] px-6 py-4 rounded-xl text-white font-bold text-base inline-flex items-center justify-center gap-2 shadow-lg transition-all active:scale-95 group"
              style={{ background: `linear-gradient(120deg, ${DSS_NAVY_DEEP}, ${DSS_NAVY})` }}
            >
              <span>Explore Digital Sales School</span>
              <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform shrink-0" />
            </Link>
            <Link
              href="/dss/scholarship"
              className="w-full min-h-[48px] px-6 py-3 rounded-xl border border-mk-line font-semibold text-sm inline-flex items-center justify-center text-center transition-colors hover:bg-mk-raised"
              style={{ color: DSS_BLUE }}
            >
              How the scholarship works
            </Link>
            <p className="text-xs leading-relaxed text-mk-faint text-center">
              DSS does not guarantee employment or income. Full programme and prices on the
              DSS page.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
