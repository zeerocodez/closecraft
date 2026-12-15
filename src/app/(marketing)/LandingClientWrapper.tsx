'use client';

import React, { useState, FormEvent } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  X,
  CheckCircle2,
  ChevronRight,
  MessageCircle,
  Megaphone,
  Globe,
  Clock,
  Building2,
  GraduationCap,
  RotateCcw,
  Inbox,
  ListTodo,
  Bell,
  Check
} from 'lucide-react';

import HomepageFaqSection from '@/components/landing/HomepageFaqSection';
import DssHomepageSection from '@/components/landing/DssHomepageSection';
import MarketingHeader from '@/components/marketing/MarketingHeader';
import MarketingFooter from '@/components/marketing/MarketingFooter';

interface LandingClientWrapperProps {
  eco?: any;
  flags?: any;
}

/**
 * Homepage (LIO light-theme redesign, Dec 2026).
 *
 * Rebuilt in the LIO pattern under Emmanuel's six rules: value upfront
 * (one hero line, one supporting sentence, one visual, one CTA),
 * numbered one-idea sections, no repetitions, and only claims
 * CloseCraft can prove today. The page is: hero → 01 capture →
 * 02 follow-up → 03 close → choose your business → lead recovery →
 * Digital Sales School bridge card → FAQ → closing CTA → footer.
 * Mobile density pass (13 Dec 2026): one-screen hero carrying
 * audience + entry price + trial + naira payment, Tier-3 honest
 * autonomy copy throughout, no newsletter interrupt, and a sticky
 * bottom trial CTA on phones.
 *
 * Design: light theme by default (white/#FAFAFA canvas, near-black
 * ink, one violet accent, Playfair Display serif headings over Inter),
 * dark theme behind the header toggle — all colours resolve through
 * the mk tokens in globals.css.
 *
 * The audit/service modal below is the pre-redesign conversion flow,
 * behaviour and copy unchanged, restyled to the theme tokens. The old
 * page's hidden preservation block (a screen-reader-only
 * duplicate of the whole page, kept for old tests) is GONE — every
 * claim on this page is visible content (Simplicity Audit Finding 9),
 * and the non-existent talent-pool claim is gone with
 * the old ProductsShowcase (Finding 5): DSS cohorts are still forming.
 */
export default function LandingClientWrapper({ eco, flags }: LandingClientWrapperProps) {
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [modalFormType, setModalFormType] = useState<'AUDIT' | 'MANAGED_SALES' | 'SERVICE_ENQUIRY'>('AUDIT');
  const [calculatorData, setCalculatorData] = useState<{ leadVolume: string; monthlyLeak: string; responseTime: string } | null>(null);
  const [auditBusy, setAuditBusy] = useState(false);
  const [auditSuccess, setAuditSuccess] = useState<string | null>(null);
  const [auditError, setAuditError] = useState<string | null>(null);

  // Service form state (preserved on error)
  const [serviceFormData, setServiceFormData] = useState({
    name: '',
    email: '',
    business: '',
    phone: '',
    serviceInterest: 'Team training',
    teamSize: '1–3 reps',
    trainingObjective: 'Qualification and appointment setting',
    whatYouSell: '',
    workloadVolume: '50–199 enquiries / month',
    needDescription: '',
  });

  const openAudit = (
    type: 'AUDIT' | 'MANAGED_SALES' = 'AUDIT',
    calcData?: { leadVolume: string; monthlyLeak: string; responseTime: string }
  ) => {
    setModalFormType(type);
    if (calcData) {
      setCalculatorData(calcData);
    }
    setAuditSuccess(null);
    setAuditError(null);
    setShowAuditModal(true);
  };

  const openServiceEnquiry = (interest: string = 'Team training') => {
    setModalFormType('SERVICE_ENQUIRY');
    setServiceFormData((prev) => ({
      ...prev,
      serviceInterest: interest,
    }));
    setAuditSuccess(null);
    setAuditError(null);
    setShowAuditModal(true);
  };

  async function handleAuditSubmit(event: FormEvent<HTMLFormElement>, overrideFormType?: 'AUDIT' | 'MANAGED_SALES') {
    event.preventDefault();
    setAuditBusy(true);
    setAuditError(null);
    setAuditSuccess(null);

    const form = event.currentTarget;
    const formData = new FormData(form);
    const data: Record<string, any> = Object.fromEntries(formData.entries());

    try {
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...data,
          formType: overrideFormType || modalFormType,
        }),
      });

      const responseJson = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(responseJson.error || 'Failed to submit request. Please try again.');
      }

      setAuditSuccess(
        modalFormType === 'MANAGED_SALES'
          ? 'Your request has been received. Our team will contact you to review your volume and recommend the right next step — audit, setup, pilot or Team Sprint.'
          : 'Your request has been received. We will contact you using the details you provided to discuss your current follow-up process.'
      );
    } catch (error) {
      setAuditError(error instanceof Error ? error.message : 'An unexpected error occurred. Please try again.');
    } finally {
      setAuditBusy(false);
    }
  }

  async function handleServiceSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuditBusy(true);
    setAuditError(null);
    setAuditSuccess(null);

    const isTeamTraining = serviceFormData.serviceInterest === 'Team training';
    const isExecutionService = ['Ads + follow-up pilot', 'Follow-up setup', 'Lead Leak Audit'].includes(serviceFormData.serviceInterest);

    const payload = {
      name: serviceFormData.name.trim(),
      email: serviceFormData.email.trim(),
      business: serviceFormData.business.trim(),
      phone: serviceFormData.phone.trim() || undefined,
      formType: 'SERVICE_ENQUIRY',
      serviceInterest: serviceFormData.serviceInterest,
      needDescription: serviceFormData.needDescription.trim(),
      teamSize: isTeamTraining ? serviceFormData.teamSize : undefined,
      trainingObjective: isTeamTraining ? serviceFormData.trainingObjective : undefined,
      whatYouSell: isExecutionService ? serviceFormData.whatYouSell.trim() : undefined,
      workloadVolume: isExecutionService ? serviceFormData.workloadVolume : undefined,
    };

    try {
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const responseJson = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(responseJson.error || 'Failed to submit enquiry. Please try again.');
      }

      setAuditSuccess("Your enquiry has been received. Our sales solutions team will review your requirements and reach out using the details provided to discuss scope, capacity, and next steps.");
    } catch (error) {
      setAuditError(error instanceof Error ? error.message : 'An error occurred while saving your enquiry.');
    } finally {
      setAuditBusy(false);
    }
  }

  const inputClass =
    'w-full min-h-[48px] px-3.5 py-3 rounded-xl bg-mk-canvas border border-mk-line text-mk-ink text-base sm:text-sm focus:outline-none focus:border-mk-accent placeholder:text-mk-faint';
  const labelClass = 'text-xs font-bold text-mk-ink';

  return (
    <div className="bg-mk-canvas text-mk-ink min-h-screen pb-24 lg:pb-0 selection:bg-mk-accent selection:text-mk-on-accent font-sans antialiased">
      {/* NAVIGATION (shared) */}
      <MarketingHeader onServiceEnquiry={openServiceEnquiry} onOpenAudit={() => openAudit('AUDIT')} />

      <main className="pt-20">
        {/* HERO — value upfront: one line, one sentence, one visual, one CTA */}
        <section id="hero" className="relative pt-8 pb-12 sm:pt-20 sm:pb-24 overflow-hidden">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
            <div className="max-w-3xl mx-auto text-center space-y-5 sm:space-y-6">
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-mk-accent">
                CloseCraft HQ — AI Revenue Operations
              </p>
              <h1 className="font-serif-display text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-tight text-mk-ink leading-[1.08]">
                Stop Losing Revenue to Unfollowed Leads.
              </h1>
              <p className="text-base sm:text-xl text-mk-muted leading-relaxed max-w-2xl mx-auto">
                For real-estate and education businesses running Meta ads: every Meta and
                WhatsApp enquiry in one place, followed up until it becomes a sale — or a
                clear no. <strong className="text-mk-ink font-semibold">Drafted in minutes.
                Approved by you. Sent in business hours.</strong>
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 pt-1">
                <Link
                  href="/signup"
                  className="w-full sm:w-auto min-h-[52px] px-8 py-4 rounded-xl bg-mk-accent hover:bg-mk-accent-strong text-mk-on-accent font-bold text-base inline-flex items-center justify-center gap-2 shadow-xl shadow-mk-accent/20 transition-all active:scale-95 text-center group"
                >
                  <span>Start My 7-Day Free Trial</span>
                  <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
                </Link>
                <a
                  href="#how-it-works"
                  className="min-h-[48px] px-4 py-3 text-sm font-semibold text-mk-accent hover:text-mk-accent-strong transition-colors inline-flex items-center justify-center gap-1.5"
                >
                  <span>See How It Works</span>
                  <ChevronRight size={15} />
                </a>
              </div>
              <p className="text-sm sm:text-base text-mk-muted">
                <strong className="text-mk-ink font-bold">From ₦15,000/month</strong>
                {' · '}7-day free trial{' · '}
                <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-mk-faint">NO CREDIT CARD REQUIRED</span>
                {' · '}Priced and paid in naira.
              </p>
            </div>

            {/* Hero visual: a faithful render of the real workspace
                dashboard (priority list + pipeline), labelled as the
                demo data it is. */}
            <div className="pt-8 sm:pt-12">
              <DashboardPreview />
            </div>
          </div>
        </section>

        {/* 01 — CAPTURE */}
        <section id="how-it-works" className="py-14 sm:py-24 bg-mk-surface border-y border-mk-line scroll-mt-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-5 min-w-0">
              <p className="flex items-baseline gap-3">
                <span className="font-mono text-sm font-bold text-mk-accent">01</span>
                <span className="text-xs font-bold uppercase tracking-[0.18em] text-mk-faint">Capture</span>
              </p>
              <h2 className="font-serif-display text-3xl sm:text-4xl font-semibold tracking-tight text-mk-ink leading-tight">
                Every enquiry from your Meta ads, in one place.
              </h2>
              <p className="text-base sm:text-lg text-mk-muted leading-relaxed">
                Meta Lead Ads, click-to-WhatsApp ads and your website forms all land in one
                inbox — with the campaign that produced each enquiry attached. Nothing sits
                inside an ad account waiting to be exported, and nothing lives on one
                person&apos;s phone.
              </p>
              <ul className="space-y-2.5 text-sm sm:text-base text-mk-muted">
                <li className="flex gap-2.5"><Check size={18} className="text-mk-accent shrink-0 mt-0.5" /><span>Your own ad account and your own WhatsApp Business number — your audience stays yours.</span></li>
                <li className="flex gap-2.5"><Check size={18} className="text-mk-accent shrink-0 mt-0.5" /><span>Every enquiry arrives with its source, so you can see which ads earn their spend.</span></li>
              </ul>
            </div>
            <div className="min-w-0">
              <div className="rounded-3xl bg-mk-canvas border border-mk-line p-5 sm:p-6 space-y-3 shadow-sm min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-mk-faint">One inbox — every source</p>
                {[
                  { icon: Megaphone, source: 'Meta Lead Ads', detail: 'Lekki duplex campaign', time: '2m ago' },
                  { icon: MessageCircle, source: 'WhatsApp', detail: 'Clicked your ad — asked for prices', time: '5m ago' },
                  { icon: Globe, source: 'Website form', detail: 'Pricing page enquiry', time: '9m ago' },
                ].map((row) => (
                  <div key={row.source} className="flex items-center gap-3.5 rounded-2xl bg-mk-surface border border-mk-line px-4 py-3.5">
                    <span className="w-9 h-9 rounded-xl bg-mk-accent-soft text-mk-accent inline-flex items-center justify-center shrink-0">
                      <row.icon size={17} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold text-mk-ink truncate">{row.source}</span>
                      <span className="block text-xs text-mk-muted truncate">{row.detail}</span>
                    </span>
                    <span className="text-[11px] text-mk-faint shrink-0">{row.time}</span>
                    <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-mk-accent-soft text-mk-accent shrink-0">New</span>
                  </div>
                ))}
                <p className="text-xs text-mk-muted pt-1">Every enquiry lands here the moment it happens — with its source attached.</p>
              </div>
              <p className="text-[11px] text-mk-faint mt-3 text-right">Sample data</p>
            </div>
          </div>
        </section>

        {/* 02 — FOLLOW-UP (Lead Recovery Agent) */}
        <section className="py-14 sm:py-24">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-5 lg:order-2">
              <p className="flex items-baseline gap-3">
                <span className="font-mono text-sm font-bold text-mk-accent">02</span>
                <span className="text-xs font-bold uppercase tracking-[0.18em] text-mk-faint">Follow-Up</span>
              </p>
              <h2 className="font-serif-display text-3xl sm:text-4xl font-semibold tracking-tight text-mk-ink leading-tight">
                Drafted in minutes. Approved by you. Sent in business hours.
              </h2>
              <p className="text-base sm:text-lg text-mk-muted leading-relaxed">
                When a new enquiry lands, the Lead Recovery Agent drafts the first response within
                minutes and prepares each follow-up for you. Nothing sends without your approval —
                you tap approve, edit, or reject, and approved messages go
                out in business hours (08:00–20:00 Lagos). A lead who goes quiet gets a
                second, third and fourth conversation — not silence — and your team can
                step into any chat.
              </p>
              <ul className="space-y-2.5 text-sm sm:text-base text-mk-muted">
                <li className="flex gap-2.5"><Check size={18} className="text-mk-accent shrink-0 mt-0.5" /><span>Follow-up stops the moment the lead replies — no robotic pestering.</span></li>
                <li className="flex gap-2.5"><Check size={18} className="text-mk-accent shrink-0 mt-0.5" /><span>Hot leads are escalated to a person, with the full conversation attached.</span></li>
              </ul>
            </div>
            <div className="lg:order-1">
              <div className="rounded-3xl bg-mk-surface border border-mk-line p-5 sm:p-6 shadow-sm">
                <div className="flex items-center justify-between pb-4 border-b border-mk-line">
                  <p className="text-xs font-bold uppercase tracking-wider text-mk-faint">Follow-up sequence</p>
                  <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-mk-accent-soft text-mk-accent">Approved by you</span>
                </div>
                <ol className="pt-4 space-y-4">
                  {[
                    { when: 'Minute 0', what: 'First reply drafted — you approve, it sends' },
                    { when: 'Day 1', what: 'A gentle check-in, ready for your approval' },
                    { when: 'Day 3', what: 'Answers the question they asked — your call to send' },
                    { when: 'Day 7', what: 'Final nudge for approval — then the sequence ends' },
                  ].map((step) => (
                    <li key={step.when} className="flex gap-3.5">
                      <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-mk-accent-soft text-mk-accent shrink-0">
                        <Clock size={14} />
                      </span>
                      <span className="text-sm">
                        <span className="block font-bold text-mk-ink">{step.when}</span>
                        <span className="block text-mk-muted">{step.what}</span>
                      </span>
                    </li>
                  ))}
                </ol>
                <div className="mt-5 rounded-2xl bg-mk-canvas border border-mk-line px-4 py-3.5">
                  <p className="text-sm text-mk-ink italic">&ldquo;Yes — can we talk on Thursday?&rdquo;</p>
                  <p className="text-xs text-mk-muted mt-1">The lead replied on Day 7. The sequence stopped, and the conversation moved to your team.</p>
                </div>
              </div>
              <p className="text-[11px] text-mk-faint mt-3 text-right">Sample data</p>
            </div>
          </div>
        </section>

        {/* 03 — CLOSE */}
        <section className="py-14 sm:py-24 bg-mk-surface border-y border-mk-line">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-5">
              <p className="flex items-baseline gap-3">
                <span className="font-mono text-sm font-bold text-mk-accent">03</span>
                <span className="text-xs font-bold uppercase tracking-[0.18em] text-mk-faint">Close</span>
              </p>
              <h2 className="font-serif-display text-3xl sm:text-4xl font-semibold tracking-tight text-mk-ink leading-tight">
                Worked to a closed sale — with every step visible.
              </h2>
              <p className="text-base sm:text-lg text-mk-muted leading-relaxed">
                See the next step behind the status. A lead marked "Qualified" still needs action. Closecraft brings the opportunity's status together with its follow-up context. That is how every lead has an owner, a next action and a recorded outcome: appointment booked, proposal sent, won, or lost with a reason.
              </p>
              <ul className="space-y-2.5 text-sm sm:text-base text-mk-muted">
                <li className="flex gap-2.5"><Check size={18} className="text-mk-accent shrink-0 mt-0.5" /><span>Response times, follow-ups sent and deals won — one dashboard, no spreadsheets.</span></li>
                <li className="flex gap-2.5"><Check size={18} className="text-mk-accent shrink-0 mt-0.5" /><span>Nothing is a black box: every automated action is on the lead&apos;s record.</span></li>
              </ul>
            </div>
            <div>
              <div className="rounded-3xl bg-mk-canvas border border-mk-line p-5 sm:p-6 shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wider text-mk-faint pb-4">Pipeline — this week</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { stage: 'New', cards: ['David — ABC Consulting', 'Aisha B. — asked for a quote'] },
                    { stage: 'Engaged', cards: ['Somtochukwu O. — replied Thursday'] },
                    { stage: 'Qualified', cards: ['Tunde A. — inspection booked'] },
                    { stage: 'Won', cards: ['Proposal accepted — deposit paid'] },
                  ].map((col) => (
                    <div key={col.stage} className="space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-mk-accent">{col.stage}</p>
                      {col.cards.map((card) => (
                        <div key={card} className="rounded-xl bg-mk-surface border border-mk-line px-3 py-2.5 text-xs font-medium text-mk-ink leading-snug">
                          {card}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
                <p className="text-xs text-mk-muted pt-4">Every card carries its next action and the person who owns it.</p>
              </div>
              <p className="text-[11px] text-mk-faint mt-3 text-right">Sample data</p>
            </div>
          </div>
        </section>

        {/* CHOOSE YOUR BUSINESS */}
        <section className="py-14 sm:py-24">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl space-y-4 mb-10">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-mk-accent">Choose Your Business</p>
              <h2 className="font-serif-display text-3xl sm:text-4xl font-semibold tracking-tight text-mk-ink leading-tight">
                Built for businesses that sell through conversation.
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="rounded-3xl bg-mk-surface border border-mk-line p-7 sm:p-8 space-y-4">
                <span className="w-11 h-11 rounded-2xl bg-mk-accent-soft text-mk-accent inline-flex items-center justify-center">
                  <Building2 size={20} />
                </span>
                <h3 className="font-serif-display text-2xl font-semibold text-mk-ink">Real Estate</h3>
                <p className="text-sm sm:text-base text-mk-muted leading-relaxed">
                  Your buyers enquire at midnight and inspect on Saturday. CloseCraft drafts
                  a reply to every property enquiry in minutes for your approval, helps book
                  the inspection, and follows up the people who went quiet after viewing —
                  while you are still on site.
                </p>
                <Link href="/solutions" className="min-h-[48px] inline-flex items-center gap-1.5 text-sm font-semibold text-mk-accent hover:text-mk-accent-strong transition-colors">
                  <span>See CloseCraft for real estate</span>
                  <ArrowRight size={15} />
                </Link>
              </div>
              <div className="rounded-3xl bg-mk-surface border border-mk-line p-7 sm:p-8 space-y-4">
                <span className="w-11 h-11 rounded-2xl bg-mk-accent-soft text-mk-accent inline-flex items-center justify-center">
                  <GraduationCap size={20} />
                </span>
                <h3 className="font-serif-display text-2xl font-semibold text-mk-ink">Education &amp; Training</h3>
                <p className="text-sm sm:text-base text-mk-muted leading-relaxed">
                  Parents and students compare schools fast, and the first school that responds
                  properly usually wins the conversation. CloseCraft drafts admissions replies
                  in minutes for your approval and follows up, politely, until enrolment — or
                  a clear no.
                </p>
                <Link href="/solutions" className="min-h-[48px] inline-flex items-center gap-1.5 text-sm font-semibold text-mk-accent hover:text-mk-accent-strong transition-colors">
                  <span>See CloseCraft for education</span>
                  <ArrowRight size={15} />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* LEAD RECOVERY — the dead-leads story */}
        <section className="py-14 sm:py-24 bg-mk-accent-soft border-y border-mk-line">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-6">
            <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-mk-accent">
              <RotateCcw size={14} />
              <span>Lead Recovery</span>
            </p>
            <h2 className="font-serif-display text-3xl sm:text-4xl font-semibold tracking-tight text-mk-ink leading-tight">
              You paid to get their attention. What happens after they enquire?
            </h2>
            <p className="text-base sm:text-lg text-mk-muted leading-relaxed">
              An interested buyer should not disappear into a spreadsheet or an unanswered message. More leads will not fix a broken follow-up process. CloseCraft imports
              the enquiries you already paid for — from spreadsheets and chat exports — removes
              anyone who opted out, and runs a WhatsApp reactivation campaign with messages you
              approve before anything sends.
            </p>
            <p className="text-sm font-semibold text-mk-ink">
              Campaigns from ₦25,000, priced by contact volume.
            </p>
            <div className="pt-1">
              <Link
                href="/pricing/services"
                className="w-full sm:w-auto min-h-[52px] inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl bg-mk-accent hover:bg-mk-accent-strong text-mk-on-accent font-bold text-base transition-all active:scale-95 group"
              >
                <span>Start Recovering Leads</span>
                <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
              </Link>
            </div>
          </div>
        </section>

        {/* DIGITAL SALES SCHOOL — train the people who close */}
        <DssHomepageSection />

        {/* FAQ */}
        <HomepageFaqSection />

        {/* CLOSING CTA — the single closing call to action */}
        <section className="py-14 sm:py-24 bg-mk-surface border-t border-mk-line">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-6">
            <h2 className="font-serif-display text-3xl sm:text-5xl font-semibold tracking-tight text-mk-ink leading-tight">
              Your next enquiry deserves a drafted reply in minutes.
            </h2>
            <p className="text-base sm:text-lg text-mk-muted leading-relaxed max-w-xl mx-auto">
              Try CloseCraft free for 7 days — from ₦15,000/month after that, priced and
              paid in naira. Connect your ads and your WhatsApp number, and watch every
              enquiry get a reply drafted for your approval, followed up and accounted for.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 pt-1">
              <Link
                href="/signup"
                className="w-full sm:w-auto min-h-[52px] px-8 py-4 rounded-xl bg-mk-accent hover:bg-mk-accent-strong text-mk-on-accent font-bold text-base inline-flex items-center justify-center gap-2 shadow-xl shadow-mk-accent/20 transition-all active:scale-95 group"
              >
                <span>Start My 7-Day Free Trial</span>
                <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
              </Link>
              <button
                type="button"
                onClick={() => openAudit('AUDIT')}
                className="min-h-[48px] px-4 py-3 text-sm font-semibold text-mk-accent hover:text-mk-accent-strong transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Request a Revenue Audit</span>
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
        </section>

        {/* FOOTER (shared) */}
        <MarketingFooter />
      </main>

      {/* Sticky thumb CTA (phones only): one action always reachable.
          Hidden while the audit modal is open; safe-area padded. */}
      {!showAuditModal && (
        <div className="fixed inset-x-0 bottom-0 z-40 lg:hidden bg-mk-surface/95 backdrop-blur-xl border-t border-mk-line px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center gap-3 max-w-xl mx-auto">
            <p className="text-xs leading-tight text-mk-muted shrink-0">
              <span className="block text-sm font-bold text-mk-ink">From ₦15,000/mo</span>
              7-day free trial · no card
            </p>
            <Link
              href="/signup"
              className="flex-1 min-h-[52px] whitespace-nowrap inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-mk-accent hover:bg-mk-accent-strong text-mk-on-accent font-bold text-base shadow-lg shadow-mk-accent/20 transition-all active:scale-95"
            >
              <span>Start free trial</span>
              <ArrowRight size={18} />
            </Link>
          </div>
        </div>
      )}

      {/* INTERACTIVE MODAL: Revenue Audit & Service Assessment */}
      {showAuditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-in fade-in duration-200">
          <div
            className="relative w-full max-w-xl rounded-3xl bg-mk-surface border border-mk-line p-6 sm:p-8 shadow-2xl space-y-6 text-mk-ink max-h-[90vh] overflow-y-auto"
            role="dialog"
            aria-modal="true"
          >
            <div className="flex items-center justify-between pb-3 border-b border-mk-line">
              <div>
                {modalFormType === 'SERVICE_ENQUIRY' ? (
                  <>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-mk-accent-soft text-mk-accent font-bold block mb-1">
                      BUSINESS SALES SERVICE ASSESSMENT
                    </span>
                    <h3 className="text-lg font-bold text-mk-ink">
                      Discuss training for your in-house team or a follow-up system
                    </h3>
                  </>
                ) : (
                  <>
                    <h3 className="text-lg font-bold text-mk-ink">
                      {modalFormType === 'MANAGED_SALES'
                        ? 'Request an Audit, Pilot or Team Sprint Assessment'
                        : 'Show us where follow-up gets difficult.'}
                    </h3>
                    <p className="text-xs text-mk-muted mt-0.5">
                      {modalFormType === 'MANAGED_SALES'
                        ? 'We do not currently supply closers or setters — we train your in-house team and install the follow-up system.'
                        : 'We will review your enquiry volume and recommend the right setup.'}
                    </p>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowAuditModal(false)}
                className="min-w-[48px] min-h-[48px] inline-flex items-center justify-center rounded-lg text-mk-muted hover:text-mk-ink hover:bg-mk-raised transition-colors cursor-pointer shrink-0"
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            {auditSuccess ? (
              <div className="p-4 rounded-2xl bg-mk-accent-soft border border-mk-accent/30 text-mk-ink text-xs sm:text-sm space-y-3">
                <div className="flex items-center gap-2 font-bold text-mk-ink">
                  <CheckCircle2 size={18} className="text-mk-accent" />
                  <span>Request Received</span>
                </div>
                <p>{auditSuccess}</p>
                <div className="flex flex-col sm:flex-row items-center gap-2 pt-2">
                  <Link
                    href={`/audit/results?${new URLSearchParams({
                      volume: calculatorData?.leadVolume || '100',
                      leak: calculatorData?.monthlyLeak || '2500000',
                      speed: calculatorData?.responseTime || '2-4 hours',
                    }).toString()}`}
                    className="w-full sm:w-auto min-h-[48px] px-4 py-3 rounded-xl bg-mk-accent hover:bg-mk-accent-strong text-mk-on-accent text-xs font-bold transition-all text-center inline-flex items-center justify-center gap-1.5"
                    onClick={() => setShowAuditModal(false)}
                  >
                    <span>View Instant Scorecard</span>
                    <ArrowRight size={13} />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setShowAuditModal(false)}
                    className="w-full sm:w-auto min-h-[48px] px-4 py-3 rounded-xl bg-mk-raised text-mk-ink text-xs font-bold hover:bg-mk-line transition-all cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : modalFormType === 'SERVICE_ENQUIRY' ? (
              <form onSubmit={handleServiceSubmit} className="space-y-4">
                {auditError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 text-xs">
                    {auditError}
                  </div>
                )}

                <div className="space-y-1">
                  <label className={labelClass}>Service Interest *</label>
                  <select
                    value={serviceFormData.serviceInterest}
                    onChange={(e) => setServiceFormData((prev) => ({ ...prev, serviceInterest: e.target.value }))}
                    className={inputClass}
                  >
                    <option value="Team training">DSS Team Sprint — train our in-house team</option>
                    <option value="Lead Leak Audit">Lead Leak Audit (₦50,000, credited)</option>
                    <option value="Follow-up setup">Follow-Up Setup (from ₦150,000)</option>
                    <option value="Ads + follow-up pilot">30-Day Ads + Follow-Up Pilot (from ₦250,000 + ad spend)</option>
                    <option value="First Campaign Kit">First Campaign Kit (from ₦100,000)</option>
                    <option value="Placement interest list">Graduate placement interest list (future, conditional)</option>
                    <option value="Help choosing">Help choosing</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className={labelClass}>Full Name *</label>
                  <input
                    type="text"
                    required
                    value={serviceFormData.name}
                    onChange={(e) => setServiceFormData((prev) => ({ ...prev, name: e.target.value }))}
                    placeholder="Your name"
                    className={inputClass}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className={labelClass}>Email Address *</label>
                    <input
                      type="email"
                      required
                      value={serviceFormData.email}
                      onChange={(e) => setServiceFormData((prev) => ({ ...prev, email: e.target.value }))}
                      placeholder="you@company.com"
                      className={inputClass}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className={labelClass}>Phone / WhatsApp</label>
                    <input
                      type="tel"
                      value={serviceFormData.phone}
                      onChange={(e) => setServiceFormData((prev) => ({ ...prev, phone: e.target.value }))}
                      placeholder="+234 800 000 0000"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className={labelClass}>Business Name *</label>
                  <input
                    type="text"
                    required
                    value={serviceFormData.business}
                    onChange={(e) => setServiceFormData((prev) => ({ ...prev, business: e.target.value }))}
                    placeholder="e.g. Apex Logistics Ltd"
                    className={inputClass}
                  />
                </div>

                {serviceFormData.serviceInterest === 'Team training' ? (
                  <>
                    <div className="space-y-1">
                      <label className={labelClass}>Approximate team size *</label>
                      <select
                        value={serviceFormData.teamSize}
                        onChange={(e) => setServiceFormData((prev) => ({ ...prev, teamSize: e.target.value }))}
                        className={inputClass}
                      >
                        <option value="1–3 reps">1–3 reps</option>
                        <option value="4–10 reps">4–10 reps</option>
                        <option value="11–25 reps">11–25 reps</option>
                        <option value="More than 25 reps">More than 25 reps</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className={labelClass}>Main training objective *</label>
                      <select
                        value={serviceFormData.trainingObjective}
                        onChange={(e) => setServiceFormData((prev) => ({ ...prev, trainingObjective: e.target.value }))}
                        className={inputClass}
                      >
                        <option value="Qualification and appointment setting">Qualification and appointment setting</option>
                        <option value="Sales closing and objection handling">Sales closing and objection handling</option>
                        <option value="Full sales cycle development">Full sales cycle development</option>
                      </select>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="space-y-1">
                      <label className={labelClass}>What does your business sell? *</label>
                      <input
                        type="text"
                        value={serviceFormData.whatYouSell}
                        onChange={(e) => setServiceFormData((prev) => ({ ...prev, whatYouSell: e.target.value }))}
                        placeholder="e.g. Enterprise software / Commercial solar installations"
                        className={inputClass}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className={labelClass}>Approximate workload / monthly enquiries *</label>
                      <select
                        value={serviceFormData.workloadVolume}
                        onChange={(e) => setServiceFormData((prev) => ({ ...prev, workloadVolume: e.target.value }))}
                        className={inputClass}
                      >
                        <option value="Fewer than 50">Fewer than 50 enquiries / month</option>
                        <option value="50–199">50–199 enquiries / month</option>
                        <option value="200–500">200–500 enquiries / month</option>
                        <option value="500+">500+ enquiries / month</option>
                      </select>
                    </div>
                  </>
                )}

                <div className="space-y-1">
                  <label className={labelClass}>Brief description of your need *</label>
                  <textarea
                    required
                    rows={3}
                    value={serviceFormData.needDescription}
                    onChange={(e) => setServiceFormData((prev) => ({ ...prev, needDescription: e.target.value }))}
                    placeholder="Tell us what you are looking to achieve..."
                    className={`${inputClass} resize-none`}
                  />
                </div>

                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAuditModal(false)}
                    className="min-h-[48px] px-4 py-3 rounded-xl bg-mk-raised hover:bg-mk-line text-mk-ink text-sm font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={auditBusy}
                    className="min-h-[48px] px-6 py-3 rounded-xl bg-mk-accent hover:bg-mk-accent-strong text-mk-on-accent text-sm font-bold transition-all disabled:opacity-50 cursor-pointer"
                  >
                    {auditBusy ? 'Submitting...' : 'Submit Service Enquiry'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleAuditSubmit} className="space-y-4">
                {calculatorData && (
                  <div className="p-3.5 rounded-2xl bg-mk-accent-soft border border-mk-accent/30 text-xs text-mk-ink space-y-1">
                    <div className="flex items-center gap-1.5 font-bold text-mk-accent">
                      <span>Calculated Leakage Estimate</span>
                    </div>
                    <p className="text-[11px] text-mk-muted leading-relaxed">
                      Based on your calculator inputs ({calculatorData.leadVolume}, {calculatorData.responseTime}), your business is losing an estimated <strong className="text-rose-500 font-mono font-bold">{calculatorData.monthlyLeak}/month</strong> to delayed follow-up.
                    </p>
                  </div>
                )}

                {auditError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 text-xs">
                    {auditError}
                  </div>
                )}

                <div className="space-y-2">
                  <label className={labelClass}>
                    Monthly Inbound Enquiry Volume:
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {['Fewer than 20', '20–49', '50–199', '200 or more'].map((vol) => (
                      <label
                        key={vol}
                        className="flex items-center justify-center min-h-[48px] p-2 rounded-xl bg-mk-canvas border border-mk-line hover:border-mk-accent cursor-pointer text-xs font-medium text-center text-mk-ink has-[:checked]:border-mk-accent has-[:checked]:bg-mk-accent-soft"
                      >
                        <input
                          type="radio"
                          name="leadVolume"
                          value={vol}
                          defaultChecked={vol === '50–199'}
                          className="sr-only"
                        />
                        <span>{vol}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <label className={labelClass}>Business Name *</label>
                  <input
                    type="text"
                    name="company"
                    required
                    placeholder="e.g. Apex Logistics Ltd"
                    className={inputClass}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className={labelClass}>Your Name *</label>
                    <input
                      type="text"
                      name="name"
                      required
                      placeholder="Alex Okoro"
                      className={inputClass}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className={labelClass}>Email Address *</label>
                    <input
                      type="email"
                      name="email"
                      required
                      placeholder="alex@apex.com"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className={labelClass}>WhatsApp / Phone *</label>
                  <input
                    type="tel"
                    name="phone"
                    required
                    placeholder="+234 800 000 0000"
                    className={inputClass}
                  />
                </div>

                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAuditModal(false)}
                    className="min-h-[48px] px-4 py-3 rounded-xl bg-mk-raised hover:bg-mk-line text-mk-ink text-sm font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={auditBusy}
                    className="min-h-[48px] px-6 py-3 rounded-xl bg-mk-accent hover:bg-mk-accent-strong text-mk-on-accent text-sm font-bold transition-all disabled:opacity-50 cursor-pointer shadow-lg shadow-mk-accent/25"
                  >
                    {auditBusy ? 'Submitting...' : 'Request My Revenue Audit'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * A faithful render of the real CloseCraft workspace dashboard — the
 * priority-first layout the SaaS ships (Phase 4): a "needs attention"
 * list with each lead's next action, over a compact pipeline. Rendered
 * in code (not an image) so it follows the light/dark theme, and
 * labelled as demo data: the names and numbers are samples, never
 * presented as customer results.
 */
function DashboardPreview() {
  return (
    <div className="max-w-5xl mx-auto">
      <div className="flex justify-center pb-4">
        <span className="text-[10px] font-mono font-bold uppercase tracking-widest px-2.5 py-1 rounded-full bg-mk-accent-soft text-mk-accent border border-mk-line">
          DEMO DATA — SAMPLE WORKSPACE
        </span>
      </div>
      <div className="rounded-3xl bg-mk-surface border border-mk-line shadow-2xl overflow-hidden text-left">
        {/* Window chrome */}
        <div className="flex items-center gap-2 px-5 py-3 border-b border-mk-line bg-mk-canvas">
          <span className="w-2.5 h-2.5 rounded-full bg-mk-line" />
          <span className="w-2.5 h-2.5 rounded-full bg-mk-line" />
          <span className="w-2.5 h-2.5 rounded-full bg-mk-line" />
          <span className="ml-3 text-[11px] font-mono text-mk-faint">app.closecrafthq.com</span>
        </div>
        <div className="flex">
          {/* Sidebar (hidden on small screens, like the app's own shell) */}
          <div className="hidden md:flex flex-col w-48 shrink-0 border-r border-mk-line bg-mk-canvas px-3 py-4 space-y-1">
            {[
              { icon: Inbox, label: 'Overview', active: true },
              { icon: MessageCircle, label: 'Inbox', active: false },
              { icon: ListTodo, label: 'Pipeline', active: false },
              { icon: Bell, label: 'Follow-ups', active: false },
            ].map((item) => (
              <span
                key={item.label}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold ${
                  item.active ? 'bg-mk-accent-soft text-mk-accent' : 'text-mk-muted'
                }`}
              >
                <item.icon size={14} />
                {item.label}
              </span>
            ))}
            <span className="mt-auto pt-4">
              <span className="block text-center text-[10px] font-bold uppercase tracking-wide px-2 py-1.5 rounded-lg border border-mk-line text-mk-muted">
                7-Day Starter Trial
              </span>
            </span>
          </div>
          {/* Main panel */}
          <div className="flex-1 min-w-0 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <p className="font-serif-display text-lg sm:text-xl font-semibold text-mk-ink">Needs your attention</p>
              <span className="text-[11px] font-semibold text-mk-muted">Tuesday · Lagos</span>
            </div>
            <div className="rounded-2xl border border-mk-line bg-mk-canvas px-4 py-4 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="w-8 h-8 rounded-full bg-mk-accent text-mk-on-accent inline-flex items-center justify-center text-xs font-bold">D</span>
                <span className="text-sm font-bold text-mk-ink">David — ABC Consulting</span>
                <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 border border-amber-500/30">
                  Active (32m waiting)
                </span>
              </div>
              <p className="text-xs text-mk-muted">
                <span className="font-bold text-mk-ink">Next step:</span> Schedule Discovery Call & confirm commercial scope
              </p>
              <div className="flex gap-2 pt-1">
                <span className="text-[11px] font-bold px-3 py-1.5 rounded-lg bg-mk-accent text-mk-on-accent">Reply on WhatsApp</span>
                <span className="text-[11px] font-semibold px-3 py-1.5 rounded-lg border border-mk-line text-mk-muted">Assign to me</span>
              </div>
            </div>
            <div className="rounded-2xl border border-mk-line bg-mk-canvas px-4 py-4 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="w-8 h-8 rounded-full bg-mk-accent-soft text-mk-accent inline-flex items-center justify-center text-xs font-bold">S</span>
                <span className="text-sm font-bold text-mk-ink">Somtochukwu O.</span>
                <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 border border-emerald-500/30">
                  Replied · 12m ago
                </span>
              </div>
              <p className="text-xs text-mk-muted">
                <span className="font-bold text-mk-ink">Next step:</span> Send the proposal and confirm a start date
              </p>
            </div>
            <div className="grid grid-cols-4 gap-2.5 pt-1">
              {[
                { stage: 'New', count: '12' },
                { stage: 'Engaged', count: '8' },
                { stage: 'Qualified', count: '5' },
                { stage: 'Won', count: '3' },
              ].map((s) => (
                <div key={s.stage} className="rounded-xl bg-mk-canvas border border-mk-line px-1 sm:px-3 py-2.5 text-center min-w-0">
                  <p className="font-serif-display text-lg font-semibold text-mk-ink leading-none">{s.count}</p>
                  <p className="text-[10px] font-bold uppercase tracking-normal sm:tracking-wide text-mk-faint pt-1 truncate">{s.stage}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
