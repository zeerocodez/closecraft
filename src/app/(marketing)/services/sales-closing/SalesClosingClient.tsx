'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { 
  ArrowRight, 
  CheckCircle2, 
  ChevronDown, 
  ChevronUp, 
  TrendingUp, 
  ShieldCheck, 
  Sparkles,
  Award,
  FileCheck2,
  PhoneCall,
  Briefcase
} from 'lucide-react';
import Logo from '@/components/ui/Logo';
import MarketingHeader from '@/components/marketing/MarketingHeader';
import MarketingFooter from '@/components/marketing/MarketingFooter';
import { ProductPackages } from '@/components/landing/ProductPackages';
import FindRightSupportModal from '@/components/marketing/FindRightSupportModal';

export default function SalesClosingClient() {
  const [showAssessment, setShowAssessment] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  const closersFeatures = [
    {
      icon: Award,
      title: 'DSS Team Sprint for Your Closers',
      desc: 'We train and coach your in-house closers against the 8-criterion DSS rubric (pass mark 12 of 16) with simulated objection roleplays on your own pipeline. We do not currently supply closers.',
    },
    {
      icon: Briefcase,
      title: 'Solution & Consultative Discovery',
      desc: 'Your closers learn to structure calls around pain diagnostic, commercial urgency, and business value rather than high-pressure manipulative tactics.',
    },
    {
      icon: FileCheck2,
      title: 'Strict Deal Pipeline Governance',
      desc: 'Your team logs every call summary, proposal revision, and outcome directly into your CloseCraft deal pipeline for executive auditability.',
    },
    {
      icon: TrendingUp,
      title: 'Negotiation & Collection Drills',
      desc: 'Closing drills on terms negotiation, contract signing, and initial invoice payment — practised by your closers, scored by DSS.',
    },
  ];

  const faqs = [
    {
      q: 'Do you supply closers to close our deals for us?',
      a: 'No. We do not currently supply closers or appointment setters. DSS Team Sprint trains your in-house sales team, and the 30-Day Qualified Pipeline Sprint (₦120,000 / $499) coaches your closers while we run ads, WhatsApp response, qualification and booking — we are not the closers. Graduate placement is a future, conditional interest list only, with no dates, counts or hire guarantee.',
    },
    {
      q: 'Do you promise or guarantee closed revenue figures?',
      a: 'No. CloseCraft provides training, coaching, structured playbooks, and revenue infrastructure for your in-house team. There is no revenue or ROAS guarantee; closing velocity depends on genuine market fit and your team\u2019s execution. The Sprint guarantee is 20 qualified booked calls in 30 days from ads-live or free work up to 30 more days, then a pro-rata fee credit — never a revenue guarantee.',
    },
    {
      q: 'How is our team assessed?',
      a: 'Every rep gets a written scorecard against the 8-criterion DSS rubric (pass mark 12 of 16), with scored skill improvement reported. There is no sales or earnings guarantee.',
    },
    {
      q: 'How does the commercial model work?',
      a: 'Start with a Lead Leak Audit (₦50,000, credited within 30 days) or request a Team Sprint assessment — Team Sprint is priced per team after assessment, with no published per-seat rate. The 30-Day Qualified Pipeline Sprint is ₦120,000 in Nigeria / $499 internationally, plus ad spend (at least ₦150,000 / $500) paid by you directly to Meta.',
    },
  ];

  return (
    <div className="min-h-screen bg-[#070b12] text-slate-100 flex flex-col font-sans pt-20">
      <MarketingHeader onServiceEnquiry={() => setShowAssessment(true)} onOpenAudit={() => setShowAssessment(true)} />

      <section className="pt-16 pb-20 px-4 sm:px-6 lg:px-8 relative">
        <div className="max-w-4xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-950/80 border border-emerald-700/50 text-emerald-300 text-xs font-bold uppercase tracking-wider mb-6">
            <Sparkles className="w-3.5 h-3.5" />
            Closing Coaching for Your In-House Closers
          </div>
          <h1 className="text-4xl sm:text-5xl font-extrabold text-white mb-6 leading-tight">
            Train your closers to{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-teal-300">
              convert high-value deals.
            </span>
          </h1>
          <p className="text-lg text-slate-300 max-w-2xl mx-auto leading-relaxed mb-8">
            Stop letting qualified sales opportunities stall in the pipeline. We do not currently supply closers — DSS Team Sprint trains your in-house closers in deep discovery, complex objection handling, and contract closing, on your own pipeline.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <button
              onClick={() => setShowAssessment(true)}
              className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-all shadow-lg"
            >
              Request a Team Sprint Assessment &rarr;
            </button>
            <Link
              href="/pricing/services"
              className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 font-semibold text-sm transition-all"
            >
              See Services Pricing
            </Link>
          </div>
        </div>
      </section>

      <section className="py-16 bg-[#090e1a] border-y border-slate-800 px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-xs font-bold text-emerald-400 uppercase tracking-widest mb-2">Training Standards</h2>
            <p className="text-3xl font-extrabold text-white">How DSS trains your closers</p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {closersFeatures.map((f, i) => (
              <div key={i} className="p-6 rounded-2xl bg-[#0c1222] border border-slate-800 flex flex-col justify-between">
                <div>
                  <div className="w-10 h-10 rounded-xl bg-emerald-950 border border-emerald-700/50 flex items-center justify-center text-emerald-400 mb-4">
                    <f.icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-bold text-white mb-2">{f.title}</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">{f.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16 px-4 sm:px-6 lg:px-8 bg-[#070b12]">
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-10">
            <h3 className="text-xs font-bold text-emerald-400 uppercase tracking-widest mb-2">Common Questions</h3>
            <p className="text-2xl font-bold text-white">Closing Coaching FAQ</p>
          </div>

          <div className="space-y-3">
            {faqs.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={idx} className="rounded-xl border border-slate-800 bg-slate-900/50 overflow-hidden">
                  <button
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full p-4 text-left flex items-center justify-between text-sm font-bold text-white hover:text-emerald-400 transition-colors"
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

      <section className="py-16 px-4 sm:px-6 lg:px-8 bg-[#090e1a] border-y border-slate-800">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-10">
            <h2 className="text-xs font-bold text-emerald-400 uppercase tracking-widest mb-2">Productized Packages</h2>
            <p className="text-2xl font-bold text-white">Fixed scope. Published price. Written terms.</p>
            <p className="text-sm text-slate-400 mt-2">Nigeria ₦ shown — international USD pricing on the services pricing page.</p>
          </div>
          <ProductPackages only={['closer-coaching', 'sprint', 'audit', 'placement']} />
        </div>
      </section>

      <MarketingFooter />

      <FindRightSupportModal
        isOpen={showAssessment}
        onClose={() => setShowAssessment(false)}
        initialTrack="MANAGED_SALES"
      />
    </div>
  );
}
