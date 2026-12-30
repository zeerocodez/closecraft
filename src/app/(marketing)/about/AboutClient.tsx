'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowRight,
  Target,
  ShieldCheck,
  Award,
  CheckCircle2,
  Building2,
  Clock
} from 'lucide-react';
import MarketingHeader from '@/components/marketing/MarketingHeader';
import MarketingFooter from '@/components/marketing/MarketingFooter';

export default function AboutClient() {
  const values = [
    {
      icon: Target,
      title: 'No Fabricated Metrics',
      desc: 'We report denominators, not vanity: spend, enquiries, qualified, booked, showed and cost per qualified booked call. No invented results — proof is built in the open with every client.',
    },
    {
      icon: Clock,
      title: 'Enforced Follow-Up Accountability',
      desc: 'Deals die in the gap between lead capture and first contact. Our platform and setup ensure every enquiry in your workspace has a designated owner on your team, a response deadline, and a defined next step.',
    },
    {
      icon: ShieldCheck,
      title: 'Human Judgement + AI Scale',
      desc: 'AI handles speed, classification, and alert triggers. Trained, emotionally intelligent humans handle high-stakes objection handling, consultative negotiation, and closing.',
    },
    {
      icon: Award,
      title: 'Talent Excellence Via DSS',
      desc: 'We do not sell a bench we do not have: CloseCraft does not currently supply closers or appointment setters. DSS Team Sprint trains your in-house team against a published rubric; graduate placement is future and conditional only.',
    },
  ];

  const milestones = [
    {
      year: 'The Problem',
      headline: 'The Hidden Cost of Deal Leakage',
      text: 'Premium clinics and schools pay for enquiries, then lose them to slow replies, “how much?” chats going cold and front desks too busy to follow up. The leak is after the click.',
    },
    {
      year: 'The Engine',
      headline: 'Building the Sales Fulfilment System',
      text: 'We built CloseCraft to take a client from ad to qualified booked call: foundation assets in the client name, landing page, Meta ads, WhatsApp qualification and booking, with a daily dashboard. The client owns everything and closes the sale.',
    },
    {
      year: 'The School',
      headline: 'Digital Sales School (DSS)',
      text: 'Digital Sales School trains setters and closers against a published rubric — certification only at 12 of 16, with no graduate outcomes claimed before Cohort 1 proof. Through Team Sprint it also trains clients’ in-house teams on their own pipelines.',
    },
    {
      year: 'Today',
      headline: 'Premium, Honest, Accountable',
      text: 'Every CloseCraft Sprint client follows the same pathway at the published market price — ₦120,000 in Nigeria, $499 international (USD by invoice via our Grey Business account) — with the guarantee conditions printed beside the promise. Slow, honest work: proof first, then scale.',
    },
  ];

  return (
    <div className="min-h-screen pt-20 bg-[#070A0E] text-white selection:bg-[#248277] selection:text-white">
      {/* Header */}
      <MarketingHeader />

      {/* Hero Section */}
      <section className="pt-20 pb-16 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(36,130,119,0.12),transparent_60%)] pointer-events-none" />
        <div className="max-w-4xl mx-auto text-center space-y-6 relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#248277]/10 border border-[#248277]/30 text-[#45bfae] text-xs font-semibold uppercase tracking-wider">
            <Building2 size={13} />
            <span>About CloseCraft</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-white leading-tight">
            We Turn Premium Enquiries Into Qualified Booked Calls
          </h1>

          <p className="text-base sm:text-lg text-[#A7B7C7] max-w-2xl mx-auto leading-relaxed">
            CloseCraft HQ is built and run by Zeerocodes Automation Limited (RC 8181339), Uyo, Akwa Ibom, Nigeria — built in Nigeria, serving businesses worldwide. Most businesses do not have a lead problem; they have a response and qualification problem. We build the system that fixes it — done for you, with client-owned assets and transparent reporting.
          </p>
        </div>
      </section>

      {/* Meet the Founder — the personal profile lives here, not on the
          homepage: CloseCraft is a corporate brand (30 Dec 2026). */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 border-t border-white/10">
        <div className="max-w-4xl mx-auto flex flex-col sm:flex-row gap-8 items-start rounded-3xl bg-[#0B1117] border border-white/10 p-7 sm:p-10">
          <Image
            src="/images/emmanuel-effiong-founder.webp"
            alt="Emmanuel Effiong, founder of CloseCraft HQ"
            width={574}
            height={1000}
            sizes="(max-width: 640px) 160px, 200px"
            className="h-56 w-40 shrink-0 rounded-2xl object-cover object-top sm:h-64 sm:w-44"
          />
          <div className="space-y-3">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#45bfae]">Meet the founder</p>
            <h2 className="text-2xl sm:text-3xl font-bold text-white">Emmanuel Effiong</h2>
            <p className="text-sm font-semibold text-white">Founder and operator, CloseCraft HQ</p>
            <p className="text-sm text-[#A7B7C7] leading-relaxed">
              CloseCraft is built and run by Zeerocodes Automation Limited (RC 8181339), Uyo, Akwa Ibom, Nigeria. Founder-led means exactly that: <strong className="text-white">you will speak with me before you pay</strong> — and I will tell you plainly if the Sprint maths does not work for your business.
            </p>
            <p className="text-sm text-[#A7B7C7] leading-relaxed">
              The company promise is slow, honest work: no invented results, no supplied closers we do not have, and proof built in the open on your daily dashboard. You own your assets and close the sale; we make sure qualified people actually reach the call.
            </p>
            <a
              href="https://wa.me/2349026365853?text=Hello%20CloseCraft%2C%20please%20help%20me%20with%20my%20free%20Lead%20Leak%20Teardown."
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[48px] items-center text-sm font-bold text-[#45bfae] underline decoration-[#45bfae]/40 underline-offset-8 hover:text-white"
            >
              WhatsApp me directly: +234 902 636 5853
            </a>
          </div>
        </div>
      </section>

      {/* Philosophy & Mission */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 border-t border-white/10 bg-[#0B1117]">
        <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-10 items-center">
          <div className="space-y-5">
            <span className="text-xs font-bold text-[#45bfae] uppercase tracking-wider">Our Thesis</span>
            <h2 className="text-2xl sm:text-3xl font-bold text-white">
              The Problem Isn’t Your Market. <br />
              It’s What Happens After The Click.
            </h2>
            <p className="text-xs sm:text-sm text-[#8A9CAE] leading-relaxed">
              Most businesses obsess over getting more traffic and leads. Yet, when interested buyers reach out via WhatsApp, phone, or forms, they wait hours for a reply. Follow-ups stop after a single rejection. Valuable deals get lost in spreadsheet oblivion.
            </p>
            <p className="text-xs sm:text-sm text-[#8A9CAE] leading-relaxed">
              We built CloseCraft to bridge this exact revenue chasm: giving founders and sales leaders a command centre where speed-to-lead is measured, follow-up cadence is non-negotiable, and every lead has an unambiguous owner.
            </p>
          </div>

          <div className="p-8 rounded-3xl bg-[#111C26] border border-white/10 space-y-6 shadow-xl">
            <h3 className="text-base font-bold text-white">The CloseCraft Operating Model</h3>
            <ul className="space-y-4 text-xs text-[#A7B7C7]">
              <li className="flex items-start gap-3">
                <CheckCircle2 size={16} className="text-[#45bfae] shrink-0 mt-0.5" />
                <span><strong>Unified Ingestion:</strong> Connect Meta Ads, website forms, and WhatsApp into one clear queue.</span>
              </li>
              <li className="flex items-start gap-3">
                <CheckCircle2 size={16} className="text-[#45bfae] shrink-0 mt-0.5" />
                <span><strong>Human Qualification:</strong> AI drafts, a named human sends, qualifies against signed criteria and books. The only automatic message is a pre-approved instant acknowledgement; every substantive reply is human-sent.</span>
              </li>
              <li className="flex items-start gap-3">
                <CheckCircle2 size={16} className="text-[#45bfae] shrink-0 mt-0.5" />
                <span><strong>Trained In-House Team:</strong> DSS Team Sprint trains your setters and closers — we do not supply a bench of either, and graduate placement is future and conditional only.</span>
              </li>
              <li className="flex items-start gap-3">
                <CheckCircle2 size={16} className="text-[#45bfae] shrink-0 mt-0.5" />
                <span><strong>Audited Pipeline:</strong> Track deal value, reason-for-stall, and rep SLAs in real time.</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Core Principles */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 border-t border-white/10">
        <div className="max-w-6xl mx-auto space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <h2 className="text-2xl sm:text-3xl font-bold text-white">Our Core Operating Principles</h2>
            <p className="text-xs sm:text-sm text-[#8A9CAE]">
              The non-negotiables that guide how we build software, train sales talent, and serve clients.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {values.map((v, idx) => {
              const Icon = v.icon;
              return (
                <div key={idx} className="p-6 rounded-2xl bg-[#0B1117] border border-white/10 space-y-3">
                  <div className="w-10 h-10 rounded-xl bg-[#248277]/10 border border-[#248277]/30 flex items-center justify-center text-[#45bfae]">
                    <Icon size={20} />
                  </div>
                  <h3 className="text-base font-bold text-white">{v.title}</h3>
                  <p className="text-xs text-[#8A9CAE] leading-relaxed">{v.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Company Journey */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 border-t border-white/10 bg-[#0B1117]">
        <div className="max-w-4xl mx-auto space-y-10">
          <div className="text-center space-y-3">
            <h2 className="text-2xl sm:text-3xl font-bold text-white">How CloseCraft Evolved</h2>
            <p className="text-xs sm:text-sm text-[#8A9CAE]">
              From follow-up software to a premium sales fulfilment agency — proof first.
            </p>
          </div>

          <div className="space-y-6">
            {milestones.map((item, idx) => (
              <div key={idx} className="p-6 rounded-2xl bg-[#111C26] border border-white/10 flex flex-col sm:flex-row gap-4 sm:gap-6 items-start">
                <span className="px-3 py-1 rounded-lg bg-[#248277]/10 text-[#45bfae] font-mono text-xs font-bold shrink-0">
                  {item.year}
                </span>
                <div className="space-y-1.5">
                  <h3 className="text-sm sm:text-base font-bold text-white">{item.headline}</h3>
                  <p className="text-xs text-[#8A9CAE] leading-relaxed">{item.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Corporate Info & Legal */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 border-t border-white/10">
        <div className="max-w-4xl mx-auto text-center space-y-6">
          <h2 className="text-xl sm:text-2xl font-bold text-white">Operating Entity</h2>
          <p className="text-xs sm:text-sm text-[#8A9CAE] max-w-xl mx-auto leading-relaxed">
            CloseCraft HQ is engineered and operated by <strong>Zeerocodes Automation Limited (RC 8181339)</strong>, a technology company incorporated in the Federal Republic of Nigeria — built in Nigeria, serving businesses worldwide. Nigerian clients pay in naira; international clients are invoiced in USD via our Grey Business account, and ad spend is always paid by the client directly to Meta.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-[#A7B7C7]">
            <span>Uyo, Akwa Ibom, Nigeria</span>
            <span>•</span>
            <a href="mailto:info@closecrafthq.com" className="text-[#45bfae] hover:underline">info@closecrafthq.com</a>
            <span>•</span>
            <a href="tel:+2349026365853" className="hover:text-white">+234 902 636 5853</a>
          </div>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 border-t border-white/10 bg-gradient-to-b from-[#0B1117] to-[#070A0E]">
        <div className="max-w-3xl mx-auto text-center space-y-6">
          <h2 className="text-2xl sm:text-3xl font-bold text-white">Start With the Free Lead Leak Teardown</h2>
          <p className="text-xs sm:text-sm text-[#A7B7C7]">
            See exactly where your enquiries leak, free — no call needed to start. Businesses that pass the fit check then move to the Lead Leak Audit (₦50,000 in Nigeria / $149 international), credited in full toward the Sprint.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <a
              href="https://wa.me/2349026365853?text=Hello%20CloseCraft%2C%20please%20help%20me%20with%20my%20free%20Lead%20Leak%20Teardown."
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto min-h-[48px] px-6 py-3.5 rounded-xl bg-[#248277] hover:bg-[#1f6f65] text-white font-bold text-xs sm:text-sm transition-all shadow-md flex items-center justify-center gap-2"
            >
              <span>Get My Free Teardown</span>
              <ArrowRight size={16} />
            </a>
            <Link
              href="/pricing/services"
              className="w-full sm:w-auto min-h-[48px] px-6 py-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white font-semibold text-xs sm:text-sm transition-colors flex items-center justify-center"
            >
              See Packages &amp; Pricing
            </Link>
          </div>
        </div>
      </section>
      <MarketingFooter />
    </div>
  );
}

