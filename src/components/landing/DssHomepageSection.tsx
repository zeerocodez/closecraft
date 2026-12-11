import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Award, Briefcase, ClipboardCheck, MessagesSquare } from 'lucide-react';

/**
 * DSS homepage section (Dec 2026) — Digital Sales School by CloseCraft.
 *
 * Emmanuel's direction: not wordy, image-led, value understood within
 * 10 seconds. The opening beat carries the whole offer — what it is,
 * who it is for, the money figure, the entry price, one next step —
 * and everything below is depth for the already-interested.
 *
 * Palette is derived from the DSS logo (public/images/dss-logo.png):
 * electric blue #036DFF ("Sales" + hexagon mark) grading to deep navy
 * ~#002060. Mapped EduVistar-style: deep navy #0A2E6E is the primary
 * (buttons, dark band), bright #036DFF the single sparing accent
 * (eyebrow, money figure, highlights), neutrals from the homepage mk
 * tokens so the section sits natively in the LIO light canvas and
 * flips with the visitor's theme. Colour stays near 30% of the
 * section; the canvas does the rest.
 *
 * Copy facts: earnings are typical advertised ranges for remote
 * setter/closer roles (researched Dec 2026), prices are Emmanuel's
 * (Sprint ₦100,000 set 11 Dec 2026). No placement rates, graduate
 * earnings, scarcity or guarantees are claimed; the honest small
 * print closes the section. Photography is credited Pexels stock
 * (public/images/dss/CREDITS.md) — illustrative scenes, not DSS
 * students or graduates, and no copy presents them as such.
 */

const DSS_BLUE = '#036DFF';
const DSS_NAVY = '#0A2E6E';
const DSS_NAVY_DEEP = '#06204E';

const PATH = [
  {
    icon: MessagesSquare,
    title: 'Train',
    line: 'Practise against AI buyers who object like real ones.',
  },
  {
    icon: ClipboardCheck,
    title: 'Get scored',
    line: 'One published 8-criterion rubric. Pass mark: 12 of 16.',
  },
  {
    icon: Award,
    title: 'Get certified',
    line: 'A verifiable certificate — not attendance. Not everyone passes.',
  },
  {
    icon: Briefcase,
    title: 'Get in front of work',
    line: 'Stage 5 live practice and talent-pool eligibility.',
  },
];

const WAYS_IN = [
  {
    name: '4-Week Career Sprint',
    who: 'Already selling? Get fast.',
    price: '₦100,000',
    terms: 'or 2 × ₦50,000',
    points: ['12 workshops, live review clinics', 'AI role-play studio', 'Certification + placement eligibility'],
  },
  {
    name: '8-Week Flagship',
    who: 'Starting from zero? Go complete.',
    // Charged price (11 Dec 2026 audit): checkout charges the
    // founding-cohort ₦130,000 for both routes, not the ₦150,000
    // list tuition — quote what is charged, full/pay/saved shown.
    price: '₦130,000',
    terms: 'both routes, founding cohort · full tuition ₦150,000 · you save ₦20,000 · ₦100,000 per route · instalments available',
    points: ['Foundations → Setter → Closer Core → Closer Professional', 'Stage 5 live practice and placement', 'The full journey, scored at every stage'],
  },
];

export default function DssHomepageSection() {
  return (
    <section id="digital-sales-school" className="scroll-mt-20 border-b border-mk-line">
      {/* ── Opening beat: the whole offer in one screen ─────────────── */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-20 sm:pt-24 pb-16 sm:pb-20 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
        <div className="space-y-6">
          <p
            className="text-xs font-bold uppercase tracking-[0.18em]"
            style={{ color: DSS_BLUE }}
          >
            Digital Sales School by CloseCraft
          </p>
          <h2 className="font-serif-display text-4xl sm:text-5xl font-semibold tracking-tight text-mk-ink leading-[1.08]">
            Every remote sales job wants experience. We give you the experience first.
          </h2>
          <p className="text-lg text-mk-muted leading-relaxed max-w-xl">
            We train setters and closers, score them against a published standard, and
            certify only those who pass.
          </p>

          <div className="flex flex-wrap items-baseline gap-x-8 gap-y-3 pt-1">
            <p>
              <span
                className="block font-serif-display text-3xl sm:text-4xl font-semibold tracking-tight"
                style={{ color: DSS_BLUE }}
              >
                $800–$1,800<span className="text-xl sm:text-2xl">/mo</span>
              </span>
              <span className="text-xs font-semibold uppercase tracking-wide text-mk-faint">
                Typical setter pay once ramped
              </span>
            </p>
            <p>
              <span className="block font-serif-display text-3xl sm:text-4xl font-semibold tracking-tight text-mk-ink">
                From ₦100,000
              </span>
              <span className="text-xs font-semibold uppercase tracking-wide text-mk-faint">
                Instalments available
              </span>
            </p>
          </div>

          <div className="pt-2">
            <Link
              href="/dss/apply"
              className="w-full sm:w-auto px-8 py-4 rounded-xl bg-[#0A2E6E] hover:bg-[#06204E] text-white font-bold text-sm sm:text-base inline-flex items-center justify-center gap-2 shadow-xl shadow-[#0A2E6E]/30 transition-all active:scale-95 group"
            >
              <span>Apply for the January 2027 cohort</span>
              <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
            </Link>
          </div>
          <p className="text-sm leading-relaxed text-mk-muted">
            <strong className="text-mk-ink">First-cohort 50% scholarship:</strong> Sprint full
            tuition ₦100,000 · you pay ₦50,000 · you save ₦50,000. Both routes full tuition
            ₦150,000 · you pay ₦75,000 · you save ₦75,000.{' '}
            <Link href="/dss/scholarship" className="font-semibold underline" style={{ color: DSS_BLUE }}>
              How the scholarship works
            </Link>
          </p>
        </div>

        <div className="relative">
          <div
            aria-hidden="true"
            className="absolute -inset-3 rounded-[2rem] opacity-10"
            style={{ background: `linear-gradient(135deg, ${DSS_BLUE}, ${DSS_NAVY})` }}
          />
          <Image
            src="/images/dss/hero-sales-woman.webp"
            alt="A sales professional wearing a headset, working at her laptop"
            width={1080}
            height={1350}
            sizes="(min-width: 1024px) 520px, 100vw"
            className="relative w-full h-auto aspect-[4/5] object-cover object-top rounded-3xl shadow-2xl"
          />
        </div>
      </div>

      {/* ── The path: four beats, one line each ─────────────────────── */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-16 sm:pb-20 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-12 items-center">
        <Image
          src="/images/dss/practice-notebook.webp"
          alt="A trainee wearing a headset, taking notes during practice"
          width={900}
          height={1350}
          sizes="(min-width: 1024px) 420px, 100vw"
          loading="lazy"
          className="w-full h-auto aspect-[4/5] lg:aspect-[3/4] object-cover object-top rounded-3xl shadow-xl order-2 lg:order-1"
        />
        <div className="space-y-8 order-1 lg:order-2">
          <h3 className="font-serif-display text-3xl sm:text-4xl font-semibold tracking-tight text-mk-ink leading-tight">
            Trained. Scored. Certified. Put in front of paid work.
          </h3>
          <ol className="space-y-6">
            {PATH.map((step, i) => (
              <li key={step.title} className="flex gap-4">
                <span
                  className="w-11 h-11 rounded-2xl inline-flex items-center justify-center shrink-0"
                  style={{ backgroundColor: `${DSS_BLUE}1A`, color: DSS_BLUE }}
                >
                  <step.icon size={20} />
                </span>
                <div>
                  <p className="font-bold text-mk-ink">
                    <span className="font-mono text-sm mr-2" style={{ color: DSS_BLUE }}>
                      0{i + 1}
                    </span>
                    {step.title}
                  </p>
                  <p className="text-sm sm:text-base text-mk-muted leading-relaxed">{step.line}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="text-base sm:text-lg text-mk-muted leading-relaxed">
            Experienced closers earn{' '}
            <strong className="text-mk-ink">10–15% of every deal they close</strong>. That is
            the market you are training for — no promises, just the standard those employers
            hire against.
          </p>
        </div>
      </div>

      {/* ── Two ways in ─────────────────────────────────────────────── */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-20 sm:pb-24">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {WAYS_IN.map((way) => (
            <div
              key={way.name}
              className="rounded-3xl bg-mk-surface border border-mk-line p-7 sm:p-8 space-y-5 shadow-sm"
            >
              <div className="space-y-1.5">
                <h3 className="font-serif-display text-2xl font-semibold text-mk-ink">{way.name}</h3>
                <p className="text-sm sm:text-base text-mk-muted">{way.who}</p>
              </div>
              <p>
                <span className="font-serif-display text-4xl font-semibold tracking-tight text-mk-ink">
                  {way.price}
                </span>
                <span className="block text-xs font-semibold uppercase tracking-wide text-mk-faint mt-1">
                  {way.terms}
                </span>
              </p>
              <ul className="space-y-2.5 text-sm sm:text-base text-mk-muted">
                {way.points.map((point) => (
                  <li key={point} className="flex gap-2.5">
                    <span
                      aria-hidden="true"
                      className="mt-[9px] h-1.5 w-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: DSS_BLUE }}
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* ── Closing band: one step, honest small print ────────────── */}
        <div
          className="mt-5 rounded-3xl px-7 py-10 sm:p-12 text-center space-y-6 overflow-hidden relative"
          style={{ background: `linear-gradient(120deg, ${DSS_NAVY_DEEP}, ${DSS_NAVY} 55%, ${DSS_BLUE})` }}
        >
          <h3 className="font-serif-display text-3xl sm:text-4xl font-semibold tracking-tight text-white leading-tight max-w-2xl mx-auto">
            Your first chance starts in January.
          </h3>
          <Link
            href="/dss/apply"
            className="inline-flex items-center justify-center gap-2 px-8 py-4 rounded-xl bg-white font-bold text-sm sm:text-base transition-all active:scale-95 group"
            style={{ color: DSS_NAVY }}
          >
            <span>Apply for the January 2027 cohort</span>
            <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
          </Link>
          <p className="text-xs leading-relaxed text-white/70 max-w-2xl mx-auto">
            DSS does not guarantee employment or income. Earnings figures are typical
            advertised ranges for remote setter and closer roles as of December 2026;
            actual pay varies by employer, performance and hours. Certification requires
            meeting the published pass mark.
          </p>
        </div>
      </div>
    </section>
  );
}
