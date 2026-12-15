'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Logo from '@/components/ui/Logo';
import {
  GraduationCap,
  Sparkles,
  Bot,
  Award,
  BookOpen,
  CheckCircle2,
  Users,
  Flame,
  ArrowRight,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import FindRightSupportModal from '@/components/marketing/FindRightSupportModal';

export default function DSSProductClient() {
  const [showAssessment, setShowAssessment] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  const packages: {
    title: string;
    badge: string;
    price?: string;
    frequency?: string;
    slug: string;
    summary: string;
    highlights: string[];
    ctaText: string;
    ctaLink: string;
  }[] = [
    {
      title: 'DSS 8-Week Flagship',
      badge: 'The Flagship',
      price: '₦150,000',
      frequency: '/route · ₦225,000 for both routes (founding cohort; full tuition ₦250,000, you save ₦25,000)',
      slug: 'dss-flagship',
      summary: 'The complete journey, from beginner to professional closer',
      highlights: [
        'Foundations → Setter (DSS-SDR) → Closer Core → Closer Professional (DSS-CHTC)',
        'Stage 5 Live Practice after the 8 weeks; placement is future and conditional only',
        'Verifiable Closecraft Certificate of Competence — 12 out of 16 pass mark',
        'Instalments: 2 × ₦75,000 per route · 2 × ₦112,500 for both routes',
        'Mentor, projects, interview prep and career support included',
        'First-cohort scholarship (locked rate): Both Routes full tuition ₦250,000 · you pay ₦75,000 · you save ₦175,000 (Sprint: full ₦150,000 · pay ₦50,000 · save ₦100,000)',
        'Next cohort January 2027',
      ],
      ctaText: 'Explore the Flagship &rarr;',
      ctaLink: '/dss',
    },
    {
      // Career Sprint priced at ₦150,000 for the 4 weeks (Emmanuel, 15 Dec 2026 mentor/career layer;
      // 11 Dec 2026) — premium per week against the flagship bundle,
      // below the bundle total. Supersedes the 2 Dec unpublished position.
      title: 'DSS 4-Week Career Sprint',
      badge: 'Individual Capability',
      price: '₦150,000',
      frequency: 'for the 4 weeks',
      slug: 'dss-individual-sprint',
      summary: 'For ambitious individual reps & sales professionals',
      highlights: [
        'Full 4-week LMS curriculum & 12 workshops',
        'Unlimited AI Buyer Role-play Studio practice',
        'Weekly live review clinics with certified instructors',
        'Standardized 8-criterion competency scoring',
        'Verifiable Closecraft Certificate of Competence',
        'Future, conditional placement interest list only — no dates, counts or hire guarantee',
        'Instalments: 2 × ₦75,000',
      ],
      ctaText: 'Apply for Career Sprint &rarr;',
      ctaLink: '/dss/apply',
    },
    {
      title: 'Corporate Team Enablement (Ongoing Retainer)',
      badge: 'Most Popular',
      price: '₦160,000',
      frequency: '/month',
      slug: 'dss-team-enablement',
      summary: 'Ongoing monthly retainer — custom playbooks & roleplay drills for 5 reps',
      highlights: [
        'Custom company Sales Playbook & objection battlecards',
        '5 team seats on AI Buyer Roleplay Practice Studio',
        'Weekly asynchronous roleplay grading and feedback',
        'Monthly team competency & objection gap reports',
        'Official competency certification for passing reps',
        'Ongoing curriculum updates tailored to your offer',
      ],
      ctaText: 'Deploy for Sales Team &rarr;',
      ctaLink: '/services/sales-training',
    },
    {
      title: 'Sales Leadership Architecture',
      badge: 'Advisory Retainer',
      price: '₦280,000',
      frequency: '/month',
      slug: 'dss-sales-leadership',
      summary: 'Executive advisory for Founders & Sales Directors',
      highlights: [
        'Bi-weekly strategic deal desk pipeline review sessions',
        'Sales compensation & quota model engineering',
        'Hiring rubrics & interview frameworks for remote closers',
        'Unlimited team access to DSS practice scenario library',
        'Direct async access to senior revenue directors',
      ],
      ctaText: 'Schedule Advisory Review &rarr;',
      ctaLink: 'mailto:sales@closecrafthq.com?subject=DSS%20Sales%20Leadership%20Inquiry',
    },
  ];

  const faqs = [
    {
      q: 'How does Digital Sales School operate within CloseCraft?',
      a: 'Digital Sales School (DSS) is CloseCraft’s flagship sales enablement and training product suite. It provides both individual career sprints and corporate team enablement retainers, integrated directly with CloseCraft’s CRM and AI Practice Studio.',
    },
    {
      q: 'Sprint or the 8-week flagship — which should I choose?',
      a: 'Choose the 4-Week Career Sprint (₦150,000, or 2 × ₦75,000 in instalments) if you already sell and want the core, compressed — 12 intensive workshops and a place on the future, conditional placement interest list (no dates, counts or hire guarantee). Choose the 8-Week Flagship (₦150,000 per route, ₦225,000 for both routes for the founding cohort — full tuition ₦250,000, you save ₦25,000 — instalments available; first-cohort scholarship locked rate: full tuition ₦250,000, you pay ₦75,000, you save ₦175,000) if you want the complete journey — Foundations, Setter, Closer Core and Closer Professional, then Stage 5 Live Practice (placement thereafter is future and conditional only, with no hire guarantee). The flagship is the best value per week; the Sprint buys you speed. Both are certified to the same verifiable standard: 12 out of 16 on the 8-criterion rubric.',
    },
    {
      q: 'How does the AI Buyer Role-play Studio work?',
      a: 'Our AI engine simulates authentic prospective buyers with skeptical objections, budget constraints, and industry-specific context. Reps practice live spoken or written dialogue and receive objective rubric scoring.',
    },
    {
      q: 'What is the Closecraft Verifiable Certificate of Competence?',
      a: 'Unlike certificate-of-completion programs, DSS certification requires passing structured live clinics and AI assessments with a minimum score of 12 out of 16 across our 8 objective competence criteria.',
    },
    {
      q: 'Can we purchase DSS corporate seats directly through the client marketplace?',
      a: 'Yes. Existing CloseCraft workspaces can add DSS enablement directly from their Services dashboard (/services) with instant one-click activation.',
    },
  ];

  const comparison: { label: string; sprint: string; flagship: string }[] = [
    {
      label: 'Duration',
      sprint: '4 weeks, intensive',
      flagship: '8 weeks — the complete journey',
    },
    {
      label: 'Who it is for',
      sprint: 'Working reps & sales professionals buying speed',
      flagship: 'Beginners building a full professional sales career',
    },
    {
      label: 'Depth',
      sprint: '12 workshops — the core, compressed',
      flagship:
        'Foundations → Setter (DSS-SDR) → Closer Core → Closer Professional (DSS-CHTC), then Stage 5 Live Practice (placement future/conditional only)',
    },
    {
      label: 'Certificate',
      sprint: 'Same verifiable standard: Certificate of Competence, 12 out of 16 pass mark',
      flagship: 'Same verifiable standard: Certificate of Competence, 12 out of 16 pass mark',
    },
    {
      label: 'After you finish',
      sprint: 'Future, conditional placement interest list only — no dates, counts or hire guarantee',
      flagship: 'Stage 5 Live Practice; placement future/conditional, interest list only',
    },
    {
      label: 'Price',
      sprint: '₦150,000 for the 4 weeks · instalments 2 × ₦75,000',
      flagship: '₦150,000 per route · ₦225,000 both routes founding cohort (full tuition ₦250,000 · you save ₦25,000) · instalments available',
    },
  ];

  return (
    <div className="min-h-screen bg-dss-product-canvas text-slate-100 flex flex-col font-sans">
      <header className="border-b border-slate-800 bg-surface-container-lowest sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link href="/">
            <Logo variant="full" size="md" alt="Closecraft" />
          </Link>
          <div className="flex items-center gap-4">
            <Link href="/pricing" className="text-xs font-semibold text-slate-300 hover:text-white">
              Pricing
            </Link>
            <Link href="/dss" className="text-xs font-bold text-teal-400 hover:text-teal-300">
              LMS Academy
            </Link>
            <button
              onClick={() => setShowAssessment(true)}
              className="text-xs font-bold px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white transition-colors"
            >
              Request Enablement
            </button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="pt-16 pb-20 px-4 sm:px-6 lg:px-8 relative">
        <div className="max-w-4xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-950/80 border border-teal-700/50 text-teal-300 text-xs font-bold uppercase tracking-wider mb-6">
            <GraduationCap className="w-4 h-4" />
            Digital Sales School (DSS) Products & Services
          </div>
          <h1 className="text-4xl sm:text-5xl font-extrabold text-white mb-6 leading-tight">
            Measurable sales competence,{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-teal-400 to-cyan-300">
              powered by playbooks and AI drills.
            </span>
          </h1>
          <p className="text-lg text-slate-300 max-w-2xl mx-auto leading-relaxed mb-8">
            Whether accelerating your personal sales career or standardizing objection handling across your company’s sales team, Digital Sales School delivers verifiable commercial capability.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <button
              onClick={() => setShowAssessment(true)}
              className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-sm transition-all shadow-lg"
            >
              Find The Right Training Track &rarr;
            </button>
            <Link
              href="/practice"
              className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 font-semibold text-sm transition-all"
            >
              Explore AI Roleplay Studio
            </Link>
          </div>
        </div>
      </section>

      {/* Product Packages Grid */}
      <section className="py-16 bg-dss-product-deep border-y border-slate-800 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-xs font-bold text-teal-400 uppercase tracking-widest mb-2">Service Catalogue</h2>
            <p className="text-3xl font-extrabold text-white">Choose your DSS product or service</p>
            <p className="text-sm text-slate-400 mt-3">Certified, not just trained.</p>
          </div>

          <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-6 items-stretch">
            {packages.map((pkg, i) => (
              <div
                key={i}
                className="p-6 rounded-3xl bg-dss-product-panel border border-slate-800 flex flex-col justify-between shadow-sm relative"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-lg font-bold text-white">{pkg.title}</h3>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-teal-500/15 text-teal-300 font-bold">
                      {pkg.badge}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mb-4">{pkg.summary}</p>

                  {pkg.price && (
                    <div className="mb-6">
                      <span className="text-3xl font-extrabold text-white">{pkg.price}</span>
                      <span className="text-xs text-slate-400"> {pkg.frequency}</span>
                    </div>
                  )}

                  <ul className="space-y-2.5 mb-6 text-xs text-slate-300">
                    {pkg.highlights.map((h, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href={pkg.ctaLink}
                  className="w-full py-3 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-center text-xs font-bold transition-colors block shadow-md"
                >
                  {pkg.ctaText}
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Sprint vs Flagship — the two individual routes, side by side */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 bg-dss-product-canvas border-b border-slate-800">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-10">
            <h2 className="text-xs font-bold text-teal-400 uppercase tracking-widest mb-2">For Individuals</h2>
            <p className="text-3xl font-extrabold text-white mb-3">Sprint or flagship?</p>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl mx-auto">
              The Sprint is faster and intensive &mdash; premium per week. The flagship is the complete journey and
              the best value per week. Same certificate standard either way.
            </p>
          </div>

          <div className="rounded-3xl bg-dss-product-panel border border-slate-800 overflow-hidden">
            <div className="grid sm:grid-cols-3 gap-2 sm:gap-4 p-5 sm:p-6 border-b border-slate-800">
              <span className="hidden sm:block" />
              <p className="text-sm font-extrabold text-white">DSS 4-Week Career Sprint</p>
              <p className="text-sm font-extrabold text-teal-300">DSS 8-Week Flagship</p>
            </div>
            {comparison.map((row) => (
              <div
                key={row.label}
                className="grid sm:grid-cols-3 gap-2 sm:gap-4 p-5 sm:p-6 border-b border-slate-800/60 last:border-b-0"
              >
                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">{row.label}</p>
                <p className="text-sm text-slate-200 leading-relaxed">
                  <span className="sm:hidden font-bold text-white">Sprint: </span>
                  {row.sprint}
                </p>
                <p className="text-sm text-slate-200 leading-relaxed">
                  <span className="sm:hidden font-bold text-teal-300">Flagship: </span>
                  {row.flagship}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Offer B5: The Team Sprint — presented without a per-seat price */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 bg-dss-product-deep border-b border-slate-800">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-10">
            <h2 className="text-xs font-bold text-teal-400 uppercase tracking-widest mb-2">For Business Teams</h2>
            <p className="text-3xl font-extrabold text-white mb-3">The DSS Team Sprint</p>
            <p className="text-lg text-slate-300 font-semibold">
              Your team isn&apos;t bad at selling. Nobody ever scored them.
            </p>
          </div>

          <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-3xl mx-auto text-center mb-10">
            Send us your sales team. In a 4-week sprint &mdash; 12 live workshops, 84 hours &mdash; they train on live
            calls, AI buyers and real pipeline work, and you get them back with a pipeline discipline installed and a
            written assessment of every rep against the published DSS standard: the
            8-criterion DSS rubric, pass mark 12 out of 16. Know exactly who can sell, who can learn, and what it has
            been costing you not to know. This is a one-off intensive for your team &mdash; Corporate Team Enablement
            above is the ongoing monthly retainer.
          </p>

          <div className="grid sm:grid-cols-3 gap-4 mb-10">
            <div className="p-5 rounded-2xl bg-dss-product-panel border border-slate-800 space-y-1.5">
              <p className="text-sm font-bold text-white">Individual scorecards</p>
              <p className="text-xs text-slate-400 leading-relaxed">
                Every rep scored individually &mdash; discovery, objection handling, closing, records &mdash; in numbers
                you can act on.
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-dss-product-panel border border-slate-800 space-y-1.5">
              <p className="text-sm font-bold text-white">One published standard</p>
              <p className="text-xs text-slate-400 leading-relaxed">
                The same rubric, the same pass mark, for every rep &mdash; no attendance certificates, no guesswork.
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-dss-product-panel border border-slate-800 space-y-1.5">
              <p className="text-sm font-bold text-white">Pipeline discipline installed</p>
              <p className="text-xs text-slate-400 leading-relaxed">
                Your team returns with a follow-up rhythm and records discipline your pipeline keeps after the sprint
                ends.
              </p>
            </div>
          </div>

          <div className="text-center space-y-3">
            <button
              onClick={() => setShowAssessment(true)}
              className="px-6 py-3.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-sm transition-all shadow-lg"
            >
              Request a Team Sprint Assessment &rarr;
            </button>
            <p className="text-xs text-slate-500">
              Priced per team after a short assessment of your team size, your offer and your pipeline &mdash; no
              published per-seat rate, because no two teams start from the same place.
            </p>
          </div>
        </div>
      </section>

      {/* FAQs */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 bg-dss-product-canvas">
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-10">
            <h3 className="text-xs font-bold text-teal-400 uppercase tracking-widest mb-2">Frequently Asked Questions</h3>
            <p className="text-2xl font-bold text-white">DSS Product FAQ</p>
          </div>

          <div className="space-y-3">
            {faqs.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={idx} className="rounded-xl border border-slate-800 bg-slate-900/50 overflow-hidden">
                  <button
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full p-4 text-left flex items-center justify-between text-sm font-bold text-white hover:text-teal-400 transition-colors"
                  >
                    <span>{faq.q}</span>
                    {isOpen ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-4 text-xs text-slate-400 leading-relaxed border-t border-slate-800/60 pt-3">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-800 bg-slate-950 py-10 px-4 sm:px-6 lg:px-8 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>&copy; {new Date().getFullYear()} Zeerocodes Automation Limited. All rights reserved.</div>
          <div className="flex items-center gap-4">
            <Link href="/terms" className="hover:text-slate-300">Terms</Link>
            <Link href="/privacy" className="hover:text-slate-300">Privacy</Link>
            <Link href="/pricing" className="hover:text-slate-300">Pricing</Link>
            <Link href="/dss" className="hover:text-teal-400">Digital Sales School</Link>
          </div>
        </div>
      </footer>

      <FindRightSupportModal
        isOpen={showAssessment}
        onClose={() => setShowAssessment(false)}
        initialTrack="TEAM_TRAINING"
      />
    </div>
  );
}

