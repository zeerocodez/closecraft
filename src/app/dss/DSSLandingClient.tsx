'use client';

import React, { useState, useEffect, useRef, FormEvent, useId } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  ShieldCheck,
  Calendar,
  CheckCircle2,
  ArrowRight,
  ArrowUpRight,
  HelpCircle,
  X,
  Bot,
  Sparkles,
  ChevronDown,
  Clock,
  Layers,
  BookOpen,
  Award,
  Users,
  Compass,
  AlertCircle,
  Briefcase,
  Check,
  Tag,
  Copy,
  CheckCheck,
  CreditCard,
  Lock,
  Menu,
  GraduationCap,
  FolderOpen,
} from 'lucide-react';
import { DSSLogo } from '@/components/ui/Logo';
import BrevoNewsletterSection from '@/components/marketing/BrevoNewsletterSection';
import {
  DSS_SPRINT_FACTS,
  SPRINT_WEEKS,
  SPRINT_WORKSHOPS,
  SPRINT_RUBRIC_CRITERIA,
  SPRINT_PORTFOLIO_GROUPS,
  DSS_FLAGSHIP_SPRINT_CONFIG,
} from '@/lib/dss/sprint-curriculum';
import { DSS_PRODUCTS, DSSProduct, splitIntoTwoInstalments } from '@/lib/dss/products';

/**
 * Scroll-reveal wrapper: fades content up the first time it enters the viewport.
 * Content renders visible by default; the hidden state is only armed from
 * useEffect (i.e. after hydration), so with JavaScript disabled or failed the
 * page content is never hidden. Honours prefers-reduced-motion.
 */
function Reveal({
  children,
  className = '',
  delayMs = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [armed, setArmed] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (typeof IntersectionObserver === 'undefined') {
      const raf = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(raf);
    }
    // Arm on the next frame so the server-rendered (visible) first paint is
    // never replaced by a hidden state before the observer takes over.
    const raf = requestAnimationFrame(() => setArmed(true));
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -8% 0px' }
    );
    observer.observe(node);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, []);

  const hidden = armed && !visible;

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delayMs}ms` }}
      className={`${className} transition-all duration-700 ease-out motion-reduce:transition-none motion-reduce:transform-none ${
        hidden ? 'opacity-0 translate-y-6' : 'opacity-100 translate-y-0'
      }`}
    >
      {children}
    </div>
  );
}

export default function DSSLandingClient() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const closeMobileMenu = () => setMobileMenuOpen(false);

  // The hamburger menu closes on Escape, like the shared marketing header pattern.
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileMenuOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  // Sticky mobile CTA: appears after the hero, hides while the application
  // form is on screen and near the page footer so it never covers content.
  const [showStickyCta, setShowStickyCta] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      const pastHero = window.scrollY > 560;
      const applyEl = document.getElementById('apply');
      let applyVisible = false;
      if (applyEl) {
        const rect = applyEl.getBoundingClientRect();
        applyVisible = rect.top < window.innerHeight && rect.bottom > 0;
      }
      const nearBottom =
        window.innerHeight + window.scrollY > document.documentElement.scrollHeight - 360;
      setShowStickyCta(pastHero && !applyVisible && !nearBottom);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const [activeTab, setActiveTab] = useState<'curriculum' | 'rubric'>('curriculum');
  const [openWeek, setOpenWeek] = useState<number>(1);
  const [openWorkshop, setOpenWorkshop] = useState<number | null>(1);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [showPracticeModal, setShowPracticeModal] = useState(false);
  const [selectedRoute, setSelectedRoute] = useState<'Remote Sales Starter' | 'Business Builder'>('Remote Sales Starter');

  // Early Bird Campaign & Checkout State
  const [codeCopied, setCodeCopied] = useState(false);
  const [checkoutProduct, setCheckoutProduct] = useState<DSSProduct | null>(null);
  const [couponInput, setCouponInput] = useState('cohort001');
  const [couponApplied, setCouponApplied] = useState(true);
  const [couponChecking, setCouponChecking] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponSuccessMessage, setCouponSuccessMessage] = useState<string | null>(null);
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [learnerEmail, setLearnerEmail] = useState('');
  const [learnerName, setLearnerName] = useState('');
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [paymentPlanChoice, setPaymentPlanChoice] = useState<'full' | 'instalments'>('full');

  // Form State
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    timezone: 'WAT (GMT+1)',
    salesExperience: 'Beginner / No previous sales experience',
    learningGoal: '',
    canProtectHours: false,
    companySponsorship: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Referral tracking
  const [referral] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const params = new URLSearchParams(window.location.search);
        const ref = params.get('ref');
        if (ref && /^DSS-[A-F0-9]{12}$/.test(ref)) {
          sessionStorage.setItem('dss_ref', ref);
          return ref;
        }
        return sessionStorage.getItem('dss_ref') || '';
      } catch {
        return '';
      }
    }
    return '';
  });

  const nameId = useId();
  const emailId = useId();
  const phoneId = useId();
  const timezoneId = useId();
  const routeId = useId();
  const experienceId = useId();
  const goalId = useId();
  const hoursId = useId();
  const sponsorshipId = useId();

  async function handleApplicationSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setSubmitError(null);

    const form = e.currentTarget;
    const honeypot = (form.elements.namedItem('company_website_url') as HTMLInputElement)?.value;

    try {
      const res = await fetch('/api/dss/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: formData.fullName,
          email: formData.email,
          phone: formData.phone,
          timezone: formData.timezone,
          route: selectedRoute,
          salesExperience: formData.salesExperience,
          learningGoal: formData.learningGoal,
          canProtectHours: formData.canProtectHours,
          companySponsorship: formData.companySponsorship,
          referral: referral || undefined,
          website: honeypot,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit application. Please check your information and try again.');
      }

      setSubmitSuccess(true);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Something went wrong. Please try again.';
      setSubmitError(message);
    } finally {
      setSubmitting(false);
    }
  }

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText('cohort001');
      setCodeCopied(true);
      setTimeout(() => setCodeCopied(false), 3000);
    } catch {
      setCodeCopied(true);
    }
  };

  const handleOpenCheckout = (product: DSSProduct) => {
    setCheckoutProduct(product);
    setPaymentPlanChoice('full');
    setCouponInput('cohort001');
    setCouponApplied(true);
    // Initial 50% calculation for cohort001
    setDiscountAmount(Math.round(product.priceNGN * 0.5));
    setCouponSuccessMessage(`Early bird offer applied. You saved ₦${Math.round(product.priceNGN * 0.5).toLocaleString()}.`);
    setCouponError(null);
    setCheckoutError(null);
  };

  const handleApplyCoupon = async (productSlug: string, codeToApply: string) => {
    if (!codeToApply.trim()) {
      setCouponError('We couldn’t apply that code. Check it and try again.');
      setCouponApplied(false);
      setDiscountAmount(0);
      return;
    }
    setCouponChecking(true);
    setCouponError(null);
    setCouponSuccessMessage(null);

    try {
      const res = await fetch('/api/dss/coupon', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: codeToApply,
          productSlug,
          learnerEmail: learnerEmail.trim() || 'learner@closecrafthq.com',
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setCouponError(data.error || 'We couldn’t apply that code. Check it and try again.');
        setCouponApplied(false);
        setDiscountAmount(0);
      } else {
        setCouponApplied(true);
        setDiscountAmount(data.discountAmountNGN);
        setCouponSuccessMessage(`Early bird offer applied. You saved ${data.discountAmount}.`);
      }
    } catch {
      setCouponError('We couldn’t check the code right now. Please try again before paying.');
      setCouponApplied(false);
    } finally {
      setCouponChecking(false);
    }
  };

  const handlePayAndEnrol = async () => {
    if (!checkoutProduct) return;
    if (!learnerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(learnerEmail.trim())) {
      setCheckoutError('Please provide a valid email address to complete enrolment.');
      return;
    }
    setCheckoutLoading(true);
    setCheckoutError(null);

    try {
      const res = await fetch('/api/dss/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productSlug: checkoutProduct.slug,
          learnerEmail: learnerEmail.trim(),
          learnerName: learnerName.trim() || undefined,
          couponCode: couponApplied ? couponInput : undefined,
          currency: 'NGN',
          paymentPlan: paymentPlanChoice,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setCheckoutError(data.error || 'Checkout initialization failed. Please try again.');
      } else if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
      }
    } catch (err: any) {
      setCheckoutError(err.message || 'Payment system unavailable. Please try again.');
    } finally {
      setCheckoutLoading(false);
    }
  };

  // Checkout figures for the open modal: the payable amount (fee after
  // any applied discount) and its approved 2-instalment split. The split
  // always runs on the learner's actual payable, so the amounts shown
  // are exactly what checkout will charge.
  const modalPayableNGN = checkoutProduct
    ? checkoutProduct.priceNGN - (couponApplied ? discountAmount : 0)
    : 0;
  const modalInstalments = splitIntoTwoInstalments(modalPayableNGN * 100);
  const modalInstalment1NGN = modalInstalments.firstKobo / 100;
  const modalInstalment2NGN = modalInstalments.secondKobo / 100;

  return (
    <div id="top" className="min-h-screen bg-dss-navy text-brand-ink font-sans selection:bg-dss-blue/30 selection:text-white">
      {/* 4.A NAVIGATION — one slim bar (EduVistar pattern): DSS logo only,
          Student Login + one primary CTA visible, everything else in the menu.
          The cohort001 offer lives in its own Early Bird section below;
          the Closecraft parent link lives in the menu and the footer. */}
      <header className="sticky top-0 z-50 bg-dss-navy/95 backdrop-blur-md border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          {/* Logo — DSS only */}
          <a href="#top" className="flex items-center shrink-0" aria-label="Digital Sales School — back to top">
            <DSSLogo variant="full" size="md" alt="Digital Sales School" />
          </a>

          {/* Desktop Navigation Links */}
          <nav aria-label="DSS sections" className="hidden lg:flex items-center gap-7 text-sm font-semibold text-slate-400">
            <a href="#curriculum" className="hover:text-white transition-colors">
              Curriculum
            </a>
            <a href="#how-you-learn" className="hover:text-white transition-colors">
              How You Learn
            </a>
            <a href="#ai-practice" className="hover:text-white transition-colors">
              AI Practice
            </a>
            <a href="#fees-and-dates" className="hover:text-white transition-colors">
              Fees & Dates
            </a>
            <a href="#faqs" className="hover:text-white transition-colors">
              FAQs
            </a>
          </nav>

          {/* Right Action Area — login + one primary CTA + menu */}
          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/login"
              className="hidden sm:inline-flex items-center min-h-[48px] px-3 text-sm font-semibold text-slate-300 hover:text-white transition-colors"
            >
              Student Login
            </Link>

            <a
              href="#apply"
              className="inline-flex items-center min-h-[48px] px-4 text-sm font-bold rounded-lg bg-dss-blue hover:bg-dss-royal text-white transition-colors shadow-sm shadow-dss-blue/20 gap-1.5"
            >
              <span>Apply for the Sprint</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>

            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden inline-flex items-center justify-center w-12 h-12 rounded-lg text-white hover:bg-white/10 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-dss-sky"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              aria-controls="dss-mobile-menu"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>

        {/* Mobile / tablet menu — plain text links, generous tap targets */}
        {mobileMenuOpen && (
          <nav id="dss-mobile-menu" aria-label="DSS sections" className="lg:hidden border-t border-white/10 bg-dss-navy px-4 sm:px-6 py-3">
            <a href="#curriculum" onClick={closeMobileMenu} className="flex items-center min-h-[48px] px-3 rounded-lg text-base font-semibold text-slate-200 hover:bg-white/5 hover:text-white transition-colors">
              Curriculum
            </a>
            <a href="#how-you-learn" onClick={closeMobileMenu} className="flex items-center min-h-[48px] px-3 rounded-lg text-base font-semibold text-slate-200 hover:bg-white/5 hover:text-white transition-colors">
              How You Learn
            </a>
            <a href="#ai-practice" onClick={closeMobileMenu} className="flex items-center min-h-[48px] px-3 rounded-lg text-base font-semibold text-slate-200 hover:bg-white/5 hover:text-white transition-colors">
              AI Practice
            </a>
            <a href="#fees-and-dates" onClick={closeMobileMenu} className="flex items-center min-h-[48px] px-3 rounded-lg text-base font-semibold text-slate-200 hover:bg-white/5 hover:text-white transition-colors">
              Fees & Dates
            </a>
            <a href="#early-bird-offer" onClick={closeMobileMenu} className="flex items-center min-h-[48px] px-3 rounded-lg text-base font-semibold text-slate-200 hover:bg-white/5 hover:text-white transition-colors">
              Early Bird Offer
            </a>
            <a href="#faqs" onClick={closeMobileMenu} className="flex items-center min-h-[48px] px-3 rounded-lg text-base font-semibold text-slate-200 hover:bg-white/5 hover:text-white transition-colors">
              FAQs
            </a>
            <div className="mt-2 pt-2 border-t border-white/10">
              <Link href="/login" onClick={closeMobileMenu} className="flex items-center min-h-[48px] px-3 rounded-lg text-base font-semibold text-slate-200 hover:bg-white/5 hover:text-white transition-colors">
                Student Login
              </Link>
              <Link href="/" onClick={closeMobileMenu} className="flex items-center min-h-[48px] px-3 rounded-lg text-base font-semibold text-slate-200 hover:bg-white/5 hover:text-white transition-colors">
                Closecraft Home
              </Link>
            </div>
          </nav>
        )}
      </header>

      {/* 4.B HERO — funnel step 1: one promise, who it is for, one primary CTA, HD visual */}
      <section className="relative pt-14 pb-20 md:pt-20 md:pb-24 overflow-hidden bg-gradient-to-b from-dss-navy via-[#0B1A3A] to-dss-navy border-b border-white/5">
        {/* Soft animated accent glow (decorative, stills under reduced motion) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 right-0 w-96 h-96 rounded-full bg-dss-blue/15 blur-3xl animate-pulse-glow motion-reduce:animate-none"
        />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-center">
          {/* Copy column */}
          <div className="text-center lg:text-left animate-in fade-in slide-in-from-bottom-4 duration-700 motion-reduce:animate-none">
            {/* Eyebrow */}
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-dss-blue/15 border border-dss-blue/30 text-blue-400 text-xs font-bold uppercase tracking-wider mb-6">
              <Sparkles className="w-3.5 h-3.5" />
              <span>FOUR-WEEK REMOTE SALES SPRINT</span>
            </div>

            {/* Headline */}
            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-white mb-6 leading-[1.15]">
              Learn remote sales. <span className="text-dss-sky">Build work you can show.</span>
            </h1>

            {/* Who it is for */}
            <p className="max-w-xl mx-auto lg:mx-0 text-base sm:text-lg text-slate-300 mb-8 leading-relaxed">
              DSS is built for Nigerians breaking into remote sales — fresh graduates, NYSC members, career switchers
              and business owners. In four weeks of live workshops and AI-buyer practice, you build the
              appointment-setting and closing skills employers ask for — and the assessed portfolio that proves you
              have them.
            </p>

            {/* CTA Buttons */}
            <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-4 mb-10">
              <a
                href="#apply"
                className="w-full sm:w-auto px-7 py-3.5 rounded-xl bg-dss-blue hover:bg-dss-royal text-white text-sm font-bold transition-all shadow-lg shadow-dss-blue/25 flex items-center justify-center gap-2"
              >
                <span>Apply for the Sprint</span>
                <ArrowRight className="w-4 h-4" />
              </a>

              <a
                href="#curriculum"
                className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-white/5 hover:bg-white/10 text-white text-sm font-semibold transition-colors border border-white/15 flex items-center justify-center gap-2"
              >
                <span>View the Curriculum</span>
              </a>
            </div>

            {/* Four Key Programme Facts */}
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 max-w-4xl mx-auto lg:mx-0 mb-6">
              <div className="bg-[#0D1C3D]/80 backdrop-blur border border-white/10 rounded-xl p-4 text-center">
                <div className="text-2xl sm:text-3xl font-extrabold text-white mb-1">4 weeks</div>
                <div className="text-xs text-slate-400">Structured teaching</div>
              </div>
              <div className="bg-[#0D1C3D]/80 backdrop-blur border border-white/10 rounded-xl p-4 text-center">
                <div className="text-2xl sm:text-3xl font-extrabold text-dss-sky mb-1">12</div>
                <div className="text-xs text-slate-400">Live practical workshops</div>
              </div>
              <div className="bg-[#0D1C3D]/80 backdrop-blur border border-white/10 rounded-xl p-4 text-center">
                <div className="text-2xl sm:text-3xl font-extrabold text-white mb-1">24</div>
                <div className="text-xs text-slate-400">Lesson topics</div>
              </div>
              <div className="bg-[#0D1C3D]/80 backdrop-blur border border-white/10 rounded-xl p-4 text-center">
                <div className="text-xl sm:text-2xl font-extrabold text-blue-400 mb-1">~21 hrs</div>
                <div className="text-xs text-slate-400">Commitment per week</div>
              </div>
            </div>

            {/* Supporting line */}
            <p className="text-xs sm:text-sm text-slate-400 italic">
              No previous sales experience is required. You do need time to practise.
            </p>

            {/* Cohort Notice (Honest fee/schedule state - no fake countdowns) */}
            <div className="mt-6 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/5 border border-white/10 text-xs text-slate-300">
              <Calendar className="w-4 h-4 text-dss-sky" />
              <span>Next Cohort: Accepting initial applications • </span>
              <span className="text-dss-sky font-medium">
                {DSS_FLAGSHIP_SPRINT_CONFIG.priceNGN
                  ? `₦${DSS_FLAGSHIP_SPRINT_CONFIG.priceNGN.toLocaleString()}`
                  : 'Request the current cohort fee and schedule.'}
              </span>
            </div>
          </div>

          {/* Visual column */}
          <div className="animate-in fade-in zoom-in-95 duration-700 motion-reduce:animate-none">
            <div className="relative mx-auto w-full max-w-md lg:max-w-none">
              <div aria-hidden="true" className="absolute -inset-4 rounded-[2rem] bg-dss-blue/10 blur-xl" />
              <div className="relative aspect-[4/5] max-h-[540px] w-full overflow-hidden rounded-3xl border border-white/10 shadow-2xl">
                <Image
                  src="/images/dss/hero-sales-woman.jpg"
                  alt="Sales professional wearing a headset, smiling during a call at her laptop"
                  fill
                  priority
                  sizes="(min-width: 1024px) 44vw, 92vw"
                  className="object-cover object-top"
                />
                {/* Fact chip — programme facts only */}
                <div className="absolute bottom-4 left-4 right-4 rounded-2xl bg-dss-navy/90 backdrop-blur border border-white/10 px-5 py-4 flex items-center justify-between gap-3 text-center">
                  <div>
                    <div className="text-base font-extrabold text-white">12</div>
                    <div className="text-[10px] uppercase tracking-wide text-slate-400">Live workshops</div>
                  </div>
                  <div aria-hidden="true" className="w-px self-stretch bg-white/10" />
                  <div>
                    <div className="text-base font-extrabold text-white">24</div>
                    <div className="text-[10px] uppercase tracking-wide text-slate-400">Lesson topics</div>
                  </div>
                  <div aria-hidden="true" className="w-px self-stretch bg-white/10" />
                  <div>
                    <div className="text-base font-extrabold text-white">84</div>
                    <div className="text-[10px] uppercase tracking-wide text-slate-400">Total hours</div>
                  </div>
                </div>
              </div>
              <p className="relative mt-3 text-center lg:text-left text-[11px] text-slate-500">
                Illustrative photography — DSS workshops are delivered live online.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4.C THE PAIN — funnel step 2: the traps the audience actually lives */}
      <section className="py-20 bg-dss-navy border-b border-white/5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          {/* Visual */}
          <Reveal>
            <div className="relative overflow-hidden rounded-3xl border border-white/10 shadow-2xl aspect-[3/2]">
              <Image
                src="/images/dss/graduates-nigeria.jpg"
                alt="Graduates in academic gowns seated at a graduation ceremony in Nigeria"
                fill
                sizes="(min-width: 1024px) 45vw, 92vw"
                className="object-cover"
              />
            </div>
            <p className="mt-3 text-[11px] text-slate-500">
              Illustrative photography — a graduation ceremony in Nigeria.
            </p>
          </Reveal>

          {/* The three traps */}
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs font-semibold text-slate-400 mb-4">
              <AlertCircle className="w-3.5 h-3.5 text-dss-sky" />
              <span>THE GAP</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-bold text-white mb-8 leading-tight">
              You did everything right. <span className="text-dss-sky">The offers still aren’t coming.</span>
            </h2>

            <div className="space-y-6">
              <Reveal>
                <div className="flex items-start gap-4">
                  <div className="w-11 h-11 shrink-0 rounded-xl bg-dss-blue/15 border border-dss-blue/30 text-blue-400 flex items-center justify-center">
                    <Briefcase className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white mb-1">
                      “2 years of experience” — for an entry-level job.
                    </h3>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      The adverts demand experience beginners have no way to get. So the applications go out, and the
                      silence comes back.
                    </p>
                  </div>
                </div>
              </Reveal>

              <Reveal delayMs={100}>
                <div className="flex items-start gap-4">
                  <div className="w-11 h-11 shrink-0 rounded-xl bg-dss-blue/15 border border-dss-blue/30 text-blue-400 flex items-center justify-center">
                    <GraduationCap className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white mb-1">School done. NYSC done. Still waiting.</h3>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      You finished the degree and the service year. What you don’t yet have is a skill an employer can
                      test in ten minutes — and proof that you have it.
                    </p>
                  </div>
                </div>
              </Reveal>

              <Reveal delayMs={200}>
                <div className="flex items-start gap-4">
                  <div className="w-11 h-11 shrink-0 rounded-xl bg-dss-blue/15 border border-dss-blue/30 text-blue-400 flex items-center justify-center">
                    <FolderOpen className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white mb-1">You can talk. You just can’t show it.</h3>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      Watching sales lessons is useful, but it leaves you with nothing to send: no portfolio, no scored
                      calls, no evidence. When a buyer hesitates — or a hiring manager asks you to explain your
                      process — the gap shows.
                    </p>
                  </div>
                </div>
              </Reveal>
            </div>

            <p className="mt-8 text-sm sm:text-base text-slate-300 leading-relaxed">
              DSS closes that gap the honest way: structured tasks, live practice and feedback against a published
              standard — so you finish with work you can present as evidence of your ability.
            </p>
            <a
              href="#how-you-learn"
              className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-dss-sky hover:text-white transition-colors"
            >
              <span>See how the Sprint works</span>
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </div>
      </section>

      {/* 4.G HOW YOU LEARN */}
      <section id="how-you-learn" className="py-20 bg-dss-navy border-b border-white/5 scroll-mt-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-12">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs font-semibold text-slate-400 mb-3">
              <Compass className="w-3.5 h-3.5 text-dss-sky" />
              <span>HOW DSS WORKS</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-bold text-white mb-4">
              Learn it. Practise it. Get scored. Graduate with proof.
            </h2>
            <p className="text-sm sm:text-base text-slate-400">
              A continuous loop of live demonstration, structured deliberate practice, and objective instructor feedback.
              This loop — not video watching — is the DSS mechanism.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-12">
            <Reveal>
              <div className="h-full bg-dss-deep border border-white/10 rounded-2xl p-6 hover:border-dss-blue/40 hover:-translate-y-1 transition-all duration-300 motion-reduce:transition-none motion-reduce:transform-none">
                <div className="flex items-center justify-between mb-4">
                  <div className="w-10 h-10 rounded-xl bg-dss-blue/20 text-blue-400 flex items-center justify-center">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-extrabold text-slate-500">STEP 1</span>
                </div>
                <h3 className="text-base font-bold text-white mb-2">Learn live</h3>
                <p className="text-sm text-slate-400 leading-relaxed">
                  Watch how a task is handled in live workshops and inspect the decisions behind it.
                </p>
              </div>
            </Reveal>

            <Reveal delayMs={100}>
              <div className="h-full bg-dss-deep border border-white/10 rounded-2xl p-6 hover:border-dss-blue/40 hover:-translate-y-1 transition-all duration-300 motion-reduce:transition-none motion-reduce:transform-none">
                <div className="flex items-center justify-between mb-4">
                  <div className="w-10 h-10 rounded-xl bg-dss-blue/20 text-blue-400 flex items-center justify-center">
                    <Compass className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-extrabold text-slate-500">STEP 2</span>
                </div>
                <h3 className="text-base font-bold text-white mb-2">Practise on purpose</h3>
                <p className="text-sm text-slate-400 leading-relaxed">
                  Work through role-plays and practical assignments using approved offer facts — including rehearsals
                  against AI buyers, below.
                </p>
              </div>
            </Reveal>

            <Reveal delayMs={200}>
              <div className="h-full bg-dss-deep border border-white/10 rounded-2xl p-6 hover:border-dss-blue/40 hover:-translate-y-1 transition-all duration-300 motion-reduce:transition-none motion-reduce:transform-none">
                <div className="flex items-center justify-between mb-4">
                  <div className="w-10 h-10 rounded-xl bg-dss-blue/20 text-blue-400 flex items-center justify-center">
                    <Award className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-extrabold text-slate-500">STEP 3</span>
                </div>
                <h3 className="text-base font-bold text-white mb-2">Get scored, not just praised</h3>
                <p className="text-sm text-slate-400 leading-relaxed">
                  Identify the part that needs correction against the published rubric, then save an improved attempt.
                </p>
              </div>
            </Reveal>

            <Reveal delayMs={300}>
              <div className="h-full bg-dss-deep border border-white/10 rounded-2xl p-6 hover:border-dss-blue/40 hover:-translate-y-1 transition-all duration-300 motion-reduce:transition-none motion-reduce:transform-none">
                <div className="flex items-center justify-between mb-4">
                  <div className="w-10 h-10 rounded-xl bg-dss-blue/20 text-blue-400 flex items-center justify-center">
                    <Layers className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-extrabold text-slate-500">STEP 4</span>
                </div>
                <h3 className="text-base font-bold text-white mb-2">Graduate with proof</h3>
                <p className="text-sm text-slate-400 leading-relaxed">
                  Keep the offer and buyer information consistent across your messages and operating records — the
                  connected project work that becomes your portfolio.
                </p>
              </div>
            </Reveal>
          </div>

          {/* Workload panel & Access line */}
          <div className="bg-gradient-to-r from-[#0C1B3B] to-[#0E224C] border border-white/10 rounded-2xl p-8 max-w-4xl mx-auto space-y-4">
            <div className="flex items-start gap-4">
              <Clock className="w-6 h-6 text-dss-sky shrink-0 mt-0.5" />
              <div>
                <h4 className="text-base font-bold text-white mb-1">Time Commitment</h4>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Plan approximately 21 hours each week: 9 scheduled live hours and 12 hours of guided preparation and
                  practice. Each live workshop includes breaks.
                </p>
              </div>
            </div>
            <div className="pt-3 border-t border-white/10 text-xs text-slate-400">
              A computer supports the final project records. Written practice alternatives are available where recording is
              unsuitable.
            </div>
          </div>
        </div>
      </section>

      {/* 4.H AI PRACTICE */}
      <section id="ai-practice" className="py-20 bg-dss-deep border-b border-white/5 scroll-mt-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-dss-navy border border-white/10 rounded-3xl p-8 sm:p-12 overflow-hidden relative shadow-2xl">
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-10 items-center">
              <div className="space-y-6">
              {/* Eyebrow */}
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-dss-blue/20 border border-dss-blue/40 text-blue-400 text-xs font-bold uppercase tracking-wider">
                <Bot className="w-4 h-4 text-dss-sky" />
                <span>SALES PRACTICE POWERED BY CLOSECRAFT</span>
              </div>

              {/* Heading */}
              <h2 className="text-2xl sm:text-4xl font-bold text-white leading-tight">
                Practise the conversation before the next real buyer.
              </h2>

              {/* Main Copy */}
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                Use an AI buyer to rehearse a sales situation with approved offer facts. After the attempt, review feedback
                connected to the saved conversation.
              </p>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                See which assessed behaviours met the standard and what needs correction. Use the next exercise to practise
                that correction under a different buyer condition.
              </p>

              {/* Feature Explanation */}
              <div className="p-4 rounded-xl bg-white/[0.02] border border-white/10 text-xs sm:text-sm text-slate-400 space-y-1">
                <p>
                  <strong className="text-white">Performance Intelligence</strong> helps you revisit the evidence behind your
                  results.
                </p>
                <p>
                  Your <strong className="text-white">Coach Plan</strong> identifies a useful next exercise.
                </p>
              </div>

              {/* Supporting Line */}
              <p className="text-xs text-slate-400 italic">
                AI practice feedback supports learning. Formal DSS readiness decisions include an authorised trainer's review.
              </p>

              {/* Action Buttons based on status */}
              <div className="flex flex-wrap items-center gap-4 pt-4">
                <button
                  type="button"
                  onClick={() => setShowPracticeModal(true)}
                  className="px-5 py-2.5 rounded-xl bg-dss-blue hover:bg-dss-royal text-white text-xs font-bold transition-colors flex items-center gap-2 shadow-sm"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>See a Practice Example</span>
                </button>

                <Link
                  href="/practice"
                  className="px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-white text-xs font-semibold transition-colors border border-white/15 flex items-center gap-1.5"
                >
                  <span>Open Practice Studio</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>

                <a
                  href="#apply"
                  className="px-4 py-2.5 text-xs font-semibold text-slate-400 hover:text-white transition-colors"
                >
                  Ask About Practice Access &rarr;
                </a>
              </div>
              </div>

              {/* Practice visual */}
              <Reveal>
                <div className="relative overflow-hidden rounded-2xl border border-white/10 aspect-[4/5] max-h-[440px] w-full">
                  <Image
                    src="/images/dss/practice-notebook.jpg"
                    alt="Sales professional wearing a headset and writing practice notes in a notebook at a workspace"
                    fill
                    sizes="(min-width: 1024px) 320px, 92vw"
                    className="object-cover object-top"
                  />
                </div>
                <p className="mt-3 text-[11px] text-slate-500">
                  Illustrative photography — practice, feedback and corrected attempts are the DSS routine.
                </p>
              </Reveal>
            </div>
          </div>
        </div>
      </section>

      {/* 4.F CURRICULUM */}
      <section id="curriculum" className="py-20 bg-dss-deep border-b border-white/5 scroll-mt-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-12">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs font-semibold text-slate-400 mb-3">
              <BookOpen className="w-3.5 h-3.5 text-dss-sky" />
              <span>Comprehensive 24-Topic Syllabus</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-bold text-white mb-4">
              Four focused weeks. A connected sales process.
            </h2>
            <p className="text-sm sm:text-base text-slate-300">
              All 24 original topics are taught through 12 practical workshops. You will use the same approved offer across
              the programme, then improve the connected work after feedback.
            </p>
          </div>

          {/* Tab Selector: Weeks Overview vs 8-Criterion Rubric */}
          <div className="flex justify-center mb-10">
            <div className="flex w-full sm:w-auto flex-col sm:flex-row gap-1 p-1 rounded-xl bg-dss-navy border border-white/10">
              <button
                type="button"
                onClick={() => setActiveTab('curriculum')}
                className={`px-5 py-3 min-h-[48px] text-sm font-bold rounded-lg transition-colors ${
                  activeTab === 'curriculum'
                    ? 'bg-dss-blue text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                12 Workshops by Week
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('rubric')}
                className={`px-5 py-3 min-h-[48px] text-sm font-bold rounded-lg transition-colors ${
                  activeTab === 'rubric'
                    ? 'bg-dss-blue text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Assessment Rubric (8 Criteria)
              </button>
            </div>
          </div>

          {activeTab === 'curriculum' ? (
            <div className="space-y-6 max-w-5xl mx-auto">
              {SPRINT_WEEKS.map((wk) => {
                const isOpen = openWeek === wk.weekNumber;
                const weekWorkshops = SPRINT_WORKSHOPS.filter((w) => w.week === wk.weekNumber);

                return (
                  <div
                    key={wk.weekNumber}
                    className="bg-dss-navy border border-white/10 rounded-2xl overflow-hidden transition-all shadow-sm"
                  >
                    {/* Week Header / Accordion trigger */}
                    <button
                      type="button"
                      onClick={() => setOpenWeek(isOpen ? 0 : wk.weekNumber)}
                      className="w-full p-6 text-left flex items-start justify-between gap-4 hover:bg-white/[0.02] transition-colors"
                      aria-expanded={isOpen}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center gap-3">
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-dss-blue/20 text-blue-400 border border-dss-blue/30">
                            Week {wk.weekNumber}
                          </span>
                          <span className="text-xs text-slate-400">
                            3 Workshops • 9 Scheduled Live Hours • 12 Guided Study Hours
                          </span>
                        </div>
                        <h3 className="text-lg sm:text-xl font-bold text-white">{wk.title}</h3>
                        <p className="text-sm text-slate-400 max-w-3xl">{wk.copy}</p>
                        <div className="text-xs text-dss-sky font-medium pt-1">
                          Evidence: {wk.evidence}
                        </div>
                      </div>
                      <ChevronDown
                        className={`w-5 h-5 text-slate-400 shrink-0 mt-1 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-white' : ''
                        }`}
                      />
                    </button>

                    {/* Expandable Workshops for this week */}
                    {isOpen && (
                      <div className="px-6 pb-6 pt-2 border-t border-white/10 space-y-4 bg-[#091530]/50">
                        <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                          Workshops in Week {wk.weekNumber}:
                        </div>
                        {weekWorkshops.map((ws) => {
                          const isWsOpen = openWorkshop === ws.workshopNumber;
                          return (
                            <div
                              key={ws.workshopNumber}
                              className="rounded-xl border border-white/10 bg-dss-navy overflow-hidden"
                            >
                              <button
                                type="button"
                                onClick={() => setOpenWorkshop(isWsOpen ? null : ws.workshopNumber)}
                                className="w-full p-4 text-left flex items-center justify-between gap-4 hover:bg-white/5 transition-colors"
                              >
                                <div className="flex flex-wrap items-center gap-3">
                                  <span className="font-mono text-xs font-bold text-dss-sky bg-white/5 px-2 py-1 rounded">
                                    WS {ws.workshopNumber.toString().padStart(2, '0')}
                                  </span>
                                  <span className="text-xs text-slate-400">Lessons {ws.lessons}</span>
                                  <span className="text-sm font-semibold text-white">{ws.focus}</span>
                                </div>
                                <ChevronDown
                                  className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                                    isWsOpen ? 'rotate-180 text-white' : ''
                                  }`}
                                />
                              </button>

                              {isWsOpen && (
                                <div className="p-4 pt-1 border-t border-white/5 text-xs text-slate-300 space-y-3 bg-[#0B1A3A]/40">
                                  <p className="leading-relaxed text-slate-400">{ws.overview}</p>

                                  <div>
                                    <div className="font-semibold text-white mb-1.5">Learning Outcomes:</div>
                                    <ul className="list-disc pl-4 space-y-1 text-slate-300">
                                      {ws.publicOutcomes.map((out, idx) => (
                                        <li key={idx}>{out}</li>
                                      ))}
                                    </ul>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-white/5 text-[11px]">
                                    <div>
                                      <span className="text-slate-400">Deliverable: </span>
                                      <span className="text-white font-medium">{ws.deliverableEvidence}</span>
                                    </div>
                                    <div>
                                      <span className="text-slate-400">Assessed Rubric: </span>
                                      <span className="text-dss-sky font-medium">
                                        {ws.assessedCriteria.join(', ')}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            /* Rubric Criteria View */
            <div className="max-w-5xl mx-auto bg-dss-navy border border-white/10 rounded-2xl p-6 sm:p-8">
              <div className="mb-6">
                <h3 className="text-xl font-bold text-white mb-2">The 8-Criterion Assessment Rubric</h3>
                <p className="text-sm text-slate-400">
                  Every live role-play and final capstone demonstration is scored against these eight criteria (0–2 points
                  each, 16 maximum). Passing threshold is 12/16 with no critical failure.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {SPRINT_RUBRIC_CRITERIA.map((criterion, idx) => (
                  <div key={criterion.id} className="p-4 rounded-xl bg-white/[0.02] border border-white/10">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-semibold text-white text-sm">
                        {idx + 1}. {criterion.name}
                      </span>
                      <span className="text-xs font-mono px-2 py-0.5 rounded bg-dss-blue/20 text-blue-400">
                        0 – 2 pts
                      </span>
                    </div>
                    <div className="space-y-1 text-xs text-slate-400">
                      <div>
                        <strong className="text-white">Score 2 (Proficient):</strong> {criterion.scoringGuide.two}
                      </div>
                      <div>
                        <strong className="text-white">Score 0 (Unacceptable):</strong> {criterion.scoringGuide.zero}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* The two certification routes this curriculum feeds */}
          <div className="max-w-5xl mx-auto mt-14">
            <h3 className="text-center text-lg sm:text-xl font-bold text-white mb-2">
              One curriculum. Two certifications.
            </h3>
            <p className="text-center text-sm text-slate-400 max-w-2xl mx-auto mb-8">
              The Sprint builds the connected sales process. The DSS routes turn it into a named, verifiable
              certification.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {(['dss-setters-route', 'dss-closers-route'] as const).map((slug, i) => {
                const route = DSS_PRODUCTS.find((p) => p.slug === slug);
                if (!route) return null;
                return (
                  <Reveal key={route.id} delayMs={i * 120}>
                    <div className="h-full bg-dss-navy border border-white/10 rounded-2xl p-7 hover:border-dss-blue/40 transition-colors">
                      <div className="flex items-center gap-2 mb-3">
                        <Award className="w-5 h-5 text-dss-sky" />
                        <span className="text-xs font-bold uppercase tracking-wider text-dss-sky">
                          {slug === 'dss-setters-route' ? 'Setter Route' : 'Closer Route'}
                        </span>
                      </div>
                      <h4 className="text-lg font-bold text-white mb-2">{route.certificationName}</h4>
                      <p className="text-sm text-slate-400 leading-relaxed mb-4">{route.tagline}</p>
                      <div className="text-xs text-slate-400 space-y-1.5">
                        <div>{route.features[0]}</div>
                        <div>{route.duration}</div>
                      </div>
                    </div>
                  </Reveal>
                );
              })}
            </div>
            <p className="text-center mt-8">
              <a
                href="#fees-and-dates"
                className="inline-flex items-center gap-2 text-sm font-bold text-dss-sky hover:text-white transition-colors"
              >
                <span>Compare routes and fees</span>
                <ArrowRight className="w-4 h-4" />
              </a>
            </p>
          </div>
        </div>
      </section>

      {/* 4.D THE PRACTICAL OUTCOMES */}
      <section className="py-20 bg-dss-deep border-b border-white/5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-12">
            <h2 className="text-2xl sm:text-4xl font-bold text-white mb-4">
              Build the skills behind a useful sales conversation.
            </h2>
            <p className="text-sm sm:text-base text-slate-400">
              Observable capabilities developed through authentic commercial exercises, reviewed against verified rubrics.
            </p>
          </div>

          <Reveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-10">
            {/* Outcome 1 */}
            <div className="bg-dss-navy border border-white/10 rounded-2xl p-7 hover:border-dss-blue/40 transition-colors">
              <div className="w-10 h-10 rounded-xl bg-dss-blue/15 border border-dss-blue/30 text-blue-400 flex items-center justify-center font-bold text-base mb-5">
                01
              </div>
              <h3 className="text-lg font-bold text-white mb-2">Research before reaching out.</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Identify a suitable buyer and use real observations to write relevant opening messages.
              </p>
            </div>

            {/* Outcome 2 */}
            <div className="bg-dss-navy border border-white/10 rounded-2xl p-7 hover:border-dss-blue/40 transition-colors">
              <div className="w-10 h-10 rounded-xl bg-dss-blue/15 border border-dss-blue/30 text-blue-400 flex items-center justify-center font-bold text-base mb-5">
                02
              </div>
              <h3 className="text-lg font-bold text-white mb-2">Qualify and book with purpose.</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Understand whether an enquiry fits, then arrange a meeting with a clear purpose and a useful handoff.
              </p>
            </div>

            {/* Outcome 3 */}
            <div className="bg-dss-navy border border-white/10 rounded-2xl p-7 hover:border-dss-blue/40 transition-colors">
              <div className="w-10 h-10 rounded-xl bg-dss-blue/15 border border-dss-blue/30 text-blue-400 flex items-center justify-center font-bold text-base mb-5">
                03
              </div>
              <h3 className="text-lg font-bold text-white mb-2">Lead discovery and explain value.</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Investigate the buyer's situation and connect your recommendation to what they have actually told you.
              </p>
            </div>

            {/* Outcome 4 */}
            <div className="bg-dss-navy border border-white/10 rounded-2xl p-7 hover:border-dss-blue/40 transition-colors">
              <div className="w-10 h-10 rounded-xl bg-dss-blue/15 border border-dss-blue/30 text-blue-400 flex items-center justify-center font-bold text-base mb-5">
                04
              </div>
              <h3 className="text-lg font-bold text-white mb-2">Handle concerns and document the decision.</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Clarify objections, stay within approved terms and keep accurate records of the next action.
              </p>
            </div>
          </div>
          </Reveal>

          {/* Supporting copy */}
          <div className="bg-dss-navy/60 border border-white/10 rounded-xl p-5 text-center max-w-3xl mx-auto text-sm text-slate-300">
            You will also work on a sales pipeline and prepare an onboarding handover, so your portfolio shows how the
            process connects.
          </div>
        </div>
      </section>

      {/* 4.I PORTFOLIO */}
      <section className="py-20 bg-dss-navy border-b border-white/5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-12">
            <h2 className="text-2xl sm:text-4xl font-bold text-white mb-4">Finish with work you can explain.</h2>
            <p className="text-sm sm:text-base text-slate-300">
              Your portfolio should show how you think and how you respond to feedback. You will build connected work
              samples, rather than a folder of copied templates.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-8 max-w-6xl mx-auto mb-8 items-start">
            <Reveal>
              <div className="relative overflow-hidden rounded-3xl border border-white/10 aspect-[3/4] max-h-[460px] w-full shadow-2xl">
                <Image
                  src="/images/dss/portfolio-at-work.jpg"
                  alt="Sales professional in a suit working at a laptop with a headset, preparing client work"
                  fill
                  sizes="(min-width: 1024px) 320px, 92vw"
                  className="object-cover object-top"
                />
              </div>
              <p className="mt-3 text-[11px] text-slate-500">
                Illustrative photography — your portfolio is built from your own assessed DSS work.
              </p>
            </Reveal>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {SPRINT_PORTFOLIO_GROUPS.map((grp) => (
              <div key={grp.groupNumber} className="bg-dss-deep border border-white/10 rounded-2xl p-6">
                <div className="flex items-center gap-3 mb-3">
                  <span className="w-7 h-7 rounded-lg bg-dss-blue/20 text-blue-400 flex items-center justify-center font-bold text-xs">
                    {grp.groupNumber}
                  </span>
                  <h3 className="text-base font-bold text-white">{grp.title}</h3>
                </div>
                <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">{grp.description}</p>
              </div>
            ))}
            </div>
          </div>

          <p className="text-center text-xs sm:text-sm text-slate-400 italic max-w-2xl mx-auto">
            Simulation work stays labelled as simulation work. You can explain the task and your actual contribution
            without claiming a client result you did not produce.
          </p>
        </div>
      </section>

      {/* 4.J ASSESSMENT */}
      <section className="py-20 bg-dss-deep border-b border-white/5">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-12">
            <h2 className="text-2xl sm:text-4xl font-bold text-white mb-4">
              Completion should mean you demonstrated the work.
            </h2>
            <p className="text-sm sm:text-base text-slate-300">
              You will submit the required project evidence and complete a final demonstration. Reviewers assess observable
              work, using a published rubric.
            </p>
          </div>

          {/* Standards Panel */}
          <Reveal>
          <div className="bg-dss-navy border border-white/10 rounded-2xl p-8 mb-6 shadow-lg">
            <h3 className="text-base font-bold uppercase tracking-wider text-dss-sky mb-6">
              Published Passing Standards
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex items-start gap-3 p-4 rounded-xl bg-white/[0.02] border border-white/5">
                <Check className="w-5 h-5 text-dss-sky shrink-0 mt-0.5" />
                <span className="text-sm text-white font-medium">Performance assessment: at least 12 out of 16.</span>
              </div>
              <div className="flex items-start gap-3 p-4 rounded-xl bg-white/[0.02] border border-white/5">
                <Check className="w-5 h-5 text-dss-sky shrink-0 mt-0.5" />
                <span className="text-sm text-white font-medium">Knowledge check: at least 8 out of 10.</span>
              </div>
              <div className="flex items-start gap-3 p-4 rounded-xl bg-white/[0.02] border border-white/5">
                <Check className="w-5 h-5 text-dss-sky shrink-0 mt-0.5" />
                <span className="text-sm text-white font-medium">All required evidence submitted.</span>
              </div>
              <div className="flex items-start gap-3 p-4 rounded-xl bg-white/[0.02] border border-white/5">
                <Check className="w-5 h-5 text-dss-sky shrink-0 mt-0.5" />
                <span className="text-sm text-white font-medium">No unresolved critical failure.</span>
              </div>
            </div>
          </div>
          </Reveal>

          {/* Supporting copy */}
          <div className="space-y-3 text-xs sm:text-sm text-slate-400 leading-relaxed">
            <p>
              If a task needs correction, you receive a focused repeat. Attendance and completed lessons are recorded
              separately from assessed competence.
            </p>
            <p className="text-slate-300 font-medium">
              A Certificate of Completion is subject to the programme's completion requirements.
            </p>
          </div>
        </div>
      </section>

      {/* DSS EARLY BIRD OFFER SECTION */}
      <section id="early-bird-offer" className="py-20 bg-gradient-to-b from-dss-deep to-dss-navy border-b border-white/5 scroll-mt-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl mx-auto text-center mb-12">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-dss-blue/15 border border-dss-blue/30 text-xs font-bold text-blue-400 uppercase tracking-wider mb-4">
              <Tag className="w-3.5 h-3.5" />
              <span>DSS EARLY BIRD OFFER</span>
            </div>
            <h2 className="text-3xl sm:text-5xl font-extrabold text-white mb-4 tracking-tight leading-tight">
              Build practical sales skills. <span className="text-dss-sky">Pay 50% less.</span>
            </h2>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed mb-4">
              Practise prospecting, discovery, follow-up and closing through the DSS programme. Use <code className="font-mono font-bold text-dss-sky bg-black/40 px-2 py-0.5 rounded border border-white/10">cohort001</code> at checkout to take 50% off an eligible enrolment fee.
            </p>
            <p className="text-xs sm:text-sm text-slate-400 mb-4">
              Choose your eligible programme, apply the code and review your final fee before you pay.
            </p>
            <p className="text-sm sm:text-base font-semibold text-white mb-8">
              Get 50% off eligible DSS enrolment fees with code cohort001. A ₦100,000 fee becomes ₦50,000.
            </p>

            {/* Code Redemption Box */}
            <div className="bg-[#0D1C3D] border border-dss-blue/30 rounded-2xl p-6 sm:p-8 max-w-xl mx-auto shadow-xl">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                Your early bird code
              </div>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 mb-6">
                <div className="font-mono text-2xl sm:text-3xl font-extrabold text-white bg-black/40 px-6 py-2.5 rounded-xl border border-white/10 tracking-widest">
                  cohort001
                </div>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="w-full sm:w-auto px-5 py-3 rounded-xl bg-dss-blue hover:bg-dss-royal text-white text-xs font-bold transition-all flex items-center justify-center gap-2 shadow-sm"
                >
                  {codeCopied ? (
                    <>
                      <CheckCheck className="w-4 h-4 text-dss-sky" />
                      <span>Code copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>Copy Code</span>
                    </>
                  )}
                </button>
              </div>

              {/* CTAs */}
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 mb-4">
                <a
                  href="#eligible-programmes"
                  className="w-full sm:w-auto px-6 py-3 rounded-xl bg-white text-dss-navy hover:bg-brand-ink text-xs font-bold transition-colors flex items-center justify-center gap-2 shadow-sm"
                >
                  <span>Choose My Programme</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
                <a
                  href="#curriculum"
                  className="w-full sm:w-auto px-5 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white text-xs font-semibold border border-white/10 transition-colors"
                >
                  <span>See the Curriculum</span>
                </a>
              </div>

              <div className="text-[11px] text-slate-400 leading-normal pt-2 border-t border-white/5">
                Valid on selected DSS offers for the designated cohort while the campaign is active. One successful use per learner. Cannot be combined with another discount. Closecraft software plans and managed services are excluded.
              </div>
            </div>
          </div>

          {/* ELIGIBLE PROGRAMMES GRID */}
          <div id="eligible-programmes" className="pt-6 scroll-mt-28">
            <div className="text-center mb-8">
              <h3 className="text-xl sm:text-2xl font-bold text-white mb-2">Eligible DSS Programmes</h3>
              <p className="text-xs sm:text-sm text-slate-400">
                Prices reflect authoritative 50% discount when using code <code className="text-dss-sky">cohort001</code> at checkout.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {DSS_PRODUCTS.map((prod) => {
                const regularFee = prod.priceNGN;
                const earlyBirdFee = Math.round(regularFee * 0.5);
                const savings = regularFee - earlyBirdFee;

                return (
                  <div
                    key={prod.id}
                    className="bg-dss-navy border border-white/10 hover:border-dss-blue/50 rounded-2xl p-6 flex flex-col justify-between transition-all duration-200 relative group shadow-lg"
                  >
                    <div>
                      {/* 50% OFF Badge */}
                      <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-dss-blue text-white text-[11px] font-extrabold uppercase tracking-wider mb-4 shadow-sm">
                        <Tag className="w-3 h-3" />
                        <span>50% OFF WITH cohort001</span>
                      </div>

                      <h4 className="text-lg font-bold text-white mb-1.5">{prod.title}</h4>
                      <p className="text-xs text-slate-400 mb-4 leading-relaxed line-clamp-2">
                        {prod.tagline}
                      </p>

                      {/* Pricing Comparison */}
                      <div className="p-4 rounded-xl bg-dss-deep border border-white/5 mb-5 space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-slate-400">
                          <span>Regular fee:</span>
                          <span className="line-through">₦{regularFee.toLocaleString()}</span>
                        </div>
                        <div className="flex items-center justify-between text-sm font-bold text-white">
                          <span className="text-dss-sky">Early bird fee:</span>
                          <span className="text-lg text-white font-extrabold">₦{earlyBirdFee.toLocaleString()}</span>
                        </div>
                        <div className="text-[11px] font-semibold text-emerald-500 text-right">
                          Save ₦{savings.toLocaleString()}
                        </div>
                        <div className="flex items-center justify-between text-xs text-slate-400">
                          <span>Instalments (regular fee):</span>
                          <span className="font-semibold text-slate-200">
                            2 × ₦{prod.instalmentPlan.perInstalmentNGN.toLocaleString()}
                          </span>
                        </div>
                      </div>

                      <ul className="space-y-2 mb-6">
                        {prod.features.slice(0, 3).map((feat, i) => (
                          <li key={i} className="text-xs text-slate-300 flex items-start gap-2">
                            <Check className="w-3.5 h-3.5 text-dss-sky shrink-0 mt-0.5" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleOpenCheckout(prod)}
                      className="w-full py-3 rounded-xl bg-dss-blue hover:bg-dss-royal text-white text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-2 group-hover:shadow-md"
                    >
                      <span>Enrol with Early Bird Offer</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* CHECKOUT MODAL */}
      {checkoutProduct && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-dss-navy border border-white/15 rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl relative my-8 animate-in fade-in zoom-in-95 duration-150">
            {/* Close Button */}
            <button
              type="button"
              onClick={() => {
                setCheckoutProduct(null);
                setPaymentPlanChoice('full');
              }}
              className="absolute top-5 right-5 w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 text-white flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 text-xs font-bold text-dss-sky uppercase tracking-wider mb-2">
              <Lock className="w-3.5 h-3.5" />
              <span>DSS Secure Enrolment</span>
            </div>

            <h3 className="text-xl sm:text-2xl font-bold text-white mb-1">
              Enrol in {checkoutProduct.title}
            </h3>
            <p className="text-xs text-slate-400 mb-6">
              Complete your enrolment details and apply code <code className="text-dss-sky">cohort001</code> to claim 50% discount.
            </p>

            {checkoutError && (
              <div className="p-3.5 rounded-xl bg-red-900/30 border border-red-500/40 text-red-200 text-xs mb-4 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{checkoutError}</span>
              </div>
            )}

            {/* Learner Info */}
            <div className="space-y-3 mb-6">
              <div>
                <label className="block text-xs font-semibold text-white mb-1">Full Name</label>
                <input
                  type="text"
                  value={learnerName}
                  onChange={(e) => setLearnerName(e.target.value)}
                  placeholder="e.g. Adeola Johnson"
                  className="w-full h-10 px-3.5 rounded-xl bg-dss-deep border border-white/10 text-white placeholder-white/30 text-xs focus:outline-none focus:border-dss-blue"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-white mb-1">
                  Email Address <span className="text-dss-sky">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={learnerEmail}
                  onChange={(e) => setLearnerEmail(e.target.value)}
                  placeholder="you@domain.com"
                  className="w-full h-10 px-3.5 rounded-xl bg-dss-deep border border-white/10 text-white placeholder-white/30 text-xs focus:outline-none focus:border-dss-blue"
                />
              </div>
            </div>

            {/* Coupon Field */}
            <div className="p-4 rounded-2xl bg-dss-deep border border-white/10 mb-6">
              <label className="block text-xs font-bold text-white mb-2">Have an early bird code?</label>
              <div className="flex gap-2 mb-2">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => {
                    setCouponInput(e.target.value);
                    setCouponError(null);
                  }}
                  placeholder="Enter code"
                  className="flex-1 h-10 px-3 rounded-xl bg-dss-navy border border-white/10 text-white placeholder-white/30 text-xs font-mono focus:outline-none focus:border-dss-blue"
                />
                <button
                  type="button"
                  disabled={couponChecking}
                  onClick={() => handleApplyCoupon(checkoutProduct.slug, couponInput)}
                  className="px-4 h-10 rounded-xl bg-dss-blue hover:bg-dss-royal text-white text-xs font-bold transition-colors disabled:opacity-50 shrink-0"
                >
                  {couponChecking ? 'Checking...' : 'Apply Code'}
                </button>
              </div>

              {couponSuccessMessage && couponApplied && (
                <div className="text-xs font-semibold text-emerald-500 flex items-center gap-1.5 mt-2">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{couponSuccessMessage}</span>
                </div>
              )}

              {couponError && (
                <div className="text-xs text-red-400 flex items-start gap-1.5 mt-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{couponError}</span>
                </div>
              )}
            </div>

            {/* Order Summary */}
            <div className="p-4 rounded-2xl bg-[#0D1C3D] border border-white/10 mb-6 space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                Order Summary
              </div>
              <div className="flex justify-between text-xs text-slate-300">
                <span>Programme fee</span>
                <span>₦{checkoutProduct.priceNGN.toLocaleString()}</span>
              </div>
              {couponApplied && discountAmount > 0 && (
                <div className="flex justify-between text-xs text-emerald-500 font-semibold">
                  <span>Early bird discount — {couponInput.trim()}</span>
                  <span>−₦{discountAmount.toLocaleString()}</span>
                </div>
              )}
              <div className="border-t border-white/10 pt-2 flex justify-between text-sm font-bold text-white">
                <span>Total payable</span>
                <span className="text-lg font-extrabold text-dss-sky">
                  ₦{(checkoutProduct.priceNGN - (couponApplied ? discountAmount : 0)).toLocaleString()}
                </span>
              </div>
              {paymentPlanChoice === 'instalments' && (
                <>
                  <div className="flex justify-between text-xs text-slate-300">
                    <span>Due today — instalment 1 of 2</span>
                    <span className="font-bold text-white">₦{modalInstalment1NGN.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-xs text-slate-300">
                    <span>Balance — instalment 2 of 2</span>
                    <span className="font-bold text-white">₦{modalInstalment2NGN.toLocaleString()}</span>
                  </div>
                </>
              )}
            </div>

            {/* Payment Plan Choice */}
            <div className="mb-6">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                How would you like to pay?
              </div>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setPaymentPlanChoice('full')}
                  aria-pressed={paymentPlanChoice === 'full'}
                  className={`w-full min-h-[48px] px-4 py-3 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors ${
                    paymentPlanChoice === 'full'
                      ? 'border-dss-blue bg-dss-blue/10'
                      : 'border-white/10 bg-dss-deep hover:border-white/25'
                  }`}
                >
                  <span className="text-xs font-bold text-white">Pay in full</span>
                  <span className="text-xs text-slate-300">
                    ₦{modalPayableNGN.toLocaleString()} today
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentPlanChoice('instalments')}
                  aria-pressed={paymentPlanChoice === 'instalments'}
                  className={`w-full min-h-[48px] px-4 py-3 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors ${
                    paymentPlanChoice === 'instalments'
                      ? 'border-dss-blue bg-dss-blue/10'
                      : 'border-white/10 bg-dss-deep hover:border-white/25'
                  }`}
                >
                  <span className="text-xs font-bold text-white">2 instalments</span>
                  <span className="text-xs text-slate-300">
                    ₦{modalInstalment1NGN.toLocaleString()} today · ₦
                    {modalInstalment2NGN.toLocaleString()} balance
                  </span>
                </button>
              </div>
              {paymentPlanChoice === 'instalments' && (
                <p className="text-[11px] text-slate-400 leading-relaxed mt-2">
                  Your enrolment activates when the first instalment is confirmed. The balance
                  stays recorded on your student dashboard, where you can pay it at any time.
                </p>
              )}
            </div>

            {/* Payment CTA */}
            <button
              type="button"
              disabled={checkoutLoading}
              onClick={handlePayAndEnrol}
              className="w-full py-3.5 rounded-xl bg-dss-blue hover:bg-dss-royal text-white font-bold text-sm transition-all shadow-lg shadow-dss-blue/25 flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <CreditCard className="w-4 h-4" />
              <span>
                {checkoutLoading
                  ? 'Preparing secure checkout...'
                  : paymentPlanChoice === 'instalments'
                    ? `Pay ₦${modalInstalment1NGN.toLocaleString()} — Instalment 1 & Enrol`
                    : `Pay ₦${(checkoutProduct.priceNGN - (couponApplied ? discountAmount : 0)).toLocaleString()} and Enrol`}
              </span>
            </button>

            <p className="text-[11px] text-slate-400 text-center mt-3">
              Payments are verified server-side. Access to learning materials is provisioned upon confirmed settlement.
            </p>
          </div>
        </div>
      )}

      {/* 4.M FEES AND DATES */}
      <section id="fees-and-dates" className="py-20 bg-dss-navy border-b border-white/5 scroll-mt-24">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-12">
            <h2 className="text-2xl sm:text-4xl font-bold text-white mb-4">Choose your route. Know your fee. No surprises.</h2>
            <p className="text-sm sm:text-base text-slate-400">
              Review the structured programme deliverables, calendar requirements, and transparent terms before applying.
            </p>
          </div>

          {/* Dominant Enrolment Card */}
          <div className="bg-gradient-to-b from-[#0D1C3D] to-dss-navy border-2 border-dss-blue/40 rounded-3xl p-8 sm:p-12 shadow-2xl relative overflow-hidden">
            {/* Top Badge */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
              <span className="px-3.5 py-1 rounded-full text-xs font-bold bg-dss-blue text-white uppercase tracking-wider">
                Flagship Offering
              </span>
              <span className="text-xs text-slate-400">{DSS_FLAGSHIP_SPRINT_CONFIG.timeZone}</span>
            </div>

            <h3 className="text-2xl sm:text-3xl font-extrabold text-white mb-4">
              DSS Four-Week Remote Sales Sprint
            </h3>

            {/* Facts Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-6 border-y border-white/10 mb-6 text-center">
              <div>
                <div className="text-lg font-bold text-white">4 weeks</div>
                <div className="text-xs text-slate-400">Teaching span</div>
              </div>
              <div>
                <div className="text-lg font-bold text-dss-sky">12</div>
                <div className="text-xs text-slate-400">Practical workshops</div>
              </div>
              <div>
                <div className="text-lg font-bold text-white">Virtual</div>
                <div className="text-xs text-slate-400">Live delivery</div>
              </div>
              <div>
                <div className="text-lg font-bold text-blue-400">~21 hrs</div>
                <div className="text-xs text-slate-400">Weekly workload</div>
              </div>
            </div>

            {/* Core Value Copy */}
            <p className="text-sm text-slate-300 leading-relaxed mb-6">
              Your programme includes the student manual and practical workbook, with guided project work and assessment
              feedback.
            </p>

            {/* Fee & Calendar Status */}
            <div className="p-5 rounded-2xl bg-dss-navy/80 border border-white/10 mb-8 space-y-3">
              <div className="flex items-center justify-between text-xs sm:text-sm">
                <span className="text-slate-400">Tuition Fee:</span>
                <span className="font-semibold text-white">
                  {DSS_FLAGSHIP_SPRINT_CONFIG.priceNGN
                    ? `₦${DSS_FLAGSHIP_SPRINT_CONFIG.priceNGN.toLocaleString()}`
                    : 'Request the current cohort fee and schedule.'}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs sm:text-sm">
                <span className="text-slate-400">Intake Schedule:</span>
                <span className="font-semibold text-dss-sky">{DSS_FLAGSHIP_SPRINT_CONFIG.unconfiguredDateNotice}</span>
              </div>
              <div className="flex items-center justify-between text-xs sm:text-sm">
                <span className="text-slate-400">Live Calendar:</span>
                <span className="text-right text-slate-300">
                  3 workshops/week (3 hours each with two 10-minute breaks)
                </span>
              </div>
            </div>

            {/* Enrolment Action */}
            <div className="space-y-4 text-center">
              <a
                href="#apply"
                className="w-full py-4 rounded-xl bg-dss-blue hover:bg-dss-royal text-white font-bold text-base transition-all shadow-lg shadow-dss-blue/30 flex items-center justify-center gap-2"
              >
                <span>Apply for the Sprint</span>
                <ArrowRight className="w-4 h-4" />
              </a>

              <p className="text-xs text-slate-400">
                Payment initiation is currently paused pending cohort schedule confirmation. Submit an application to
                receive confirmed cohort dates and invoice terms.
              </p>
            </div>
          </div>

          {/* Legacy Catalog link preserved for previous customer commitments */}
          <div className="mt-8 text-center">
            <span className="text-xs text-slate-400">Looking for historical 8-week course records or legacy tracks? </span>
            <Link href="/dss/admin" className="text-xs text-dss-sky hover:underline font-medium">
              Student Records & Support &rarr;
            </Link>
          </div>
        </div>
      </section>

      {/* 4.M2 THE FLAGSHIP OFFER — Certified, Not Just Trained */}
      <section className="py-20 bg-dss-deep border-b border-white/5">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-gradient-to-b from-[#0D1C3D] to-dss-navy border-2 border-dss-blue/40 rounded-3xl p-8 sm:p-12 shadow-2xl relative overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
              <span className="px-3.5 py-1 rounded-full text-xs font-bold bg-dss-blue text-white uppercase tracking-wider">
                The Full Flagship &mdash; Digital Sales School
              </span>
              <span className="text-xs text-slate-400">Next cohort: January 2027</span>
            </div>

            <h2 className="text-3xl sm:text-4xl font-extrabold text-white mb-4 tracking-tight">
              Certified, not just trained.
            </h2>

            <p className="text-sm sm:text-base text-slate-300 leading-relaxed mb-6">
              Anybody can watch videos about selling. Our students get scored selling. The DSS flagship is the complete
              8-week journey &mdash; Foundations, Setter (DSS-SDR), Closer Core and Closer Professional (DSS-CHTC) &mdash;
              with live classes, recorded lessons, scored AI roleplay practice, a portfolio of real work artefacts,
              and a human-reviewed capstone marked against a published 8-criterion rubric: pass is 12 out of 16, with no
              zeros on the protected criteria. Pass, and you enter the CloseCraft talent pool, where you can be
              considered for real client work as assignments arise.
            </p>

            {/* Flagship Facts Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-6 border-y border-white/10 mb-6 text-center">
              <div>
                <div className="text-lg font-bold text-white">₦100,000</div>
                <div className="text-xs text-slate-400">Per route</div>
              </div>
              <div>
                <div className="text-lg font-bold text-white">8 weeks</div>
                <div className="text-xs text-slate-400">Stages 1&ndash;4</div>
              </div>
              <div>
                <div className="text-lg font-bold text-dss-sky">January 2027</div>
                <div className="text-xs text-slate-400">Next cohort</div>
              </div>
              <div>
                <div className="text-lg font-bold text-white">12 / 16</div>
                <div className="text-xs text-slate-400">Published capstone pass mark</div>
              </div>
            </div>

            {/* Route-by-Route Pricing Message */}
            <div className="p-5 rounded-2xl bg-dss-navy/80 border border-white/10 mb-6 space-y-3">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Award className="w-4 h-4 text-dss-sky" />
                <span>Start with one route &mdash; or take the full journey.</span>
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                DSS runs in two routes: Setter (DSS-SDR) and Closer (DSS-CHTC). Each route is ₦100,000 and is a
                complete, assessed certification on its own &mdash; start with the route that fits where you are.
                Or take both routes together as the complete flagship for ₦150,000.
              </p>
              <p className="text-sm text-slate-300 leading-relaxed">
                And if you don&apos;t meet the standard at a stage, you don&apos;t graduate that stage.
              </p>
            </div>

            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed mb-8 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-dss-sky shrink-0 mt-0.5" />
              <span>
                DSS does not guarantee work or income &mdash; no honest school can. What we guarantee is that you will
                be seen selling, to a published standard.
              </span>
            </p>

            <a
              href="#apply"
              className="w-full py-4 rounded-xl bg-dss-blue hover:bg-dss-royal text-white font-bold text-base transition-all shadow-lg shadow-dss-blue/30 flex items-center justify-center gap-2"
            >
              <span>Apply for the January 2027 Cohort</span>
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </div>
      </section>

      {/* 4.K FOUNDER */}
      <section className="py-20 bg-dss-navy border-b border-white/5">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <Reveal>
          <div className="bg-dss-deep border border-white/10 rounded-2xl p-8 sm:p-12">
            <div className="flex flex-col sm:flex-row items-start gap-6">
              <div className="w-16 h-16 rounded-2xl bg-dss-blue/20 border border-dss-blue/30 text-blue-400 flex items-center justify-center font-bold text-xl shrink-0">
                EE
              </div>
              <div className="space-y-4">
                <h2 className="text-2xl font-bold text-white">Meet Emmanuel Effiong.</h2>
                <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                  Emmanuel Effiong is the founder of Digital Sales School and Closecraft under Zeerocodes Automation Limited.
                  He is an educator focused on helping learners connect technology with practical business work.
                </p>
                <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                  DSS uses structured exercises and evidence-based review to make progress visible.
                </p>
                <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                  DSS is a programme of Zeerocodes Automation Limited (RC 8181339) and runs on Closecraft, the sales
                  platform Zeerocodes builds — so the work you practise here is the same work real sales teams do in
                  the software every day.
                </p>
              </div>
            </div>
          </div>
          </Reveal>
        </div>
      </section>

      {/* 4.L THE CLOSECRAFT CONNECTION */}
      <section className="py-16 bg-dss-deep border-b border-white/5">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-4">
          <h2 className="text-xl sm:text-2xl font-bold text-white">A training pathway connected to real sales work.</h2>
          <p className="text-sm text-slate-300 leading-relaxed max-w-3xl mx-auto">
            Closecraft provides sales software and separately scoped sales support for businesses. DSS develops practical
            skills through its training programme. Relevant assessed work can support an application for an available
            opportunity. Any internship or client assignment requires a separately confirmed arrangement.
          </p>
          <p className="text-xs text-slate-400 italic">Training does not guarantee employment, placement or income.</p>
        </div>
      </section>

      {/* 4.E TWO WAYS TO APPLY THE LEARNING */}
      <section className="py-20 bg-dss-navy border-b border-white/5">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-12">
            <h2 className="text-2xl sm:text-4xl font-bold text-white mb-4">Choose the goal you want your work to support.</h2>
            <p className="text-sm sm:text-base text-slate-400">
              Both application routes learn the same foundational skills through the four-week sprint. Your final project
              records reflect your objective.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">
            {/* Route 1: Remote Sales Starter */}
            <div
              onClick={() => setSelectedRoute('Remote Sales Starter')}
              className={`cursor-pointer rounded-2xl p-8 border transition-all ${
                selectedRoute === 'Remote Sales Starter'
                  ? 'bg-[#0E2046] border-dss-blue shadow-lg shadow-dss-blue/15'
                  : 'bg-[#091633] border-white/10 hover:border-white/20'
              }`}
            >
              <div className="flex items-center justify-between mb-4">
                <span className="text-xs font-bold uppercase tracking-wider text-dss-sky bg-dss-blue/20 px-3 py-1 rounded-full border border-dss-blue/30">
                  Career Track
                </span>
                {selectedRoute === 'Remote Sales Starter' && (
                  <CheckCircle2 className="w-5 h-5 text-dss-sky" />
                )}
              </div>
              <h3 className="text-xl font-bold text-white mb-3">Remote Sales Starter</h3>
              <p className="text-sm text-slate-300 leading-relaxed mb-6">
                Build practical samples for suitable appointment-setting or sales roles. Prepare a tailored application and
                learn to review the compensation terms before accepting an opportunity.
              </p>
              <div className="text-xs text-slate-400 pt-4 border-t border-white/10 flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-dss-sky" />
                <span>Focus: Demonstrable evidence for sales hiring teams & SDR/BDR managers</span>
              </div>
            </div>

            {/* Route 2: Business Builder */}
            <div
              onClick={() => setSelectedRoute('Business Builder')}
              className={`cursor-pointer rounded-2xl p-8 border transition-all ${
                selectedRoute === 'Business Builder'
                  ? 'bg-[#0E2046] border-dss-blue shadow-lg shadow-dss-blue/15'
                  : 'bg-[#091633] border-white/10 hover:border-white/20'
              }`}
            >
              <div className="flex items-center justify-between mb-4">
                <span className="text-xs font-bold uppercase tracking-wider text-dss-sky bg-dss-blue/20 px-3 py-1 rounded-full border border-dss-blue/30">
                  Founder & Team Track
                </span>
                {selectedRoute === 'Business Builder' && (
                  <CheckCircle2 className="w-5 h-5 text-dss-sky" />
                )}
              </div>
              <h3 className="text-xl font-bold text-white mb-3">Business Builder</h3>
              <p className="text-sm text-slate-300 leading-relaxed mb-6">
                Use an authorised offer from your business, or begin with the DSS fictional training offer. Develop a scoped
                plan for improving how enquiries and sales conversations are handled.
              </p>
              <div className="text-xs text-slate-400 pt-4 border-t border-white/10 flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-dss-sky" />
                <span>Focus: Immediate conversion and pipeline improvement for real business offers</span>
              </div>
            </div>
          </div>

          {/* Shared line */}
          <p className="text-center text-xs sm:text-sm text-slate-400 italic max-w-2xl mx-auto">
            Both routes use the same core curriculum. Your final application task reflects your goal. Choosing a route
            describes your learning focus and does not purchase an unverified placement.
          </p>
        </div>
      </section>

      {/* 4.N APPLICATION */}
      <section id="apply" className="py-20 bg-dss-deep border-b border-white/5 scroll-mt-24">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs font-semibold text-slate-400 mb-3">
              <ShieldCheck className="w-3.5 h-3.5 text-dss-sky" />
              <span>Direct Admissions Review</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-bold text-white mb-3">
              Tell us what you want to use the skill for.
            </h2>
            <p className="text-sm text-slate-300">
              Share your goal and the time you can commit. We will help you check whether this sprint fits before you proceed with enrolment.
            </p>
          </div>

          <div className="bg-dss-navy border border-white/10 rounded-3xl p-6 sm:p-10 shadow-2xl">
            {submitSuccess ? (
              <div className="text-center py-12 space-y-4">
                <div className="w-16 h-16 rounded-full bg-dss-blue/20 text-dss-sky flex items-center justify-center mx-auto mb-2 border border-dss-blue/30">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h3 className="text-xl font-bold text-white">Application Received</h3>
                <p className="text-sm sm:text-base text-slate-300 max-w-md mx-auto leading-relaxed">
                  Your application has been received. We will contact you using the details provided with programme information and the next step.
                </p>
                <div className="pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setSubmitSuccess(false);
                      setFormData({
                        fullName: '',
                        email: '',
                        phone: '',
                        timezone: 'WAT (GMT+1)',
                        salesExperience: 'Beginner / No previous sales experience',
                        learningGoal: '',
                        canProtectHours: false,
                        companySponsorship: '',
                      });
                    }}
                    className="text-xs text-dss-sky hover:underline"
                  >
                    Submit another enquiry or update details
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleApplicationSubmit} className="space-y-6">
                {/* Honeypot field (hidden from humans) */}
                <input
                  type="text"
                  name="company_website_url"
                  tabIndex={-1}
                  autoComplete="off"
                  className="hidden"
                  aria-hidden="true"
                />

                {submitError && (
                  <div className="p-4 rounded-xl bg-red-900/30 border border-red-500/40 text-red-200 text-xs sm:text-sm flex items-start gap-3">
                    <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                    <span>{submitError}</span>
                  </div>
                )}

                {/* Full name */}
                <div>
                  <label htmlFor={nameId} className="block text-xs font-bold uppercase tracking-wider text-white mb-2">
                    Full name <span className="text-dss-sky">*</span>
                  </label>
                  <input
                    id={nameId}
                    type="text"
                    required
                    value={formData.fullName}
                    onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                    placeholder="e.g. Adeola Johnson"
                    className="w-full h-12 px-4 rounded-xl bg-dss-deep border border-white/10 text-white placeholder-white/30 text-sm focus:outline-none focus:border-dss-blue transition-colors"
                  />
                </div>

                {/* Email & Phone */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor={emailId} className="block text-xs font-bold uppercase tracking-wider text-white mb-2">
                      Email address <span className="text-dss-sky">*</span>
                    </label>
                    <input
                      id={emailId}
                      type="email"
                      required
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      placeholder="you@domain.com"
                      className="w-full h-12 px-4 rounded-xl bg-dss-deep border border-white/10 text-white placeholder-white/30 text-sm focus:outline-none focus:border-dss-blue transition-colors"
                    />
                  </div>

                  <div>
                    <label htmlFor={phoneId} className="block text-xs font-bold uppercase tracking-wider text-white mb-2">
                      Phone or WhatsApp number <span className="text-dss-sky">*</span>
                    </label>
                    <input
                      id={phoneId}
                      type="tel"
                      required
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      placeholder="+234..."
                      className="w-full h-12 px-4 rounded-xl bg-dss-deep border border-white/10 text-white placeholder-white/30 text-sm focus:outline-none focus:border-dss-blue transition-colors"
                    />
                  </div>
                </div>

                {/* Time zone & Application route */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor={timezoneId} className="block text-xs font-bold uppercase tracking-wider text-white mb-2">
                      Time zone <span className="text-dss-sky">*</span>
                    </label>
                    <select
                      id={timezoneId}
                      required
                      value={formData.timezone}
                      onChange={(e) => setFormData({ ...formData, timezone: e.target.value })}
                      className="w-full h-12 px-3 rounded-xl bg-dss-deep border border-white/10 text-white text-sm focus:outline-none focus:border-dss-blue transition-colors"
                    >
                      <option value="WAT (GMT+1)">West Africa Time (WAT / GMT+1)</option>
                      <option value="GMT (GMT+0)">Greenwich Mean Time (GMT+0)</option>
                      <option value="CAT (GMT+2)">Central Africa Time (CAT / GMT+2)</option>
                      <option value="EAT (GMT+3)">East Africa Time (EAT / GMT+3)</option>
                      <option value="EST (GMT-5)">Eastern Standard Time (EST / GMT-5)</option>
                      <option value="Other">Other (specified during admissions review)</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor={routeId} className="block text-xs font-bold uppercase tracking-wider text-white mb-2">
                      Application route <span className="text-dss-sky">*</span>
                    </label>
                    <select
                      id={routeId}
                      required
                      value={selectedRoute}
                      onChange={(e) =>
                        setSelectedRoute(e.target.value as 'Remote Sales Starter' | 'Business Builder')
                      }
                      className="w-full h-12 px-3 rounded-xl bg-dss-deep border border-white/10 text-white text-sm focus:outline-none focus:border-dss-blue transition-colors"
                    >
                      <option value="Remote Sales Starter">Remote Sales Starter (Career Track)</option>
                      <option value="Business Builder">Business Builder (Founder & Team Track)</option>
                    </select>
                  </div>
                </div>

                {/* Current sales experience */}
                <div>
                  <label htmlFor={experienceId} className="block text-xs font-bold uppercase tracking-wider text-white mb-2">
                    Current sales experience, including beginner <span className="text-dss-sky">*</span>
                  </label>
                  <select
                    id={experienceId}
                    required
                    value={formData.salesExperience}
                    onChange={(e) => setFormData({ ...formData, salesExperience: e.target.value })}
                    className="w-full h-12 px-3 rounded-xl bg-dss-deep border border-white/10 text-white text-sm focus:outline-none focus:border-dss-blue transition-colors"
                  >
                    <option value="Beginner / No previous sales experience">
                      Beginner / No previous sales experience
                    </option>
                    <option value="Some outbound or customer-facing experience">
                      Some outbound or customer-facing experience
                    </option>
                    <option value="Practicing appointment setter or SDR">
                      Practicing appointment setter or SDR
                    </option>
                    <option value="Experienced closer / account executive">
                      Experienced closer / account executive
                    </option>
                    <option value="Business owner selling own offer">
                      Business owner selling own offer
                    </option>
                  </select>
                </div>

                {/* Main learning goal */}
                <div>
                  <label htmlFor={goalId} className="block text-xs font-bold uppercase tracking-wider text-white mb-2">
                    Your main learning goal <span className="text-dss-sky">*</span>
                  </label>
                  <textarea
                    id={goalId}
                    required
                    rows={3}
                    value={formData.learningGoal}
                    onChange={(e) => setFormData({ ...formData, learningGoal: e.target.value })}
                    placeholder="Describe what you want to be able to handle better after the sprint..."
                    className="w-full p-4 rounded-xl bg-dss-deep border border-white/10 text-white placeholder-white/30 text-sm focus:outline-none focus:border-dss-blue transition-colors"
                  />
                </div>

                {/* Protect 21 hours confirmation */}
                <div className="p-4 rounded-xl bg-white/[0.02] border border-white/10">
                  <label htmlFor={hoursId} className="flex items-start gap-3 cursor-pointer">
                    <input
                      id={hoursId}
                      type="checkbox"
                      required
                      checked={formData.canProtectHours}
                      onChange={(e) => setFormData({ ...formData, canProtectHours: e.target.checked })}
                      className="mt-1 w-4 h-4 rounded text-dss-blue bg-dss-deep border-white/20 focus:ring-dss-blue"
                    />
                    <span className="text-xs sm:text-sm text-slate-300">
                      I confirm that I can protect approximately 21 hours each week (9 scheduled live workshop hours and
                      12 guided study hours) for the sprint duration. <span className="text-dss-sky">*</span>
                    </span>
                  </label>
                </div>

                {/* Company sponsorship (optional) */}
                <div>
                  <label htmlFor={sponsorshipId} className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Existing company sponsorship details (only when relevant)
                  </label>
                  <input
                    id={sponsorshipId}
                    type="text"
                    value={formData.companySponsorship}
                    onChange={(e) => setFormData({ ...formData, companySponsorship: e.target.value })}
                    placeholder="Company name or corporate invoice contact (optional)"
                    className="w-full h-12 px-4 rounded-xl bg-dss-deep border border-white/10 text-white placeholder-white/30 text-sm focus:outline-none focus:border-dss-blue transition-colors"
                  />
                </div>

                {/* Submit Button */}
                <button
                  type="submit"
                  disabled={submitting}
                  className={`w-full py-4 rounded-xl ${
                    submitting ? 'bg-gray-600 opacity-60 cursor-not-allowed' : 'bg-dss-blue hover:bg-dss-royal'
                  } text-white font-bold text-sm transition-all shadow-lg shadow-dss-blue/25 flex items-center justify-center gap-2`}
                >
                  <span>{submitting ? 'Submitting Application...' : 'Submit My Application'}</span>
                  {!submitting && <ArrowRight className="w-4 h-4" />}
                </button>

                {/* Microcopy */}
                <p className="text-center text-xs text-slate-400">
                  Submitting an application does not confirm admission or payment. You will receive the current programme details and the next step.
                </p>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* 4.O FAQs */}
      <section id="faqs" className="py-20 bg-dss-navy border-b border-white/5 scroll-mt-24">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-12">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs font-semibold text-slate-400 mb-3">
              <HelpCircle className="w-3.5 h-3.5 text-dss-sky" />
              <span>Programme Clarity</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-bold text-white mb-4">Frequently Asked Questions</h2>
            <p className="text-sm sm:text-base text-slate-400">
              Straightforward answers about our expectations, curriculum, tools, and certification terms.
            </p>
          </div>

          <div className="space-y-4">
            {[
              {
                q: 'Do I need previous sales experience?',
                a: 'No. You can begin with the DSS training offer and guided exercises. You do need time to practise and improve your work.',
              },
              {
                q: 'Is this only for people looking for remote jobs?',
                a: 'No. The Business Builder route helps owners and staff apply the same process to an authorised offer.',
              },
              {
                q: 'How much time should I plan each week?',
                a: 'Approximately 21 hours: 9 scheduled live hours and 12 hours of guided preparation and practice.',
              },
              {
                q: 'Will I learn appointment setting and closing?',
                a: 'Yes. The core sprint covers the connected process, including qualification and discovery, as well as documented buying decisions.',
              },
              {
                q: 'Do I need my own product or paying client?',
                a: 'No. You can use the programme’s fictional offer and simulated records. Keep that work clearly labelled when presenting your portfolio.',
              },
              {
                q: 'Can I use only a phone?',
                a: 'A phone can support some activities, but a computer is recommended for the final records and portfolio work. Check your access requirements before enrolling.',
              },
              {
                q: 'Is AI practice included?',
                a: 'Check the published access terms for your cohort. AI tools support practice and feedback; they do not replace the final authorised assessment.',
              },
              {
                q: 'Does the Closecraft seven-day trial make DSS free?',
                a: 'No. That trial applies to Starter business software access. DSS tuition and any separately priced services have their own terms.',
              },
              {
                q: 'What does the certificate confirm?',
                a: 'It records completion against the programme’s requirements. It does not guarantee a job or income.',
              },
              {
                q: 'Are internships or placements guaranteed?',
                a: 'No. Any opportunity depends on availability and a separately confirmed selection process. Course enrolment does not purchase a placement.',
              },
              {
                q: 'What happens if I need to correct my work?',
                a: 'You will receive focused correction tasks. Completion follows review of the required evidence, rather than attendance alone.',
              },
              {
                q: 'Can my business sponsor someone?',
                a: 'Yes, where a suitable cohort is available. Request the current sponsorship and invoicing details.',
              },
              {
                q: 'How do I claim the early bird discount?',
                a: 'Choose an eligible DSS programme and enter cohort001 at checkout. You’ll see the 50% discount and final fee before payment.',
              },
              {
                q: 'How much will I pay?',
                a: 'An eligible ₦100,000 fee becomes ₦50,000. An eligible ₦150,000 fee becomes ₦75,000. Your programme’s final total is shown at checkout.',
              },
              {
                q: 'Can I pay in instalments?',
                a: 'Yes. Every DSS programme fee can be split into 2 equal instalments. Pay the first instalment at checkout to activate your enrolment, and pay the balance at any time from your student dashboard. On the regular fees that is ₦50,000 + ₦50,000 for a ₦100,000 route and ₦75,000 + ₦75,000 for the ₦150,000 bundle. If you use the cohort001 early bird code, your discounted fee splits into two equal halves the same way — checkout shows your exact instalments before you pay.',
              },
              {
                q: 'Does this code apply to Closecraft software?',
                a: 'The code applies to eligible DSS tuition. Closecraft’s seven-day software trial is a separate offer.',
              },
              {
                q: 'Can I combine it with another discount?',
                a: 'No. Only one discount or scholarship can apply to the same purchase.',
              },
              {
                q: 'Can I use it after paying?',
                a: 'The code must be applied before payment. It does not automatically change the price of an existing purchase.',
              },
            ].map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={idx}
                  className="bg-dss-deep border border-white/10 rounded-2xl overflow-hidden transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full p-5 text-left flex items-center justify-between gap-4 hover:bg-white/[0.02]"
                    aria-expanded={isOpen}
                  >
                    <span className="text-sm sm:text-base font-semibold text-white">{faq.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                        isOpen ? 'rotate-180 text-white' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-5 pt-1 border-t border-white/5 text-xs sm:text-sm text-slate-300 leading-relaxed">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4.P FINAL CTA */}
      <section className="py-20 bg-gradient-to-b from-dss-navy via-[#0D1C3D] to-dss-navy border-b border-white/5 text-center">
        <Reveal className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <h2 className="text-3xl sm:text-5xl font-bold text-white tracking-tight">
            Give yourself practical work to show.
          </h2>
          <p className="text-sm sm:text-base text-slate-300 max-w-2xl mx-auto leading-relaxed">
            DSS is a new school, and this page will not pretend otherwise: there are no past-student testimonials
            here, because the first cohorts are still forming. What you get instead is a published curriculum, a
            published pass standard, and a founding cohort small enough for your work to be seen properly. Join it,
            do the work, and let your portfolio be the proof.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
            <a
              href="#apply"
              className="w-full sm:w-auto px-8 py-4 rounded-xl bg-dss-blue hover:bg-dss-royal text-white text-sm font-bold transition-all shadow-lg shadow-dss-blue/25 flex items-center justify-center gap-2"
            >
              <span>Apply for the Sprint</span>
              <ArrowRight className="w-4 h-4" />
            </a>

            <a
              href="#curriculum"
              className="w-full sm:w-auto px-7 py-4 rounded-xl bg-white/5 hover:bg-white/10 text-white text-sm font-semibold transition-colors border border-white/15"
            >
              View the Curriculum
            </a>
          </div>

          <p className="text-xs text-slate-400 italic pt-4">
            Four teaching weeks. A clear commitment to practical work.
          </p>
        </Reveal>
      </section>

      {/* Newsletter Signup (Brevo) */}
      <BrevoNewsletterSection
        id="dss-newsletter"
        badge="REMOTE SALES LESSONS"
        headline="Start building your remote sales skills."
        description="Get practical appointment-setting lessons and updates about upcoming DSS training."
        accessibleTitle="Subscribe to Digital Sales School lessons"
        theme="dss"
      />

      {/* 4.Q FOOTER */}
      <footer className="bg-[#050B1A] py-14 border-t border-white/10 text-xs text-slate-400">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 pb-8 border-b border-white/10">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <DSSLogo variant="full" size="sm" alt="Digital Sales School" />
              </div>
              <p className="text-slate-300 text-xs">Practical sales training powered by Closecraft.</p>
            </div>

            <div className="flex flex-wrap items-center gap-6">
              <Link href="/" className="hover:text-white transition-colors">
                Closecraft Home
              </Link>
              <Link href="/login" className="hover:text-white transition-colors">
                Student Login
              </Link>
              <Link href="/dss/affiliate" className="hover:text-white transition-colors font-medium text-dss-sky">
                Affiliate Programme
              </Link>
              <a href="mailto:dss@closecrafthq.com" className="hover:text-white transition-colors">
                Contact
              </a>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px]">
            <div className="flex flex-wrap items-center gap-6">
              <Link href="/terms" className="hover:text-white transition-colors">
                Learner Terms
              </Link>
              <Link href="/privacy" className="hover:text-white transition-colors">
                Privacy Notice
              </Link>
              <Link href="/refund-policy" className="hover:text-white transition-colors">
                Refund Policy
              </Link>
            </div>
            <div>
              &copy; {new Date().getFullYear()} Zeerocodes Automation Limited. All rights reserved.
            </div>
          </div>
        </div>
      </footer>

      {/* Sticky mobile CTA — funnel companion on small screens.
          Slides away over the application form and the footer. */}
      <div
        aria-hidden={!showStickyCta}
        className={`fixed bottom-0 inset-x-0 z-40 lg:hidden transition-transform duration-300 motion-reduce:transition-none ${
          showStickyCta ? 'translate-y-0' : 'translate-y-full pointer-events-none'
        }`}
      >
        <div className="bg-dss-navy/95 backdrop-blur-md border-t border-white/10 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-white leading-tight">DSS Early Bird Offer</div>
            <div className="text-[11px] text-slate-400 leading-tight">
              A ₦100,000 fee becomes ₦50,000 with <span className="font-mono text-dss-sky">cohort001</span>
            </div>
          </div>
          <a
            href="#apply"
            tabIndex={showStickyCta ? 0 : -1}
            className="ml-auto shrink-0 inline-flex items-center justify-center min-h-[48px] px-5 rounded-xl bg-dss-blue hover:bg-dss-royal text-white text-sm font-bold transition-colors shadow-lg shadow-dss-blue/25 gap-1.5"
          >
            <span>Apply Now</span>
            <ArrowRight className="w-4 h-4" />
          </a>
        </div>
      </div>

      {/* Practice Example Modal */}
      {showPracticeModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
        >
          <div className="bg-dss-navy border border-white/15 rounded-3xl max-w-2xl w-full p-6 sm:p-8 space-y-6 shadow-2xl relative">
            <button
              type="button"
              onClick={() => setShowPracticeModal(false)}
              className="absolute top-5 right-5 p-2 rounded-lg bg-white/5 hover:bg-white/10 text-white transition-colors"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-dss-sky bg-dss-blue/20 px-2.5 py-0.5 rounded border border-dss-blue/30">
                Practice Studio Walkthrough
              </span>
              <h3 className="text-xl font-bold text-white">AI Buyer Conversation & Feedback Example</h3>
            </div>

            <div className="space-y-3 bg-dss-deep border border-white/10 rounded-2xl p-5 text-xs">
              <div className="flex items-start gap-3">
                <span className="font-bold text-[#F87171] shrink-0">Simulated Buyer:</span>
                <span className="text-slate-300 italic">
                  "₦1,250,000 is way above what we budgeted for this quarter. Can you do ₦600k or break it into four instalments?"
                </span>
              </div>
              <div className="flex items-start gap-3 pt-3 border-t border-white/5">
                <span className="font-bold text-dss-sky shrink-0">Learner Rep:</span>
                <span className="text-white">
                  "I understand budget constraints are real. If we pause on the price for a moment—does this recommendation
                  fully resolve the pipeline leakage you shared earlier, or do you still have questions about implementation fit?"
                </span>
              </div>
            </div>

            {/* Assessed Behaviours */}
            <div className="p-4 rounded-xl bg-white/[0.02] border border-white/10 space-y-2 text-xs">
              <div className="font-bold text-white flex items-center justify-between">
                <span>Rubric Evidence Analysis:</span>
                <span className="text-dss-sky font-mono">Score: 2 / 2</span>
              </div>
              <p className="text-slate-400">
                <strong>Criterion - Objection Diagnosis:</strong> The learner isolated price resistance from solution fit without
                reacting defensively or offering an unapproved discount.
              </p>
              <div className="pt-2 border-t border-white/5 text-[11px] text-dss-sky">
                <strong>Next Recommended Drill:</strong> Practise authority diagnosis when the buyer states they need board sign-off.
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowPracticeModal(false)}
                className="px-4 py-2 rounded-lg bg-white/10 text-white text-xs font-semibold hover:bg-white/15 transition-colors"
              >
                Close Preview
              </button>
              <a
                href="#apply"
                onClick={() => setShowPracticeModal(false)}
                className="px-4 py-2 rounded-lg bg-dss-blue text-white text-xs font-bold hover:bg-dss-royal transition-colors"
              >
                Apply for Practice Access
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
