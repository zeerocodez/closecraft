'use client';

import React, { useState, FormEvent } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowRight,
  X,
  CheckCircle2,
  MessageCircle,
  Check
} from 'lucide-react';

import HomepageFaqSection from '@/components/landing/HomepageFaqSection';
import { BundlePricingSection } from '@/components/landing/BundlePricingSection';
import MarketingHeader from '@/components/marketing/MarketingHeader';
import MarketingFooter from '@/components/marketing/MarketingFooter';
import LandingRetention, { TEARDOWN_DRAFT_KEY, markTeardownStarted, markTeardownSubmitted } from '@/components/landing/LandingRetention';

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
/**
 * CTA instrumentation for iteration (v1, 29 Dec 2026): every teardown
 * click fires GA4 + Meta Pixel events with its page location, and the
 * prefilled WhatsApp text carries a ref code so enquiries can be
 * attributed even without analytics access. No-ops when GA/Pixel env
 * vars are unset. Learn: which location converts, teardown→call rate.
 */
function trackTeardown(location: string) {
  try {
    const w = window as any;
    if (typeof w.gtag === 'function') {
      w.gtag('event', 'generate_lead', { event_category: 'teardown', event_label: location, method: 'whatsapp' });
    }
    if (typeof w.fbq === 'function') {
      w.fbq('trackCustom', 'TeardownClick', { location });
    }
  } catch { /* analytics must never block the CTA */ }
}

const teardownHref = (location: string) =>
  `https://wa.me/2349026365853?text=${encodeURIComponent(`Hello CloseCraft, I want the free Lead Leak Teardown (ref: ${location})`)}`;

export default function LandingClientWrapper({ eco, flags }: LandingClientWrapperProps) {
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [modalFormType, setModalFormType] = useState<'AUDIT' | 'TEARDOWN' | 'MANAGED_SALES' | 'SERVICE_ENQUIRY'>('AUDIT');
  const [calculatorData, setCalculatorData] = useState<{ leadVolume: string; monthlyLeak: string; responseTime: string } | null>(null);
  const [auditBusy, setAuditBusy] = useState(false);
  const [auditSuccess, setAuditSuccess] = useState<string | null>(null);
  const [auditError, setAuditError] = useState<string | null>(null);
  // Teardown draft autosave: answers survive closing the modal or leaving
  // the page, stored only on the visitor's own device, cleared on submit.
  const [teardownDraft, setTeardownDraft] = useState<Record<string, string>>({});
  const [draftRestored, setDraftRestored] = useState(false);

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
    type: 'AUDIT' | 'TEARDOWN' | 'MANAGED_SALES' = 'AUDIT',
    calcData?: { leadVolume: string; monthlyLeak: string; responseTime: string }
  ) => {
    setModalFormType(type);
    if (calcData) {
      setCalculatorData(calcData);
    }
    setAuditSuccess(null);
    setAuditError(null);
    if (type === 'TEARDOWN' || type === 'AUDIT') {
      markTeardownStarted();
      try {
        const raw = window.localStorage.getItem(TEARDOWN_DRAFT_KEY);
        const draft = raw ? JSON.parse(raw) : {};
        setTeardownDraft(draft && typeof draft === 'object' ? draft : {});
        setDraftRestored(!!raw && Object.keys(draft).length > 0);
      } catch {
        setTeardownDraft({});
        setDraftRestored(false);
      }
    }
    setShowAuditModal(true);
  };

  const saveTeardownDraft = (form: HTMLFormElement) => {
    try {
      const data = Object.fromEntries(new FormData(form).entries());
      const draft: Record<string, string> = {};
      for (const [k, v] of Object.entries(data)) if (typeof v === 'string' && v) draft[k] = v;
      window.localStorage.setItem(TEARDOWN_DRAFT_KEY, JSON.stringify(draft));
      setTeardownDraft(draft);
    } catch { /* storage unavailable: form still works */ }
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

  async function handleAuditSubmit(event: FormEvent<HTMLFormElement>, overrideFormType?: 'AUDIT' | 'TEARDOWN' | 'MANAGED_SALES') {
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
          utmSource: new URLSearchParams(window.location.search).get('utm_source') || undefined,
          utmMedium: new URLSearchParams(window.location.search).get('utm_medium') || undefined,
          utmCampaign: new URLSearchParams(window.location.search).get('utm_campaign') || undefined,
          ref: new URLSearchParams(window.location.search).get('ref') || undefined,
        }),
      });

      const responseJson = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(responseJson.error || 'Failed to submit request. Please try again.');
      }

      if (modalFormType === 'TEARDOWN' || modalFormType === 'AUDIT') {
        markTeardownSubmitted();
        setTeardownDraft({});
        setDraftRestored(false);
      }
      setAuditSuccess(
        modalFormType === 'TEARDOWN'
          ? 'Your free Lead Leak Teardown is booked in. We will review your Page, site and ads publicly, then WhatsApp you to arrange a 15-minute call with your 3 biggest leaks. Prefer to start now? Use the WhatsApp button below.'
          : modalFormType === 'AUDIT'
          ? 'Your free Lead Leak Teardown is booked in. We will review your Page, site and ads publicly, then WhatsApp you to arrange a 15-minute call with your 3 biggest leaks.'
          : modalFormType === 'MANAGED_SALES'
          ? 'Your request has been received. Our team will contact you to review your volume and recommend the right next step — teardown, setup, pilot or Team Sprint.'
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
    const isExecutionService = ['Ads + follow-up pilot', 'Follow-up setup'].includes(serviceFormData.serviceInterest);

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
      <MarketingHeader onServiceEnquiry={openServiceEnquiry} onOpenAudit={() => openAudit('TEARDOWN')} />

      <main className="pt-20">
        {/* HERO — scroll-stopping: outcome + guarantee + price + CTA + image above the fold */}
        <section id="hero" className="relative overflow-hidden border-b border-mk-line bg-mk-canvas">
          <div aria-hidden="true" className="pointer-events-none absolute -right-32 -top-24 h-[30rem] w-[30rem] rounded-full bg-mk-accent-soft blur-3xl opacity-80" />
          <div aria-hidden="true" className="pointer-events-none absolute -left-40 bottom-0 h-[22rem] w-[22rem] rounded-full bg-mk-accent-soft blur-3xl opacity-50" />
          <div className="relative mx-auto max-w-7xl px-5 pb-12 pt-8 sm:px-8 sm:pb-16 sm:pt-12 lg:px-12 lg:pb-20 lg:pt-14">
            <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
              <div className="space-y-6 lg:col-span-7 motion-safe:animate-[fadeInUp_.8s_cubic-bezier(.2,.8,.2,1)_both]">
                <h1 className="max-w-3xl font-serif-display text-[2.9rem] font-semibold leading-[0.95] tracking-[-0.035em] text-mk-ink sm:text-7xl lg:text-[5rem]">
                  20 qualified <span className="italic text-mk-accent">booked calls</span> in 30 days — or we work free.
                </h1>
                <p className="max-w-2xl text-base leading-relaxed text-mk-muted sm:text-xl">
                  Your enquiries should become booked calls. We build the system that gets them there. No Page, Instagram or ad account? We set them up with you, in your name, subject to Meta approval and the documents only you can provide. We build your landing page and launch Meta ads; every enquiry is acknowledged instantly, a named human replies within 15 minutes in coverage, qualified against signed criteria, and booked when it qualifies. <strong className="font-semibold text-mk-ink">You own every asset — and you close the sale.</strong>
                </p>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <a href="#teardown" onClick={(e) => { e.preventDefault(); trackTeardown('hero'); openAudit('TEARDOWN'); }} data-cta-location="hero" target="_blank" rel="noopener noreferrer" className="group inline-flex min-h-[60px] w-full items-center justify-center gap-2 rounded-full bg-mk-accent px-8 py-4 text-center text-base font-bold text-mk-on-accent shadow-xl shadow-mk-accent/25 transition-all hover:bg-mk-accent-strong active:scale-[0.98] sm:w-auto sm:text-lg">
                    <MessageCircle size={20} /><span>Get My Free Lead Leak Teardown</span><ArrowRight size={20} className="transition-transform group-hover:translate-x-1" />
                  </a>
                </div>
                <div className="grid gap-px overflow-hidden rounded-2xl border border-mk-line bg-mk-line sm:grid-cols-2">
                  <div className="bg-mk-surface p-5">
                    <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-mk-accent">The guarantee</p>
                    <p className="mt-2 text-base font-bold leading-snug text-mk-ink">20 qualified booked calls in 30 days from ads-live — or we work free for up to 30 more days until delivered.</p>
                    <p className="mt-2 text-xs leading-relaxed text-mk-muted">Conditions: proven offer, ticket ₦150,000+ / $750+, margin and close-rate maths checked in the free teardown, you fund at least ₦150,000 / $500 ad spend paid directly to Meta. Then pro-rata fee credit. Caps: 1 offer, 1 location, 150 leads; calendar capacity and 48-hour approvals required; clock pauses as agreed in writing. Built in Nigeria, working with WhatsApp-first businesses in Nigeria and internationally — USD by invoice, route confirmed on your invoice.</p>
                  </div>
                  <div className="bg-mk-ink p-5 text-mk-canvas">
                    <p className="text-[11px] font-bold uppercase tracking-[0.2em] opacity-70">30-Day Sprint</p>
                    <p className="mt-2 font-serif-display text-4xl font-semibold tracking-tight">₦150,000 / $599 <span className="font-sans text-sm font-bold text-mk-accent">Nigeria / international</span></p>
                    <p className="mt-2 text-xs leading-relaxed opacity-80"><strong>30-Day Qualified Pipeline Sprint: ₦150,000 Nigeria / $599 international</strong> · tailored to your offer, criteria, catalogue and tone · starts with the free Lead Leak Teardown.</p>
                  </div>
                </div>
                <p className="max-w-2xl text-xs leading-relaxed text-mk-muted sm:text-sm">Not a regular ads agency: we answer, qualify and book — not just run ads. You own the assets · Ad money goes direct to Meta · Daily scoreboard · No case-study theatre — proof is built in the open. Built in Nigeria, working with WhatsApp-first businesses in Nigeria and internationally, in agreed coverage hours (Africa/Lagos, UTC+1) stated in your timezone before you pay.</p>
              </div>
              <figure className="relative mx-auto w-full max-w-[26rem] lg:col-span-5 lg:max-w-none motion-safe:animate-[fadeInUp_.9s_cubic-bezier(.2,.8,.2,1)_.12s_both]">
                <div aria-hidden="true" className="absolute -left-4 top-8 hidden h-full w-full rounded-t-[12rem] border border-mk-accent/30 sm:block" />
                <div className="relative overflow-hidden rounded-t-[10rem] rounded-b-[1.75rem] bg-mk-accent-soft shadow-2xl shadow-mk-ink/10">
                  <Image src="/images/closecraft-premium-hero.webp" alt="Premium clinic owner holding a phone in an elegant reception" width={1080} height={1350} priority sizes="(max-width: 1024px) 92vw, 40vw" className="aspect-[4/3] h-auto w-full object-cover object-top sm:aspect-[4/5] lg:max-h-[36rem]" />
                </div>
                <figcaption className="relative mx-4 -mt-10 flex items-center justify-between gap-4 rounded-2xl border border-mk-line bg-mk-surface/95 px-3 py-4 sm:px-5 shadow-xl shadow-mk-ink/10 backdrop-blur sm:mx-8">
                  <span><span className="block text-[10px] font-bold uppercase tracking-[0.2em] text-mk-faint">Signature mechanism</span><span className="mt-1 block font-serif-display text-lg font-semibold text-mk-ink">The Click-to-Call System</span></span>
                  <span className="shrink-0 rounded-full bg-mk-accent-soft px-3 py-1.5 text-xs font-bold text-mk-accent">Ad → Booked</span>
                </figcaption>
              </figure>
            </div>
            <ol aria-label="Click to call path" className="mt-12 grid grid-cols-2 border-t border-mk-line sm:grid-cols-3 lg:grid-cols-5">
              {[['01','Capture'],['02','Respond in minutes'],['03','Qualify'],['04','Book'],['05','Scoreboard']].map(([n,t]) => (
                <li key={n} className="relative border-b border-r border-mk-line px-4 py-5 last:border-r-0 sm:px-6 lg:border-b-0">
                  <span aria-hidden="true" className="absolute -top-[5px] left-4 h-2.5 w-2.5 rounded-full bg-mk-accent ring-4 ring-mk-canvas sm:left-6" />
                  <span className="font-mono text-xs font-bold text-mk-accent">{n}</span>
                  <span className="mt-1 block text-sm font-bold text-mk-ink sm:text-base">{t}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* PAIN */}
        <section className="bg-mk-surface py-16 sm:py-24">
          <div className="mx-auto grid max-w-7xl gap-8 px-5 sm:px-8 lg:grid-cols-12 lg:px-12">
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-mk-accent lg:col-span-3">The leak</p>
            <div className="space-y-6 lg:col-span-9">
            <h2 className="max-w-4xl font-serif-display text-4xl font-semibold leading-[1.02] tracking-tight text-mk-ink sm:text-6xl">Ads are not your problem. The leak after the click is.</h2>
            <p className="max-w-3xl text-base leading-relaxed text-mk-muted sm:text-xl">
              Enquiries land on one person&apos;s phone. Replies take hours. Nobody qualifies,
              nobody books, nobody follows up. You paid for attention — then watched it go cold.
              We take over the whole path from ad click to booked call.
            </p>
            <div className="grid gap-px overflow-hidden rounded-3xl border border-mk-line bg-mk-line md:grid-cols-3">
              {[
                ['The phone is busy', 'A paid enquiry waits behind personal chats, meetings and closing time. By the time someone replies, the buyer has messaged a competitor.'],
                ['Every reply starts again', 'No signed criteria, catalogue or context. Your team asks the same questions, guesses at price, and cannot tell a serious buyer from a curious chat.'],
                ['Nobody owns the next step', 'No assigned responder, booking link, reminder or follow-up clock. The lead is not rejected — it simply disappears in silence.'],
              ].map(([t, d]) => (
                <article key={t} className="bg-mk-canvas p-6 space-y-2">
                  <h3 className="font-serif-display text-xl font-semibold text-mk-ink">{t}</h3>
                  <p className="text-sm leading-relaxed text-mk-muted">{d}</p>
                </article>
              ))}
            </div>
            </div>
          </div>
        </section>

        {/* MECHANISM */}
        <section id="how-it-works" className="scroll-mt-20 py-16 sm:py-28">
          <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
            <div className="mb-12 max-w-3xl space-y-4">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-mk-accent">How it works</p>
              <h2 className="font-serif-display text-4xl font-semibold leading-[1.02] tracking-tight text-mk-ink sm:text-6xl">Three steps. We do the work.</h2>
            </div>
            <div className="grid grid-cols-1 border-t border-mk-line md:grid-cols-3">
              {[
                { n: '01', t: 'We build the foundation', d: 'Facebook Page, Instagram, ad account, pixel, landing page and funnel — set up with you in your name, owned by you, subject to Meta approval and the documents/access only you can provide. If Meta blocks an asset, the clock pauses and we agree the fallback in writing. CloseCraft gets revocable partner access only.' },
                { n: '02', t: 'We launch and manage ads', d: 'Meta campaign, creative and copy built for one offer and one audience, with tracking, daily optimisation and kill/scale rules agreed before spend.' },
                { n: '03', t: 'We qualify and book', d: 'Every WhatsApp enquiry gets an instant acknowledgement, then a named human reply within 15 minutes in coverage. AI drafts; the human sends. We qualify against criteria you sign off, book when a prospect qualifies, remind, and report daily.' },
              ].map((s) => (
                <div key={s.n} className="space-y-4 border-b border-mk-line py-8 md:border-b-0 md:border-r md:px-8 md:first:pl-0 md:last:border-r-0 md:last:pr-0">
                  <p className="font-serif-display text-6xl font-semibold leading-none text-mk-accent/25">{s.n}</p>
                  <h3 className="font-serif-display text-2xl font-semibold text-mk-ink">{s.t}</h3>
                  <p className="text-sm sm:text-base text-mk-muted leading-relaxed">{s.d}</p>
                </div>
              ))}
            </div>
            <div className="mt-10 rounded-3xl border border-mk-accent/30 bg-mk-accent-soft p-6 sm:p-8">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-mk-accent">Coverage, defined</p>
              <h3 className="mt-2 font-serif-display text-2xl font-semibold text-mk-ink">Instant acknowledgement. Human reply within 15 minutes.</h3>
              <div className="mt-4 grid gap-4 text-sm leading-relaxed text-mk-muted sm:grid-cols-3 sm:text-base">
                <p><strong className="text-mk-ink">Agreed hours, in writing.</strong> Coverage hours are agreed with you in writing before launch (Africa/Lagos, UTC+1, stated in your timezone) with a named responder — never a vague promise, and no under-a-minute human claim.</p>
                <p><strong className="text-mk-ink">Two clocks, measured honestly.</strong> A pre-approved acknowledgement goes out instantly so nobody waits in silence. The human clock then runs to the first human-sent reply — target within 15 minutes in coverage, escalating to backup at 10 minutes and a manager at 15.</p>
                <p><strong className="text-mk-ink">Outside coverage.</strong> The instant acknowledgement still lands, sets expectations, and the enquiry is captured and assigned — first human reply at the start of the next coverage window. Reply times show on your daily dashboard.</p>
              </div>
            </div>
          </div>
        </section>

        {/* TEAM INBOX / OWNERSHIP / GUARDRAILS — proof you can inspect */}
        <section className="border-y border-mk-line bg-mk-ink py-16 text-mk-canvas sm:py-24">
          <div className="mx-auto grid max-w-7xl gap-12 px-5 sm:px-8 lg:grid-cols-12 lg:px-12">
            <div className="space-y-6 lg:col-span-5">
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-mk-accent">Inside the system</p>
              <h2 className="font-serif-display text-4xl font-semibold leading-[1.02] tracking-tight sm:text-5xl">One team inbox. <span className="text-mk-accent">Nothing goes cold in silence.</span></h2>
              <p className="text-base leading-relaxed opacity-75 sm:text-lg">Every enquiry lands in one place with an owner, a reply clock and a next step. AI drafts; a named human reviews, sends and books. You see the same scoreboard we do.</p>
              <ul className="space-y-3 text-sm sm:text-base">
                <li className="flex gap-3"><Check size={18} className="mt-0.5 shrink-0 text-mk-accent" /><span><strong>Client ownership:</strong> Page, Instagram, ad account, pixel, funnel and data are yours. Revocable partner access only.</span></li>
                <li className="flex gap-3"><Check size={18} className="mt-0.5 shrink-0 text-mk-accent" /><span><strong>Guardrails:</strong> signed qualification criteria, STOP honoured, no cold WhatsApp blasts, only the pre-approved instant acknowledgement sends automatically — every substantive reply is human-sent.</span></li>
                <li className="flex gap-3"><Check size={18} className="mt-0.5 shrink-0 text-mk-accent" /><span><strong>Proof, daily:</strong> enquiries, reply time, qualified, booked, showed — with denominators. Ad spend is reconciled from Ads Manager and shown as not yet measured until reconciled, never guessed.</span></li>
              </ul>
            </div>
            <div className="lg:col-span-7">
              <div className="overflow-hidden rounded-[1.75rem] border border-white/15 bg-mk-surface text-mk-ink shadow-2xl">
                <div className="flex items-center justify-between border-b border-mk-line px-5 py-4">
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-mk-faint">Team inbox</p>
                  <span className="rounded-full bg-mk-accent-soft px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-mk-accent">Demo data</span>
                </div>
                {[['New enquiry','Capture · owner assigned','Assigned'],['Acknowledged instantly','Respond · human follows within 15 min','Instant'],['Criteria checked','Qualify · signed rules','Qualified'],['Appointment set','Book · reminder queued','Booked'],['Daily scoreboard','Proof · denominators shown','Live']].map(([a,b,c]) => (
                  <div key={a} className="grid grid-cols-[1fr_auto] items-center gap-4 border-b border-mk-line px-5 py-4 last:border-b-0 sm:grid-cols-[1.2fr_1fr_auto]">
                    <p className="font-serif-display text-lg font-semibold">{a}</p>
                    <p className="hidden text-sm text-mk-muted sm:block">{b}</p>
                    <span className="rounded-full border border-mk-line px-3 py-1 text-xs font-bold text-mk-accent">{c}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* TAILORED JOURNEY — competitor journey/use-case structure, honest DFY proof */}
        <section className="py-16 sm:py-24">
          <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12 space-y-10">
            <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
              <div className="space-y-4 lg:col-span-8">
                <p className="text-xs font-bold uppercase tracking-[0.22em] text-mk-accent">Tailored to your business</p>
                <h2 className="font-serif-display text-3xl sm:text-5xl font-semibold tracking-tight text-mk-ink leading-tight">Not a generic bot. Your offer, criteria, catalogue and tone.</h2>
                <p className="max-w-3xl text-base sm:text-lg leading-relaxed text-mk-muted">Different tenants sell different things, so every response is built around your business: what you sell, what it costs, who qualifies, what must never be promised, and how your customers should be spoken to. AI drafts from those signed facts; a named human sends.</p>
              </div>
              <p className="rounded-2xl border border-mk-accent/30 bg-mk-accent-soft p-5 text-sm leading-relaxed text-mk-ink lg:col-span-4"><strong>Illustrative setups below.</strong> They show how the system is configured — they are not client results or sector guarantees.</p>
            </div>

            <ol aria-label="From enquiry to proved booked call" className="grid gap-px overflow-hidden rounded-3xl border border-mk-line bg-mk-line sm:grid-cols-2 lg:grid-cols-5">
              {[
                ['01', 'Capture', 'Ad, landing page and WhatsApp enquiry arrive with source attribution — not screenshots and guesswork.'],
                ['02', 'Respond', 'Instant acknowledgement first, so nobody waits in silence. One assigned responder owns the thread; AI prepares a tailored draft and the human reviews and sends within 15 minutes in coverage.'],
                ['03', 'Qualify', 'Signed questions check need, budget, timeline and decision-maker. Your catalogue, photos and videos answer with real prices.'],
                ['04', 'Book', 'Qualified prospects get a real slot, confirmation and reminders. No-shows enter a bounded follow-up path.'],
                ['05', 'Prove', 'Daily scoreboard shows spend, enquiries, reply time, qualified, booked and showed — with denominators.'],
              ].map(([n, t, d]) => (
                <li key={n} className="bg-mk-surface p-6 space-y-3">
                  <p className="font-mono text-xs font-bold text-mk-accent">{n}</p>
                  <h3 className="font-serif-display text-2xl font-semibold text-mk-ink">{t}</h3>
                  <p className="text-sm leading-relaxed text-mk-muted">{d}</p>
                </li>
              ))}
            </ol>

            <div className="grid gap-5 lg:grid-cols-3">
              {[
                {
                  title: 'Clinic or specialist practice',
                  asks: 'Treatment need, location, budget range and preferred time.',
                  sends: 'Treatment catalogue, price guidance you approved, preparation media and consultation slots.',
                  books: 'A qualified consultation — without diagnosing or promising an outcome.',
                },
                {
                  title: 'Education or training provider',
                  asks: 'Programme, start date, budget and who decides.',
                  sends: 'Course catalogue, fees, timetable and a short explainer video.',
                  books: 'An admissions call — without guaranteeing admission, a visa or a pass.',
                },
                {
                  title: 'Property or professional service',
                  asks: 'Location or service needed, budget, timeline and authority to proceed.',
                  sends: 'Listing or service pack, approved fees, photos and documents the prospect requested.',
                  books: 'A viewing or consultation with the right person, reminded before the slot.',
                },
              ].map((item) => (
                <article key={item.title} className="rounded-3xl border border-mk-line bg-mk-surface p-6 sm:p-7 space-y-4">
                  <h3 className="font-serif-display text-2xl font-semibold text-mk-ink">{item.title}</h3>
                  <dl className="space-y-3 text-sm leading-relaxed">
                    <div><dt className="font-bold text-mk-ink">We ask</dt><dd className="text-mk-muted">{item.asks}</dd></div>
                    <div><dt className="font-bold text-mk-ink">We send</dt><dd className="text-mk-muted">{item.sends}</dd></div>
                    <div><dt className="font-bold text-mk-ink">We book</dt><dd className="text-mk-muted">{item.books}</dd></div>
                  </dl>
                </article>
              ))}
            </div>

            <div className="grid gap-px overflow-hidden rounded-3xl border border-mk-line bg-mk-line md:grid-cols-2">
              <div className="bg-mk-ink p-6 sm:p-8 text-mk-canvas space-y-3">
                <h3 className="font-serif-display text-2xl font-semibold">Built for you if</h3>
                <p className="text-sm sm:text-base leading-relaxed opacity-80">Your offer is proven, your ticket is ₦150,000 / $750 or more, you can fund ads directly to Meta, and you — or a named closer on your team — can take and close the booked calls. You want the system built and run — not another dashboard to operate.</p>
              </div>
              <div className="bg-mk-surface p-6 sm:p-8 space-y-3">
                <h3 className="font-serif-display text-2xl font-semibold text-mk-ink">Not for you if</h3>
                <p className="text-sm sm:text-base leading-relaxed text-mk-muted">You sell low-ticket impulse products, have nobody who can take and close booked calls, want cold WhatsApp blasts, or expect us to supply your setter or closer. We do not supply setters or closers — we train your in-house team. We will say so in the free teardown.</p>
              </div>
            </div>

            <ol aria-label="CloseCraft setup path" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ['1', 'Free teardown', 'We find the three biggest leaks in your current path.'],
                ['2', 'Fit check and sign-off', 'Maths, criteria, catalogue, tone and guardrails agreed in writing.'],
                ['3', 'Build and ads-live', 'Assets, funnel, ads, inbox and booking go live in your name.'],
                ['4', 'Scoreboard and improve', 'Daily proof, weekly decisions, creative killed or scaled on booked-call cost.'],
              ].map(([n, t, d]) => (
                <li key={n} className="flex gap-4 rounded-2xl border border-mk-line bg-mk-canvas p-5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-mk-accent font-bold text-mk-on-accent">{n}</span>
                  <span><strong className="block text-mk-ink">{t}</strong><span className="mt-1 block text-sm leading-relaxed text-mk-muted">{d}</span></span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* DELIVERABLES + PRICING */}
        <section className="py-16 sm:py-24 bg-mk-surface border-y border-mk-line">
          <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12 grid grid-cols-1 lg:grid-cols-2 gap-10 items-start">
            <div className="space-y-5">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-mk-accent">Foundation services — done for you</p>
              <h2 className="font-serif-display text-3xl sm:text-4xl font-semibold tracking-tight text-mk-ink">Foundation services. Everything between the ad and the booked call.</h2>
              <ul className="space-y-2.5 text-sm sm:text-base text-mk-muted">
                {['Page, Instagram and ad-account setup (yours, not ours)','Landing page and funnel for one offer','Meta ads: creative, copy, audiences, tracking','WhatsApp qualification and appointment booking','Reminders inside the 24-hour WhatsApp window; template reminders outside it once Meta approves the template on your number; no-show follow-up and daily dashboard','Weekly scorecard with real denominators'].map((item) => (
                  <li key={item} className="flex gap-2.5"><Check size={18} className="text-mk-accent shrink-0 mt-0.5" /><span>{item}</span></li>
                ))}
              </ul>
              <div className="rounded-2xl border border-mk-accent/40 bg-mk-accent-soft p-5 space-y-2">
                <p className="text-sm font-bold text-mk-ink">Who closes? You do — this is a requirement, not a detail.</p>
                <p className="text-sm leading-relaxed text-mk-muted">Every client must have a closer: the owner, or a named member of your team who takes the booked calls and closes the sale. We qualify, book, remind and brief that person — we do not supply appointment setters or closers, and we do not promise revenue, and no AI talks to your customers beyond the pre-approved instant acknowledgement. No closer and no owner capacity? We train your in-house team first (DSS setter/closer training), and the Sprint guarantee does not start until closer capacity is in place. If leads surge, we cap and queue bookings to your closer&rsquo;s real calendar and pause or scale ads — we never book calls nobody can take.</p>
              </div>
            </div>
            <div className="rounded-3xl bg-mk-canvas border border-mk-line p-7 sm:p-8 space-y-4 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-mk-faint">30-Day Qualified Pipeline Sprint</p>
              <p className="font-serif-display text-4xl font-semibold text-mk-ink">₦150,000 / $599 <span className="text-base text-mk-muted font-sans">Nigeria / international, same pathway</span></p>
              <ul className="space-y-2 text-sm text-mk-muted">
                <li>One defined pathway, tailored to your business: Teardown → Sprint · 50% to start, 50% at ads-live</li>
                <li>Free Lead Leak Teardown first — no pitch if we cannot help</li>
                <li>Continuation ₦200,000/month Nigeria / $799/month international after proof</li>
                <li>Ad spend is yours, paid directly to Meta — we never hold it</li>
              </ul>
              <a href="#teardown" onClick={(e) => { e.preventDefault(); trackTeardown('pricing'); openAudit('TEARDOWN'); }} data-cta-location="pricing" target="_blank" rel="noopener noreferrer" className="w-full min-h-[52px] inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl bg-mk-accent hover:bg-mk-accent-strong text-mk-on-accent font-bold text-base transition-all active:scale-95">
                <MessageCircle size={18} /><span>Start With the Free Teardown</span>
              </a>
            </div>
          </div>
          <div className="mx-auto mt-14 max-w-7xl px-5 sm:px-8 lg:px-12">
            <BundlePricingSection />
          </div>
        </section>

        {/* GUARANTEE / ELIGIBILITY / TIMELINE */}
        <section className="py-16 sm:py-24">
          <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12 grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-3xl bg-mk-accent-soft border border-mk-accent/30 p-7 sm:p-8 space-y-4">
              <h2 className="font-serif-display text-2xl sm:text-3xl font-semibold text-mk-ink">The guarantee, plainly.</h2>
              <p className="text-sm sm:text-base text-mk-muted leading-relaxed">
                20 qualified booked calls within 30 days of ads going live. Miss it and we work
                free for up to 30 more days until delivered, then credit the fee pro-rata.
                &ldquo;Qualified&rdquo; means criteria we agree and sign before launch — not raw leads.
              </p>
              <p className="text-sm font-semibold text-mk-ink">Built to work from a ₦150,000 / $750 ticket: ₦150,000 fee + ₦150,000 ads in Nigeria ($599 + $500 international), against 20 guaranteed qualified booked calls. The free teardown checks your margin and close rate first — if the maths does not work for your business, we will tell you so before you spend.</p>
            </div>
            <div className="rounded-3xl bg-mk-surface border border-mk-line p-7 sm:p-8 space-y-4">
              <h2 className="font-serif-display text-2xl sm:text-3xl font-semibold text-mk-ink">Who this is for — and the timeline.</h2>
              <ul className="space-y-2.5 text-sm sm:text-base text-mk-muted">
                <li className="flex gap-2.5"><Check size={18} className="text-mk-accent shrink-0 mt-0.5" /><span>Proven offer, average ticket ₦150,000 / $750 or more (or first-year client value), healthy margin, calendar capacity to take 20 calls.</span></li>
                <li className="flex gap-2.5"><Check size={18} className="text-mk-accent shrink-0 mt-0.5" /><span><strong className="text-mk-ink">A closer on your side:</strong> you as owner, or a named team member, take every booked call and close. We do not supply setters or closers — DSS trains your in-house team, and graduate placement is future and conditional. No closer capacity, no Sprint guarantee.</span></li>
                <li className="flex gap-2.5"><Check size={18} className="text-mk-accent shrink-0 mt-0.5" /><span>At least ₦150,000 / $500 ad spend over 30 days, paid by you directly to Meta in your own currency.</span></li>
                <li className="flex gap-2.5"><Check size={18} className="text-mk-accent shrink-0 mt-0.5" /><span>Approvals within 48 hours. Build takes 3–5 extra days if starting from zero assets; the 30-day clock starts at ads-live.</span></li>
              </ul>
            </div>
          </div>
        </section>

        {/* POINT OF VIEW / SIGNATURE MECHANISM */}
        <section className="py-16 sm:py-28">
          <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12 grid grid-cols-1 lg:grid-cols-2 gap-10 items-start">
            <div className="space-y-5">
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-mk-accent">Our point of view</p>
              <h2 className="font-serif-display text-3xl sm:text-5xl font-semibold tracking-tight text-mk-ink leading-tight">Leads are not the product. Booked calls are.</h2>
              <p className="text-base sm:text-lg text-mk-muted leading-relaxed">
                Most agencies sell reach, clicks and raw leads, then leave you to chase them.
                We sell one measured outcome — qualified booked calls — and we show our working daily.
                Economics first: if your ticket and ad budget cannot support the guarantee, we decline the Sprint.
              </p>
              <p className="text-sm font-semibold text-mk-ink">An end-to-end revenue engine, run by one accountable company: capture, response, qualification, booking and scoreboard in one accountable system. Named humans on every send. AI drafts; people decide. You close — we do not supply closers or invent results.</p>
            </div>
            <div className="rounded-3xl bg-mk-surface border border-mk-line p-7 sm:p-8 space-y-5 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-mk-faint">The Click-to-Call System</p>
              {[
                ['Creative testing system','Launch creative set agreed at sign-off — up to 6 creatives from your supplied raw media (new shoots excluded) — killed or scaled on cost per qualified booked call, not vanity metrics.'],
                ['Radical transparency','Daily dashboard and weekly scorecard with denominators: enquiries, qualified, booked, showed; ad spend reconciled from Ads Manager, shown as not yet measured until reconciled.'],
                ['Selectivity','One defined pathway tailored to your offer, criteria, catalogue and tone — one price for every client. Eligibility checked before money changes hands.'],
              ].map(([t,d]) => (
                <div key={t} className="space-y-1">
                  <h3 className="font-serif-display text-xl font-semibold text-mk-ink">{t}</h3>
                  <p className="text-sm text-mk-muted leading-relaxed">{d}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* COMPARISON — premium positioning, no named disparagement */}
        <section className="py-16 sm:py-28 bg-mk-surface border-y border-mk-line">
          <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
            <div className="max-w-2xl space-y-4 mb-10">
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-mk-accent">The CloseCraft difference</p>
              <h2 className="font-serif-display text-3xl sm:text-5xl font-semibold tracking-tight text-mk-ink leading-tight">A regular ads agency stops at the click. We stop at the booked call.</h2>
              <p className="text-base sm:text-lg text-mk-muted leading-relaxed">An ads agency sells you reach, clicks and raw leads — then the enquiries land on your phone and the follow-up is your problem. CloseCraft takes over everything after the click as well: the reply, the qualification, the booking, the reminders and the daily proof. One accountable team, measured on qualified booked calls — not impressions.</p>
            </div>
            <div className="overflow-hidden rounded-[1.75rem] border border-mk-line bg-mk-canvas">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead><tr className="border-b border-mk-line text-mk-ink">
                  <th className="px-3 py-4 sm:px-5 font-bold"> </th><th className="px-3 py-4 sm:px-5 font-bold">Regular ads agency</th><th className="px-3 py-4 sm:px-5 font-bold">Automation tool</th><th className="px-3 py-4 sm:px-5 font-bold text-mk-accent">CloseCraft</th>
                </tr></thead>
                <tbody className="text-mk-muted">
                  {[
                    ['What you are buying','Reach, clicks, raw leads','Software you must run','Qualified booked calls'],
                    ['Builds Page, funnel and ads','Sometimes','No — you build and configure it','Yes — done for you, in your name, owned by you'],
                    ['Answers enquiries on WhatsApp','Your problem','Automated or AI replies you supervise','Instant acknowledgement, then tailored draft — named human sends within 15 minutes in coverage'],
                    ['Qualifies before your calendar','Rarely','Yes — flows or AI, if configured','Yes — criteria you sign off, tailored to your offer'],
                    ['Books, reminds, chases no-shows','No','Often — if you configure and maintain it','Yes — booking, reminders, follow-up and escalation'],
                    ['Catalogue, media and tone','Rarely maintained','Templates and flows you set up','Built around your offer, prices and guardrails'],
                    ['Your ad money','Often bundled, unclear','Yours','Paid by you direct to Meta — we never hold it'],
                    ['If it underdelivers','A report','None — software only','We work free up to 30 more days, then pro-rata credit'],
                    ['Proof you can check','Monthly screenshots','Your own digging','Daily dashboard, weekly scorecard with denominators'],
                  ].map((r) => (
                    <tr key={r[0]} className="border-b border-mk-line last:border-0">
                      <td className="px-3 py-4 sm:px-5 font-semibold text-mk-ink">{r[0]}</td><td className="px-3 py-4 sm:px-5">{r[1]}</td><td className="px-3 py-4 sm:px-5">{r[2]}</td><td className="px-3 py-4 sm:px-5 font-semibold text-mk-ink">{r[3]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Benefits of working with CloseCraft — outcomes, not features */}
            <div className="mt-10">
              <h3 className="font-serif-display text-2xl sm:text-3xl font-semibold tracking-tight text-mk-ink">What working with us gets you</h3>
              <div className="mt-6 grid gap-px overflow-hidden rounded-[1.75rem] border border-mk-line bg-mk-line sm:grid-cols-2 lg:grid-cols-3">
                {[
                  ['Built to convert more of the enquiries you already paid for','The leak after the click is where most budgets die. Owned replies, real qualification and booking are built to turn paid enquiries into calls — measured on your scoreboard, not promised in advance.'],
                  ['No enquiry is left unowned','Every WhatsApp enquiry gets a named owner and a reply clock — acknowledged instantly, human reply within 15 minutes in coverage, escalated to backup at 10 minutes, to a manager at 15.'],
                  ['Only prospects who meet your signed criteria are booked','Criteria you approve before launch, tailored to your offer, catalogue and tone. AI drafts, a named human sends every substantive reply — the only automatic message is the pre-approved instant acknowledgement.'],
                  ['You own everything, always','Page, Instagram, ad account, pixel, funnel, WhatsApp number and data are in your name. Our access is revocable partner access, and your ad money goes direct to Meta.'],
                  ['One accountable team, end to end','Foundation, ads, WhatsApp follow-up, booking and reporting under one roof — no agency blaming the tool, no tool blaming your team. One company, one contract, working with WhatsApp-first businesses in Nigeria and internationally.'],
                  ['Proof daily, guarantee in writing','Enquiries, reply time, qualified, booked, showed — on your dashboard every day, with ad spend reconciled from Ads Manager. Miss 20 qualified booked calls in 30 days and we work free.'],
                ].map(([t,d]) => (
                  <div key={t} className="space-y-2 bg-mk-canvas p-6">
                    <p className="flex gap-2.5 font-serif-display text-lg font-semibold leading-snug text-mk-ink"><Check size={18} className="mt-1 shrink-0 text-mk-accent" /><span>{t}</span></p>
                    <p className="text-sm leading-relaxed text-mk-muted">{d}</p>
                  </div>
                ))}
              </div>
              <p className="mt-5 text-sm text-mk-muted">Built in Nigeria, working with WhatsApp-first businesses in Nigeria and internationally — because that is where your customers already are. You close the sale; we work to get qualified people to the call, and show the numbers daily.</p>
            </div>
            {/* Dashboard visual — labelled demo */}
            <div className="mt-10 rounded-3xl bg-mk-canvas border border-mk-line shadow-xl overflow-hidden">
              <div className="flex items-center justify-between px-5 py-3 border-b border-mk-line">
                <p className="text-xs font-bold uppercase tracking-wider text-mk-faint">Your daily dashboard</p>
                <span className="text-[10px] font-mono font-bold uppercase tracking-widest px-2.5 py-1 rounded-full bg-mk-accent-soft text-mk-accent">Demo data</span>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4">
                {[['Enquiries','—'],['Qualified','—'],['Booked calls','20 guaranteed'],['Human reply','≤ 15 min in coverage']].map(([k,v]) => (
                  <div key={k} className="space-y-1 border-b border-r border-mk-line px-5 py-6 even:border-r-0 lg:border-b-0 lg:even:border-r lg:last:border-r-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-mk-faint">{k}</p>
                    <p className="font-serif-display text-xl sm:text-2xl font-semibold text-mk-ink">{v}</p>
                  </div>
                ))}
              </div>
              <p className="px-3 py-4 sm:px-5 text-xs text-mk-muted border-t border-mk-line">Every enquiry, reply time, qualification and booking — visible daily, with denominators. No screenshot theatre.</p>
            </div>
          </div>
        </section>

        {/* COMPANY TRUST + SAMPLE TEARDOWN — corporate brand, no invented results */}
        <section className="py-16 sm:py-24">
          <div className="mx-auto grid max-w-7xl gap-10 px-5 sm:px-8 lg:grid-cols-2 lg:px-12">
            <div className="rounded-3xl border border-mk-line bg-mk-surface p-7 sm:p-8">
              <div className="space-y-4">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-mk-accent">The company behind CloseCraft</p>
                <h2 className="font-serif-display text-3xl font-semibold tracking-tight text-mk-ink">CloseCraft HQ</h2>
                <p className="text-sm font-semibold text-mk-ink">A Zeerocodes Automation Limited company</p>
                <p className="text-sm leading-relaxed text-mk-muted">CloseCraft HQ is built and operated by Zeerocodes Automation Limited (RC 8181339), Uyo, Akwa Ibom, Nigeria — working with WhatsApp-first businesses in Nigeria and internationally. You deal with a company, a written scope and an accountable account team, not a freelancer. <strong className="text-mk-ink">Fit is checked before money changes hands</strong> — if the Sprint maths does not work for your business, we will tell you plainly before you spend.</p>
                <ul className="space-y-2.5 text-sm text-mk-muted">
                  {[
                    'Registered company, written contract and invoice before payment',
                    'You own your Page, ad account, WhatsApp number and data; ad money goes direct to Meta',
                    'Named responder on every enquiry, instant acknowledgement, human reply within 15 minutes in coverage',
                    'Daily dashboard and weekly scorecard with denominators — proof you can check',
                  ].map((item) => (
                    <li key={item} className="flex gap-2.5"><Check size={18} className="mt-0.5 shrink-0 text-mk-accent" /><span>{item}</span></li>
                  ))}
                </ul>
                <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
                  <Link href="/about" className="inline-flex min-h-[48px] items-center gap-2 text-sm font-bold text-mk-accent underline decoration-mk-accent/40 underline-offset-8 hover:text-mk-accent-strong"><span>About Us — meet the founder</span></Link>
                  <a href={teardownHref('company')} target="_blank" rel="noopener noreferrer" onClick={() => trackTeardown('company')} data-cta-location="company" className="inline-flex min-h-[48px] items-center gap-2 text-sm font-bold text-mk-accent underline decoration-mk-accent/40 underline-offset-8 hover:text-mk-accent-strong"><MessageCircle size={16} /><span>WhatsApp CloseCraft HQ: +234 902 636 5853</span></a>
                </div>
              </div>
            </div>
            <div className="rounded-3xl border border-mk-line bg-mk-canvas p-7 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-mk-accent">What the free teardown looks like</p>
                <span className="rounded-full bg-mk-accent-soft px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-mk-accent">Sample format — not a client result</span>
              </div>
              <ol className="mt-5 space-y-3 text-sm leading-relaxed text-mk-muted sm:text-base">
                <li><strong className="text-mk-ink">1. You send</strong> your Page, Instagram or website, and the WhatsApp number enquiries land on. No call needed to start.</li>
                <li><strong className="text-mk-ink">2. We review</strong> the public path a customer actually takes: ad or post, landing page, WhatsApp reply, qualification, booking.</li>
                <li><strong className="text-mk-ink">3. You receive</strong> your 3 biggest leaks with evidence from your public path (screenshots where the path allows), the fix order, and a plain fit verdict — walked through on a 15-minute call or by voice notes.</li>
              </ol>
              <div className="mt-5 space-y-2 border-t border-mk-line pt-5 text-sm">
                {[['Leak 1 — Reply gap','Evidence: how long a test enquiry waited. Fix: named responder, coverage hours, reply clock.'],['Leak 2 — No qualification','Evidence: questions asked (or not asked) before price. Fix: signed criteria, tailored to your offer.'],['Leak 3 — No booking path','Evidence: where the conversation stalls. Fix: calendar booking, reminders, no-show follow-up.']].map(([t,d]) => (
                  <p key={t} className="text-mk-muted"><strong className="text-mk-ink">{t}.</strong> {d}</p>
                ))}
              </div>
              <p className="mt-5 text-sm text-mk-muted">No obligation afterwards. If your ticket, margin or ad budget cannot support the guarantee, the verdict will say so.</p>
            </div>
          </div>
        </section>


        {/* OPERATING TERMS — contract, setup, qualification, responder */}
        <section className="pb-16 sm:pb-24">
          <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
            <div className="grid gap-px overflow-hidden rounded-3xl border border-mk-line bg-mk-line md:grid-cols-2 lg:grid-cols-4">
              {[
                ['Contract before payment','Written scope, invoice, caps, ownership, qualification criteria, guarantee and clock-pause rules are agreed before the first Sprint payment: 50% to start, 50% at ads-live.'],
                ['If we miss','We work free for up to 30 more days until 20 qualified booked calls are delivered, then credit the Sprint fee pro-rata for the shortfall. Ad spend is paid by you directly to Meta and is not held or refunded by CloseCraft.'],
                ['Setup timeline','Teardown first; fit, maths and offer grade are checked there before any Sprint is quoted. Starting from zero assets typically adds 3–5 build days, approvals are needed within 48 hours, and the 30-day clock starts at ads-live.'],
                ['Qualified, defined','Only prospects meeting criteria you approve and sign before launch count — for example need, budget, timeline and decision-maker where relevant. Unknown is not qualified; a click or chat alone never counts. One named assigned responder owns each conversation and is the only person who sends.'],
              ].map(([t,d]) => (
                <article key={t} className="bg-mk-surface p-6 space-y-2">
                  <h3 className="font-serif-display text-xl font-semibold text-mk-ink">{t}</h3>
                  <p className="text-sm leading-relaxed text-mk-muted">{d}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* TRUST WITHOUT FAKE PROOF */}
        <section className="py-16 sm:py-24">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
            <h2 className="font-serif-display text-3xl sm:text-4xl font-semibold tracking-tight text-mk-ink text-center">Burned by an agency before? Read this first.</h2>
            <div className="space-y-4 text-sm sm:text-base text-mk-muted leading-relaxed">
              <p><strong className="text-mk-ink">No invented results.</strong> Every client follows the same pathway at the published market price (₦150,000 Nigeria / $599 international); the pathway is tailored to your offer, criteria, catalogue and tone, because our proof is built in the open — daily dashboard, weekly scorecard, real denominators.</p>
              <p><strong className="text-mk-ink">You can fire us and keep everything.</strong> Page, Instagram, ad account, pixel, funnel and data are yours. Our access is revocable partner access, never sole admin.</p>
              <p><strong className="text-mk-ink">We will tell you not to buy.</strong> If your offer, ticket or ad budget cannot support the guarantee, the free teardown will say so before you spend a naira with us.</p>
            </div>
          </div>
        </section>

        {/* SECONDARY: SaaS + DSS, deliberately small */}
        <section className="py-10 bg-mk-surface border-y border-mk-line">
          <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12 flex flex-col sm:flex-row gap-4 sm:items-center sm:justify-between">
            <p className="text-sm text-mk-muted"><strong className="text-mk-ink">Prefer to run it yourself?</strong> CloseCraft software from ₦25,000/month in Nigeria / $29/month international, 7-day free trial. Digital Sales School January cohort trains setters and closers with scored practice and mentorship. No job guarantee.</p>
            <div className="flex gap-4 shrink-0">
              <Link href="/pricing" className="min-h-[48px] inline-flex items-center text-sm font-semibold text-mk-accent">Software pricing</Link>
              <Link href="/dss" className="min-h-[48px] inline-flex items-center text-sm font-semibold text-mk-accent">DSS January cohort</Link>
            </div>
          </div>
        </section>

        <HomepageFaqSection />

        {/* FINAL CTA */}
        <section className="py-16 sm:py-24 bg-mk-surface border-t border-mk-line">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-6">
            <h2 className="font-serif-display text-3xl sm:text-5xl font-semibold tracking-tight text-mk-ink leading-tight">
              See exactly where your enquiries leak. Free.
            </h2>
            <p className="text-base sm:text-lg text-mk-muted leading-relaxed max-w-xl mx-auto">
              We test your ad-to-WhatsApp path and show you the reply-time and follow-up gaps
              with screenshots. If the Sprint cannot work for your offer, we will say so.
            </p>
            <a href="#teardown" onClick={(e) => { e.preventDefault(); trackTeardown('final'); openAudit('TEARDOWN'); }} data-cta-location="final" target="_blank" rel="noopener noreferrer" className="w-full sm:w-auto min-h-[52px] px-8 py-4 rounded-xl bg-mk-accent hover:bg-mk-accent-strong text-mk-on-accent font-bold text-base inline-flex items-center justify-center gap-2 shadow-xl shadow-mk-accent/20 transition-all active:scale-95">
              <MessageCircle size={18} /><span>Get My Free Lead Leak Teardown</span><ArrowRight size={18} />
            </a>
            <p className="text-sm text-mk-muted">
              Not ready yet?{' '}
              <a href={`https://wa.me/2349026365853?text=${encodeURIComponent('Hello CloseCraft, I am not ready for the teardown yet. Please send me the free Lead Leak checklist (ref: final-not-ready)')}`} target="_blank" rel="noopener noreferrer" className="font-semibold text-mk-accent underline decoration-mk-accent/40 underline-offset-4">
                Get the free Lead Leak checklist on WhatsApp
              </a>{' '}
              and check your own path first.
            </p>
          </div>
        </section>

        <MarketingFooter />
      </main>

      {/* Landing retention: contextual sticky CTA (teardown -> Get Offer
          once pricing is seen), returning-visitor resume, exit-intent
          teardown offer + not-ready checklist path. Suppressed while the
          teardown modal is open so prompts never stack. */}
      <LandingRetention
        suppressed={showAuditModal}
        onTeardown={(location) => { trackTeardown(location); openAudit('TEARDOWN'); }}
      />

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
                      {modalFormType === 'TEARDOWN'
                        ? 'Get your free Lead Leak Teardown'
                        : modalFormType === 'AUDIT'
                        ? 'Get your free Lead Leak Teardown'
                        : modalFormType === 'MANAGED_SALES'
                        ? 'Request a Pilot or Team Sprint Assessment'
                        : 'Show us where follow-up gets difficult.'}
                    </h3>
                    <p className="text-xs text-mk-muted mt-0.5">
                      {modalFormType === 'TEARDOWN'
                        ? 'Free. We review your public Page, site and ads, then a 15-minute call: your 3 biggest leaks and the next step. No pitch if we cannot help.'
                        : modalFormType === 'AUDIT'
                        ? 'Free. We review your public Page, site and ads, then a 15-minute call: your 3 biggest leaks and the next step.'
                        : modalFormType === 'MANAGED_SALES'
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
                  {(modalFormType === 'TEARDOWN' || modalFormType === 'AUDIT') && (
                    <a
                      href={teardownHref(modalFormType === 'TEARDOWN' ? 'teardown-form' : 'audit-form')}
                      target="_blank" rel="noopener noreferrer"
                      className="w-full sm:w-auto min-h-[48px] px-4 py-3 rounded-xl bg-mk-accent hover:bg-mk-accent-strong text-mk-on-accent text-xs font-bold transition-all text-center inline-flex items-center justify-center gap-1.5"
                    >
                      <MessageCircle size={13} /><span>Continue on WhatsApp</span>
                    </a>
                  )}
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
              <form onSubmit={handleAuditSubmit} onChange={(e) => saveTeardownDraft(e.currentTarget)} className="space-y-4">
                {draftRestored && (
                  <p className="rounded-xl bg-mk-accent-soft border border-mk-accent/30 px-3.5 py-2.5 text-xs text-mk-ink">
                    Welcome back — we restored the answers you started earlier on this device. Check them and submit when ready.
                  </p>
                )}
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
                          name="monthlyLeadVolume"
                          value={vol}
                          defaultChecked={vol === (teardownDraft.monthlyLeadVolume || '50–199')}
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
                    name="business" defaultValue={teardownDraft.business || ''}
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
                      name="name" defaultValue={teardownDraft.name || ''}
                      required
                      placeholder="Alex Okoro"
                      className={inputClass}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className={labelClass}>Email Address *</label>
                    <input
                      type="email"
                      name="email" defaultValue={teardownDraft.email || ''}
                      required
                      placeholder="alex@apex.com"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className={labelClass}>Website or Facebook/Instagram Page</label>
                  <input type="text" name="website" defaultValue={teardownDraft.website || ''} placeholder="https://… or @yourpage" className={inputClass} />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className={labelClass}>What do you sell, and typical ticket (₦)?</label>
                    <select name="ticketNgn" className={inputClass} defaultValue={teardownDraft.ticketNgn || ''}>
                      <option value="">Select ticket range</option>
                      <option value="50000">Under ₦100,000</option>
                      <option value="250000">₦100,000 – ₦499,999</option>
                      <option value="500000">₦500,000 – ₦999,999</option>
                      <option value="1000000">₦1,000,000+</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className={labelClass}>Biggest leak right now</label>
                    <select name="biggestSalesBottleneck" className={inputClass} defaultValue={teardownDraft.biggestSalesBottleneck || ''}>
                      <option value="">Select one</option>
                      <option>Ads bring enquiries, replies are slow</option>
                      <option>Enquiries never become booked calls</option>
                      <option>No Page / Instagram / ad account yet</option>
                      <option>No landing page or tracking</option>
                      <option>Booked calls do not show up</option>
                      <option>Not sure — that is why I am here</option>
                    </select>
                  </div>
                </div>

                {/* Discovery: closing capacity. We guarantee qualified
                    booked calls; deals close only if a named person
                    takes those calls — so we ask before ads, not after. */}
                <fieldset className="space-y-3 rounded-2xl border border-mk-line bg-mk-canvas p-4">
                  <legend className="px-1 text-xs font-bold text-mk-ink">Closing capacity — so booked calls become deals</legend>
                  <p className="text-xs leading-relaxed text-mk-muted">
                    We answer, qualify and book. Closing is done by you or your named closer,
                    unless a closer service is separately contracted — we do not currently supply
                    setters or closers. No closer or setter yet? We agree owner-closes, in-house
                    training or recruitment before ads go live, and the guarantee clock does not
                    start until closing capacity is agreed in writing.
                  </p>
                  <div className="space-y-1">
                    <label className={labelClass}>Who closes the sale on booked calls today? *</label>
                    <select name="whoCloses" required className={inputClass} defaultValue={teardownDraft.whoCloses || ''}>
                      <option value="" disabled>Select one</option>
                      <option>I (the owner) close</option>
                      <option>A named closer on my team closes</option>
                      <option>Owner and team share closing</option>
                      <option>Nobody yet — we need a closer</option>
                      <option>Not sure — advise us on the discovery call</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className={labelClass}>Appointment setter? *</label>
                      <select name="setterStatus" required className={inputClass} defaultValue={teardownDraft.setterStatus || ''}>
                        <option value="" disabled>Select one</option>
                        <option>Yes — a named setter books our calls</option>
                        <option>Owner / staff do it ad hoc</option>
                        <option>No setter — we need one</option>
                        <option>CloseCraft follow-up will cover booking</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className={labelClass}>Booked calls you can take per week *</label>
                      <select name="calendarCapacityPerWeek" required className={inputClass} defaultValue={teardownDraft.calendarCapacityPerWeek || ''}>
                        <option value="" disabled>Select capacity</option>
                        <option value="0">None yet — calendar not ready</option>
                        <option value="1-4">1–4 calls / week</option>
                        <option value="5-9">5–9 calls / week</option>
                        <option value="10-19">10–19 calls / week</option>
                        <option value="20+">20+ calls / week</option>
                      </select>
                    </div>
                  </div>
                  <label className="flex items-start gap-2.5 text-xs leading-relaxed text-mk-muted cursor-pointer">
                    <input type="checkbox" name="closingAcknowledgement" value="confirmed" required defaultChecked={teardownDraft.closingAcknowledgement === 'confirmed'} className="mt-0.5 h-4 w-4 shrink-0 accent-current" />
                    <span>
                      I understand CloseCraft guarantees qualified <strong>booked calls</strong>; I or my
                      named closer close the deals, unless a closer service is separately contracted.
                      If we have no closer/setter, we agree training, recruitment or owner-closes
                      before ads-live.
                    </span>
                  </label>
                </fieldset>

                <div className="space-y-1">
                  <label className={labelClass}>WhatsApp / Phone *</label>
                  <input
                    type="tel"
                    name="phone" defaultValue={teardownDraft.phone || ''}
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
                    {auditBusy ? 'Submitting...' : modalFormType === 'TEARDOWN' ? 'Book My Free Teardown' : modalFormType === 'AUDIT' ? 'Book My Free Teardown' : 'Request My Revenue Audit'}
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

