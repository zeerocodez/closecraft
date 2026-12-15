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
  Briefcase,
  Users2,
  CalendarCheck2,
  Target,
  BarChart3,
  Building2
} from 'lucide-react';
import Logo from '@/components/ui/Logo';
import MarketingHeader from '@/components/marketing/MarketingHeader';
import MarketingFooter from '@/components/marketing/MarketingFooter';
import FindRightSupportModal from '@/components/marketing/FindRightSupportModal';

export default function SalesOutsourcingClient() {
  const [showAssessment, setShowAssessment] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  const outsourcingFeatures = [
    {
      icon: Users2,
      title: 'Your Team, Trained as a Revenue Team',
      desc: 'DSS Team Sprint trains your in-house setters and closers on your own pipeline. We do not currently supply closers or appointment setters.',
    },
    {
      icon: Target,
      title: 'Custom Sales Playbooks',
      desc: 'We build custom objection trees, qualifying scripts, and follow-up cadences tailored to your offer — and train your team to run them.',
    },
    {
      icon: BarChart3,
      title: 'End-to-End Pipeline Visibility',
      desc: 'Follow-Up Setup puts CRM stages, lead status, and meeting notes inside your CloseCraft workspace, so your pipeline is visible end to end.',
    },
    {
      icon: ShieldCheck,
      title: 'No Bench That Does Not Exist',
      desc: 'We will not sell you a remote bench we do not have. Graduate placement is a future, conditional interest list only — no dates, counts or hire guarantee. Today, we train the team you have.',
    },
  ];

  const operationalStages = [
    {
      step: '01',
      title: 'Offer Diagnostic & Economics Mapping',
      desc: 'The Lead Leak Audit (₦50,000, credited within 30 days) analyses enquiry-to-close leakage, unit economics and fit — including a \u201cdo not proceed\u201d verdict where that is the honest answer.',
    },
    {
      step: '02',
      title: 'Scripting & Cadence Engineering',
      desc: 'Follow-Up Setup (from ₦150,000) installs pipeline, routing, response deadlines, templates, qualification script and calendar flows your team runs.',
    },
    {
      step: '03',
      title: 'Team Sprint & Live Coaching',
      desc: 'Your in-house team trains over 4 weeks / 12 workshops on speed-to-lead, qualification, follow-up cadences and closing drills, scored per rep.',
    },
    {
      step: '04',
      title: 'Ongoing Quality Assurance & Review',
      desc: 'Per-rep scorecards, a manager playbook and a weekly scorecard on pilots keep the discipline after training ends.',
    },
  ];

  const faqs = [
    {
      q: 'Do you outsource a sales team to us?',
      a: 'No. We do not currently supply closers, appointment setters or a remote sales team. The honest equivalent is DSS Team Sprint — we train your in-house sales team — plus Follow-Up Setup and the 30-Day Ads + Follow-Up Pilot, where we coach your closers and run the campaign and follow-up system. We are not the closers.',
    },
    {
      q: 'How do we start?',
      a: 'Start with the Lead Leak Audit (₦50,000, credited within 30 days) for the diagnosis and fix order, or request a Team Sprint assessment. Team Sprint is priced per team after assessment — no published per-seat rate.',
    },
    {
      q: 'What about hiring DSS graduates later?',
      a: 'Graduate placement is future and conditional only: join the interest list and you interview first when certified graduates exist. There is no hire, date or count guarantee, and CloseCraft holds no placement money.',
    },
    {
      q: 'What tools and CRM do you operate on?',
      a: 'Your team works inside your CloseCraft workspace. You own your ad account, data and WhatsApp number; ad spend and WhatsApp usage are separate and never absorbed silently.',
    },
    {
      q: 'Do you guarantee revenue or ROAS?',
      a: 'No. The 30-Day Ads + Follow-Up Pilot (from ₦250,000 plus ad spend paid separately to Meta) carries a bounded process guarantee agreed before launch — if the agreed process target is missed due to us, management continues fee-free for up to 14 more days. There is no sales or ROAS guarantee.',
    },
  ];

  return (
    <div className="min-h-screen bg-[#070A0E] text-white selection:bg-[#248277] selection:text-white pt-20">
      {/* Navigation Header */}
      <MarketingHeader onServiceEnquiry={() => setShowAssessment(true)} onOpenAudit={() => setShowAssessment(true)} />

      {/* Hero Section */}
      <section className="relative pt-16 pb-20 px-4 sm:px-6 lg:px-8 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(36,130,119,0.15),transparent_50%)] pointer-events-none" />
        
        <div className="max-w-4xl mx-auto text-center space-y-6 relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#248277]/10 border border-[#248277]/30 text-[#45bfae] text-xs font-semibold uppercase tracking-wider">
            <Sparkles size={13} />
            <span>Sales Team System & Training</span>
          </div>

          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-white leading-[1.15]">
            Your Sales Team, Trained <br className="hidden sm:inline" />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#45bfae] to-[#248277]">
              Built For High-Ticket Growth
            </span>
          </h1>

          <p className="text-base sm:text-lg text-[#A7B7C7] max-w-2xl mx-auto leading-relaxed">
            We do not currently supply closers or appointment setters. DSS Team Sprint trains your in-house sales team, and Follow-Up Setup installs the system they run — so the capability stays in your business.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-4">
            <Link
              href="/pricing/services"
              className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-[#248277] hover:bg-[#1f6f65] text-white font-bold text-sm transition-all shadow-lg shadow-[#248277]/20 flex items-center justify-center gap-2"
            >
              <span>Request a Team Sprint Assessment</span>
              <ArrowRight size={16} />
            </Link>
            <button
              type="button"
              onClick={() => setShowAssessment(true)}
              className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2"
            >
              <span>Take 2-Min Fit Diagnostic</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-10 border-t border-white/10 text-left">
            <div>
              <p className="text-2xl font-bold text-white">₦50k</p>
              <p className="text-xs text-[#8A9CAE] mt-0.5">Lead Leak Audit, credited within 30 days</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-[#45bfae]">12/16</p>
              <p className="text-xs text-[#8A9CAE] mt-0.5">DSS rubric pass mark, per rep</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-white">4 wks</p>
              <p className="text-xs text-[#8A9CAE] mt-0.5">Team Sprint: 12 workshops, your pipeline</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-[#45bfae]">Zero</p>
              <p className="text-xs text-[#8A9CAE] mt-0.5">Supplied closers promised — we train yours</p>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Grid */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 border-t border-white/10 bg-[#0B1117]">
        <div className="max-w-6xl mx-auto space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <h2 className="text-2xl sm:text-3xl font-bold text-white">
              Why Businesses Train Their Team With CloseCraft
            </h2>
            <p className="text-sm text-[#8A9CAE]">
              We replace fragmented freelancers and unmeasured trial-and-error with a trained in-house team and a disciplined follow-up system.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {outsourcingFeatures.map((feat, idx) => {
              const Icon = feat.icon;
              return (
                <div 
                  key={idx}
                  className="p-6 rounded-2xl bg-[#111C26] border border-white/10 space-y-3 hover:border-[#248277]/50 transition-colors"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#248277]/10 border border-[#248277]/30 flex items-center justify-center text-[#45bfae]">
                    <Icon size={20} />
                  </div>
                  <h3 className="text-base font-bold text-white">{feat.title}</h3>
                  <p className="text-xs text-[#8A9CAE] leading-relaxed">{feat.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Operational Workflow */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 border-t border-white/10">
        <div className="max-w-6xl mx-auto space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <h2 className="text-2xl sm:text-3xl font-bold text-white">
              How The Engagement Operates
            </h2>
            <p className="text-sm text-[#8A9CAE]">
              From diagnosis to a trained team running a visible system, in four disciplined steps.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {operationalStages.map((stage, idx) => (
              <div 
                key={idx}
                className="p-5 rounded-2xl bg-[#0B1117] border border-white/10 space-y-3 relative flex flex-col justify-between"
              >
                <div>
                  <span className="text-2xl font-bold text-[#45bfae]/60 font-mono block mb-2">
                    {stage.step}
                  </span>
                  <h3 className="text-sm font-bold text-white mb-1.5">{stage.title}</h3>
                  <p className="text-xs text-[#8A9CAE] leading-relaxed">{stage.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Scope Matrix */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 border-t border-white/10 bg-[#0B1117]">
        <div className="max-w-4xl mx-auto space-y-8">
          <div className="text-center space-y-3">
            <h2 className="text-2xl sm:text-3xl font-bold text-white">
              What Is Included — And Who Does What
            </h2>
            <p className="text-sm text-[#8A9CAE]">
              Clear deliverables, zero hidden fees, and transparent governance.
            </p>
          </div>

          <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#111C26]">
            <table className="w-full text-left text-xs">
              <thead className="bg-white/5 border-b border-white/10 text-white font-semibold">
                <tr>
                  <th className="p-4">Operational Deliverable</th>
                  <th className="p-4">Scope & Owner</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-[#A7B7C7]">
                <tr>
                  <td className="p-4 font-medium text-white">Inbound Lead Speed-to-Contact</td>
                  <td className="p-4">Response deadlines and escalation installed in Follow-Up Setup; your team responds</td>
                </tr>
                <tr>
                  <td className="p-4 font-medium text-white">Appointment Setting & Calendar Booking</td>
                  <td className="p-4">Qualification script and calendar sync installed; your in-house setters book</td>
                </tr>
                <tr>
                  <td className="p-4 font-medium text-white">Discovery & Closing Calls</td>
                  <td className="p-4">Conducted by your closers, trained and coached through DSS Team Sprint</td>
                </tr>
                <tr>
                  <td className="p-4 font-medium text-white">Pipeline Governance & CRM Updates</td>
                  <td className="p-4">All notes, stages, next steps logged inside CloseCraft</td>
                </tr>
                <tr>
                  <td className="p-4 font-medium text-white">Quality Assurance & Supervision</td>
                  <td className="p-4">Per-rep scorecards and a manager playbook your manager runs</td>
                </tr>
                <tr>
                  <td className="p-4 font-medium text-white">Weekly Scorecard (Pilot)</td>
                  <td className="p-4">Spend, response times, qualified, booked/held, quotes, closed and next actions</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* FAQ Accordion */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 border-t border-white/10">
        <div className="max-w-3xl mx-auto space-y-8">
          <div className="text-center space-y-2">
            <h2 className="text-2xl sm:text-3xl font-bold text-white">Frequently Asked Questions</h2>
            <p className="text-xs sm:text-sm text-[#8A9CAE]">
              Everything you need to know about training your in-house team with CloseCraft.
            </p>
          </div>

          <div className="space-y-3">
            {faqs.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div 
                  key={idx}
                  className="rounded-xl border border-white/10 bg-[#0B1117] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full p-4 text-left flex items-center justify-between text-xs sm:text-sm font-semibold text-white hover:bg-white/5 transition-colors"
                  >
                    <span>{faq.q}</span>
                    {isOpen ? <ChevronUp size={16} className="text-[#45bfae]" /> : <ChevronDown size={16} className="text-[#8A9CAE]" />}
                  </button>
                  {isOpen && (
                    <div className="p-4 pt-0 text-xs text-[#8A9CAE] leading-relaxed border-t border-white/5">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Bottom CTA Banner */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 border-t border-white/10 bg-gradient-to-b from-[#0B1117] to-[#070A0E]">
        <div className="max-w-4xl mx-auto text-center space-y-6">
          <h2 className="text-2xl sm:text-4xl font-bold text-white">
            Stop Losing High-Value Enquiries to Slow Follow-Up
          </h2>
          <p className="text-xs sm:text-sm text-[#A7B7C7] max-w-xl mx-auto">
            Book a Lead Leak Audit (₦50,000, credited within 30 days) or request a Team Sprint assessment for your in-house team.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href="/pricing/services"
              className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-[#248277] hover:bg-[#1f6f65] text-white font-bold text-xs sm:text-sm transition-all shadow-lg flex items-center justify-center gap-2"
            >
              <span>See Services Pricing</span>
              <ArrowRight size={16} />
            </Link>
            <Link
              href="/contact"
              className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white font-semibold text-xs sm:text-sm transition-colors"
            >
              Contact Us
            </Link>
          </div>
        </div>
      </section>

      <MarketingFooter />

      {/* Diagnostic Modal */}
      <FindRightSupportModal
        isOpen={showAssessment}
        onClose={() => setShowAssessment(false)}
        initialTrack="MANAGED_SALES"
      />
    </div>
  );
}

