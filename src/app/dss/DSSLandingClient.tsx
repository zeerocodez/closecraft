'use client';

import React, { useEffect, useId, useRef, useState, FormEvent } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { DSSLogo } from '@/components/ui/Logo';
import BrevoNewsletterSection from '@/components/marketing/BrevoNewsletterSection';
import {
  DSS_LADDER_SLUGS,
  DSS_STARTER_CREDIT_NGN,
  formatPrice,
  getDSSProduct,
  payableNGNForProduct,
  splitIntoInstalments,
  type DSSProduct,
} from '@/lib/dss/products';
import { scholarshipPriceFor } from '@/lib/dss/scholarship';
import { formatUSD, scholarshipPriceUSDFor } from '@/lib/dss/bachs-tuition';
import { SPRINT_WEEKS } from '@/lib/dss/sprint-curriculum';
import { DSS_CAREER_PILLARS, DSS_CURRICULUM_EXPANSIONS, DSS_GRANDFATHER_NOTE, DSS_CAREER_HONESTY } from '@/lib/dss/career-programme';

/* Digital Sales School landing — lean, near-white, plain language.
   Palette: deep navy #0A2E6E primary, electric blue #036DFF sparing
   accent, background #F7FAFF / white. One navy band (closing) only.
   Pricing is published and identical for everyone — no codes. */

const NAVY = '#0A2E6E';
const ELECTRIC = '#036DFF';
const INK = '#0B1B33';
const MUTED = '#52627A';
const LINE = '#DCE7F5';
const TINT = '#F7FAFF';

const coreLadder = DSS_LADDER_SLUGS.map((slug) => getDSSProduct(slug)).filter(
  (p): p is DSSProduct => Boolean(p),
);

/** Plain-language card copy, keyed by slug. Prices come from products.ts. */
const PLAIN: Record<
  string,
  { who: string; outcome: string; points: string[]; cta: string }
> = {
  'dss-starter': {
    who: 'Complete beginners. Never sold anything? Start here.',
    outcome: 'Understand the job, try your first sales chats, pick your next step.',
    points: [
      'Every sales word explained in plain language',
      'What setters and closers actually do each day',
      'First practice conversations with AI buyers',
      'Your full ₦20,000 credited toward Sprint or Flagship',
    ],
    cta: 'Start with Starter',
  },
  'dss-career-sprint': {
    who: 'Beginners and working reps who want speed.',
    outcome: 'Job-ready setter and closer skills in four weeks.',
    points: [
      '12 live workshops over 4 weeks, online',
      'Practice calls with AI buyers, with feedback',
      'Scored openly: pass mark 12 of 16 (see above)',
      'Certificate employers can verify, plus assessed work to show',
      'Pod mentor, 4 portfolio projects, mock interviews',
      '30 days career support after you finish',
    ],
    cta: 'Enrol in the Sprint',
  },
  'dss-setters-route': {
    who: 'Flagship route 1 of 2 — the appointment-setting half.',
    outcome: 'Find the right buyers and book them into sales calls.',
    points: [
      'Reach buyers on WhatsApp, LinkedIn and email',
      'Tell quickly who is a real buyer and who is not',
      'Book calls that closers are glad to receive',
      'Scored practice, with written feedback',
    ],
    cta: 'Enrol — Setters Route',
  },
  'dss-closers-route': {
    who: 'Flagship route 2 of 2 — the deal-closing half.',
    outcome: 'Run the sales call and turn interest into a signed, paid deal.',
    points: [
      'Ask the questions that uncover the real need',
      'Handle “too expensive” and other objections calmly',
      'Write proposals buyers can say yes to',
      'Scored live-call practice, with feedback',
    ],
    cta: 'Enrol — Closers Route',
  },
  'dss-both-routes': {
    who: 'The full Flagship — both routes, start to finish.',
    outcome: 'The complete job: find buyers, book calls, close deals.',
    points: [
      'Setters Route + Closers Route together (8 weeks)',
      'Guided lessons, handbook and workbook',
      'Two certificates: Setter and Closer',
      'Pod mentor, capstone project, mock interviews',
      '90 days career support + Stage 5 matching when certified',
      'Founding-cohort price for the January 2027 group',
    ],
    cta: 'Enrol — Both Routes',
  },
  'dss-live-roleplay-internship': {
    who: 'Graduates who want observed, real-pressure practice.',
    outcome: 'Spar with tough simulated buyers, scored as you go.',
    points: [
      'Live role plays with difficult buyer characters',
      'Direct voice feedback from your evaluators',
      'A verified portfolio of your assessed work',
      'Graduates may be considered for real client work as assignments arise — never guaranteed',
    ],
    cta: 'Enrol — Live Role Plays',
  },
};

const FAQS: Array<{ q: string; a: string }> = [
  {
    q: 'I have never sold anything. Where do I start?',
    a: 'With the free masterclass, then DSS Starter (₦20,000). Starter assumes zero experience and explains every word. If you continue to the Sprint or Flagship, your full ₦20,000 is credited — you never pay for it twice.',
  },
  {
    q: 'What is a setter? What is a closer?',
    a: 'A setter finds interested buyers and books them into a sales call. A closer runs that call and turns interest into a signed, paid deal. Companies hire both roles remotely.',
  },
  {
    q: 'How do instalments work?',
    a: 'Every programme can be split into 2 instalments (Both Routes also offers 3). You pay the first instalment today to enrol; the rest stays on your dashboard to pay when you are ready — your access is never blocked while a balance remains. The total is the same as paying in full — no extra fee for splitting.',
  },
  {
    q: 'How does the 30-day money-back guarantee work?',
    a: 'It covers the 4-Week Career Sprint. If the Sprint is not right for you within 30 days, ask for a refund under the terms on our refund policy page. It does not cover the other programmes.',
  },
  {
    q: 'How does the Starter credit work?',
    a: 'Pay ₦20,000 for Starter. When you later enrol in the Sprint or any Flagship route, that ₦20,000 comes off the fee automatically at checkout, as long as you use the same email address.',
  },
  {
    q: 'I am outside Nigeria. Can I join?',
    a: 'Yes — everything is online. The Sprint international price is $199. You can pay in US dollars at checkout — choose "Outside Nigeria" when you enrol.',
  },
  {
    q: 'What is a cohort? What is the rubric?',
    a: 'A cohort is simply a group of students who start together. The rubric is our published marking sheet: 8 skills, 0–2 points each, 16 points total. You need 12 of 16 to pass — you see the marks, nothing is hidden.',
  },
  {
    q: 'Do I get a mentor?',
    a: 'On the Sprint and Flagship, yes. You learn in a pod of 10–15 students with a named pod coach: a weekly clinic, two one-to-one checkpoints, and project feedback within 24 hours. Your mentor is confirmed and introduced before your cohort starts. Starter is self-paced with no mentor — we say that plainly.',
  },
  {
    q: 'What projects will I build?',
    a: 'Four portfolio projects in the Sprint: offer and buyer research, an outreach and follow-up sequence, a scored discovery call with proposal, and a final proof pack with your 60-second pitch. Flagship adds an end-to-end capstone campaign. These become the assessed work you show employers.',
  },
  {
    q: 'What career support and interview prep is included?',
    a: 'Sprint: 30 days of group career support after completion. Flagship: 90 days. Both include CV and LinkedIn proof-pack review, a weekly job-search clinic during your window, the 30-Day Booked Calls Challenge, a group mock interview and a scored mock interview with mentor feedback. Certified graduates join the talent pool for Stage 5 live practice matching.',
  },
  {
    q: 'Why did prices rise? I applied earlier.',
    a: 'Mentors, projects, career support and interview prep are now built into Sprint and Flagship, so full tuition rose on 15 December 2026. If you applied, enrolled or were awarded a scholarship before that date, the price you were shown is honoured — first-cohort scholarship students still pay their locked rate (₦50,000 Sprint/routes, ₦75,000 Both Routes).',
  },
  {
    q: 'Will you get me a job?',
    a: 'No school can promise that, and we do not. We train you, score you openly, and give you assessed work and a verifiable certificate to show employers. Strong graduates may be considered for real client work as assignments arise.',
  },
];

/** Instalment amounts in whole naira for display: exact split via
 *  splitIntoInstalments, rounded so parts sum to the payable
 *  (₦225,000 in 3 → 3 × ₦75,000). */
function displaySplits(payableNGN: number, count: 2 | 3): number[] {
  const parts = splitIntoInstalments(payableNGN * 100, count).map((k) =>
    Math.round(k / 100),
  );
  parts[0] += payableNGN - parts.reduce((a, b) => a + b, 0);
  return parts;
}

function SectionHead({
  eyebrow,
  title,
  sub,
}: {
  eyebrow: string;
  title: string;
  sub?: string;
}) {
  return (
    <div className="max-w-2xl">
      <p
        className="text-[11px] font-bold uppercase tracking-[0.18em]"
        style={{ color: ELECTRIC }}
      >
        {eyebrow}
      </p>
      <h2
        className="mt-2 text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl"
        style={{ color: INK }}
      >
        {title}
      </h2>
      {sub ? (
        <p className="mt-2 text-[15px] leading-relaxed" style={{ color: MUTED }}>
          {sub}
        </p>
      ) : null}
    </div>
  );
}

function PriceBlock({ product }: { product: DSSProduct }) {
  const payable = payableNGNForProduct(product);
  const founding = product.foundingPriceNGN != null;
  const two = displaySplits(payable, 2);
  const three = product.instalmentOptions.includes(3)
    ? displaySplits(payable, 3)
    : null;
  return (
    <div>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-3xl font-extrabold tracking-tight" style={{ color: NAVY }}>
          {formatPrice(payable)}
        </span>
        {founding ? (
          <span className="text-sm line-through" style={{ color: MUTED }}>
            {formatPrice(product.priceNGN)}
          </span>
        ) : null}
      </div>
      {founding ? (
        <p className="mt-1 text-[13px] font-semibold" style={{ color: ELECTRIC }}>
          Founding-cohort price — January 2027 group
        </p>
      ) : null}
      <p className="mt-1 text-[13px] leading-relaxed" style={{ color: MUTED }}>
        or 2 × {formatPrice(two[0])} instalments
        {three ? `, or 3 × ${three.map((n) => formatPrice(n)).join(' / ')}` : ''}
      </p>
      {scholarshipPriceFor(product.slug) ? (
        <p className="mt-2 rounded-lg px-2 py-1 text-[13px] font-semibold leading-relaxed" style={{ color: NAVY, background: '#EAF3FF' }}>
          First-cohort scholarship: {scholarshipPriceFor(product.slug)!.line}.{' '}
          <a href="/dss/scholarship" className="underline">How to apply</a>
        </p>
      ) : null}
      {product.moneyBackGuaranteeDays ? (
        <p className="mt-1 text-[13px] font-semibold" style={{ color: NAVY }}>
          {product.moneyBackGuaranteeDays}-day money-back guarantee
        </p>
      ) : null}
      {product.slug === 'dss-career-sprint' ? (
        <p className="mt-1 text-[13px] leading-relaxed" style={{ color: MUTED }}>
          Outside Nigeria: {formatPrice(product.priceUSD, 'USD')} — pay in US
          dollars at checkout.
        </p>
      ) : null}
      {product.slug === 'dss-starter' ? (
        <p className="mt-1 text-[13px] font-semibold" style={{ color: NAVY }}>
          Fully credited toward Sprint or Flagship
        </p>
      ) : null}
    </div>
  );
}

export default function DSSLandingClient({
  extraProducts = [],
}: {
  /** Published courses added in the admin course builder (from data). */
  extraProducts?: DSSProduct[];
}) {
  const ladder = [...coreLadder, ...extraProducts];
  const [checkoutProduct, setCheckoutProduct] = useState<DSSProduct | null>(null);
  const [learnerName, setLearnerName] = useState('');
  const [learnerEmail, setLearnerEmail] = useState('');
  const [paymentPlanChoice, setPaymentPlanChoice] = useState<
    'full' | 'instalments'
  >('full');
  const [instalmentCount, setInstalmentCount] = useState<2 | 3>(2);
  const [checkoutCurrency, setCheckoutCurrency] = useState<'NGN' | 'USD'>('NGN');
  const [checkoutProvider, setCheckoutProvider] = useState<'bachs' | 'paystack'>('bachs');
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    goal: '',
    route: 'Not sure yet',
    consent: false,
  });
  const [applyState, setApplyState] = useState<'idle' | 'sending' | 'sent' | 'error'>(
    'idle',
  );
  const [applyError, setApplyError] = useState<string | null>(null);

  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const nameId = `dss-name-${uid}`;
  const emailId = `dss-email-${uid}`;

  useEffect(() => {
    // Funnel VIEW — once per browser session, anonymous.
    try {
      if (!sessionStorage.getItem('dss-funnel-view')) {
        sessionStorage.setItem('dss-funnel-view', '1');
        fetch('/api/dss/funnel', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ page: '/dss' }), keepalive: true,
        }).catch(() => {});
      }
    } catch { /* private mode */ }
  }, []);

  useEffect(() => {
    if (!checkoutProduct) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCheckoutProduct(null);
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [checkoutProduct]);

  function openCheckout(product: DSSProduct) {
    setCheckoutProduct(product);
    setPaymentPlanChoice('full');
    setInstalmentCount(2);
    setCheckoutCurrency('NGN');
    setCheckoutProvider('bachs');
    setCheckoutError(null);
  }

  async function submitCheckout(e: FormEvent) {
    e.preventDefault();
    if (!checkoutProduct || checkoutLoading) return;
    setCheckoutLoading(true);
    setCheckoutError(null);
    try {
      const res = await fetch('/api/dss/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productSlug: checkoutProduct.slug,
          learnerEmail: learnerEmail.trim(),
          learnerName: learnerName.trim(),
          currency: checkoutCurrency,
          provider: checkoutProvider,
          paymentPlan: checkoutCurrency === 'USD' ? 'full' : paymentPlanChoice,
          ...(checkoutCurrency === 'NGN' && paymentPlanChoice === 'instalments' ? { instalmentCount } : {}),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success || !data?.checkoutUrl) {
        throw new Error(data?.error || 'Checkout could not start. Please try again.');
      }
      window.location.href = data.checkoutUrl;
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : 'Checkout could not start. Please try again.',
      );
      setCheckoutLoading(false);
    }
  }

  async function submitApply(e: FormEvent) {
    e.preventDefault();
    if (applyState === 'sending') return;
    setApplyState('sending');
    setApplyError(null);
    try {
      const res = await fetch('/api/dss/enquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          goal: form.goal,
          route: form.route,
          consent: true,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.success === false) {
        throw new Error(data?.error || 'Could not send. Please try again.');
      }
      setApplyState('sent');
    } catch (err) {
      setApplyState('error');
      setApplyError(
        err instanceof Error ? err.message : 'Could not send. Please try again.',
      );
    }
  }

  const payable = checkoutProduct ? payableNGNForProduct(checkoutProduct) : 0;
  const splits =
    checkoutProduct && paymentPlanChoice === 'instalments'
      ? displaySplits(payable, instalmentCount)
      : [];
  const dueToday =
    paymentPlanChoice === 'instalments' && splits.length ? splits[0] : payable;

  const inputCls =
    'w-full rounded-xl border bg-white px-4 py-3 text-[15px] outline-none focus:ring-2';
  const inputStyle = { borderColor: LINE, color: INK } as const;

  return (
    <main style={{ background: TINT, color: INK }} className="dss-public overflow-x-hidden">
      {/* Header */}
      <header
        className="sticky top-0 z-40 border-b bg-white/95 backdrop-blur"
        style={{ borderColor: LINE }}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <DSSLogo variant="full" size="md" theme="dark" alt="Digital Sales School" />
          <nav
            aria-label="Digital Sales School"
            className="hidden items-center gap-6 text-sm font-semibold md:flex"
            style={{ color: NAVY }}
          >
            <Link href="/dss/masterclass" className="hover:underline">
              Free Masterclass
            </Link>
            <a href="#programmes" className="hover:underline">
              Programmes
            </a>
            <a href="#fees" className="hover:underline">
              Fees
            </a>
            <a href="#faq" className="hover:underline">
              FAQ
            </a>
          </nav>
          <a
            href="#apply"
            className="shrink-0 rounded-full px-5 py-2.5 text-sm font-bold text-white"
            style={{ background: NAVY }}
          >
            Apply
          </a>
        </div>
      </header>

      {/* Hero — what / who / money / price / next step, no scroll */}
      <section className="mx-auto max-w-6xl px-4 pb-10 pt-8 sm:px-6 sm:pt-12">
        <div className="grid items-center gap-8 lg:grid-cols-2">
          <div>
            <p
              className="text-[11px] font-bold uppercase tracking-[0.18em]"
              style={{ color: ELECTRIC }}
            >
              Digital Sales School · Remote sales training
            </p>
            <h1 className="mt-3 text-[32px] font-extrabold leading-[1.12] tracking-tight sm:text-5xl">
              Every remote sales job wants experience.{' '}
              <span style={{ color: NAVY }}>We give you the experience first.</span>
            </h1>
            <p
              className="mt-4 max-w-xl text-[15px] leading-relaxed sm:text-base"
              style={{ color: MUTED }}
            >
              A <strong style={{ color: INK }}>setter</strong> books buyers into
              sales calls. A <strong style={{ color: INK }}>closer</strong> runs
              the call and closes the deal. We train you for both — from zero.
            </p>
            <p className="mt-4 text-[15px] leading-relaxed sm:text-base">
              Trained setters typically earn{' '}
              <strong style={{ color: NAVY }}>$800–$1,800/month</strong> once
              ramped.* Start free, or from{' '}
              <strong style={{ color: NAVY }}>₦20,000</strong>.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <a
                href="#programmes"
                className="rounded-full px-7 py-3.5 text-center text-[15px] font-bold text-white"
                style={{ background: ELECTRIC }}
              >
                See programmes &amp; fees
              </a>
              <Link
                href="/dss/masterclass"
                className="rounded-full border bg-white px-7 py-3.5 text-center text-[15px] font-bold"
                style={{ borderColor: LINE, color: NAVY }}
              >
                Watch the free masterclass
              </Link>
            </div>
            <p className="mt-3 text-[13px]" style={{ color: MUTED }}>
              Next step: pick a programme below, or apply and we will guide you.
            </p>
          </div>
          <div
            className="relative aspect-[4/3] overflow-hidden rounded-3xl border"
            style={{ borderColor: LINE }}
          >
            <Image
              src="/images/dss/hero-sales-woman.webp"
              alt="A woman working on a laptop during a remote sales call"
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="object-cover object-top"
            />
          </div>
        </div>
      </section>

      {/* Ladder strip */}
      <section className="border-y bg-white" style={{ borderColor: LINE }}>
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
          <ol className="grid gap-3 text-center sm:grid-cols-4">
            {[
              ['1 · Free', 'Masterclass', 'See if sales fits you'],
              ['2 · ₦20,000', 'DSS Starter', 'Fully credited on upgrade'],
              ['3 · ₦150,000', '4-Week Career Sprint', 'Mentor, projects, interview prep + guarantee'],
              ['4 · ₦150,000+', 'Flagship routes', 'Mentor + 90 days career support'],
            ].map(([price, name, note]) => (
              <li key={name} className="rounded-2xl px-4 py-4" style={{ background: TINT }}>
                <p
                  className="text-[12px] font-bold uppercase tracking-wide"
                  style={{ color: ELECTRIC }}
                >
                  {price}
                </p>
                <p className="mt-1 font-extrabold" style={{ color: NAVY }}>
                  {name}
                </p>
                <p className="mt-0.5 text-[13px]" style={{ color: MUTED }}>
                  {note}
                </p>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-center text-[13px]" style={{ color: MUTED }}>
            One clear path. Start at your level — every step counts toward the next.
          </p>
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        <SectionHead
          eyebrow="How it works"
          title="Trained. Scored openly. Certified. Put in front of work."
          sub="No mystery, no hidden marks. Here is exactly what happens."
        />
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            [
              '1 · Trained',
              'Live online workshops plus practice calls with AI buyers. Plain language throughout.',
            ],
            [
              '2 · Scored 12 of 16',
              'Our marking sheet (the “rubric”) scores 8 skills, 0–2 points each. Pass mark: 12 of 16. You see every mark.',
            ],
            [
              '3 · Certified',
              'Pass, and you get a certificate employers can verify — plus assessed work you can show them.',
            ],
            [
              '4 · Put in front of work',
              'Strong graduates join our talent pool and may be considered for real client work as assignments arise.',
            ],
          ].map(([title, body]) => (
            <article
              key={title}
              className="rounded-3xl border bg-white p-5"
              style={{ borderColor: LINE }}
            >
              <h3 className="font-extrabold" style={{ color: NAVY }}>
                {title}
              </h3>
              <p className="mt-2 text-[14px] leading-relaxed" style={{ color: MUTED }}>
                {body}
              </p>
            </article>
          ))}
        </div>
        <div className="mt-6 grid items-center gap-6 lg:grid-cols-2">
          <div
            className="relative aspect-[16/10] overflow-hidden rounded-3xl border"
            style={{ borderColor: LINE }}
          >
            <Image
              src="/images/dss/practice-notebook.webp"
              alt="A notebook and pen used for practising sales call notes"
              fill
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="object-cover object-top"
            />
          </div>
          <div>
            <h3 className="text-xl font-extrabold">What you walk away with</h3>
            <ul
              className="mt-3 space-y-2 text-[15px] leading-relaxed"
              style={{ color: MUTED }}
            >
              <li>✓ Real practice, scored — not just videos watched</li>
              <li>✓ A portfolio of assessed work to show employers</li>
              <li>✓ A verifiable certificate when you pass 12 of 16</li>
              <li>✓ A clear next step, whichever programme you choose</li>
            </ul>
          </div>
        </div>
      </section>


      {/* Mentors, projects, career support, interview prep (15 Dec 2026) */}
      <section id="career-support" className="border-y bg-white" style={{ borderColor: LINE }}>
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
          <SectionHead
            eyebrow="Mentors · Projects · Career · Interviews"
            title="Not a course you watch. A programme that walks with you into work."
            sub="Sprint and Flagship now include a pod mentor, portfolio projects, interview preparation and career support after you finish. Starter stays self-paced."
          />
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {DSS_CAREER_PILLARS.map((pillar) => (
              <article key={pillar.id} className="rounded-3xl border p-6" style={{ borderColor: LINE, background: TINT }}>
                <p className="text-[11px] font-bold uppercase tracking-[0.16em]" style={{ color: ELECTRIC }}>{pillar.plain}</p>
                <h3 className="mt-1 text-lg font-extrabold" style={{ color: NAVY }}>{pillar.title}</h3>
                <p className="mt-2 text-[14px] leading-relaxed" style={{ color: MUTED }}>{pillar.summary}</p>
                <ul className="mt-3 space-y-1.5 text-[14px] leading-relaxed" style={{ color: MUTED }}>
                  {pillar.points.map((point) => (<li key={point}>✓ {point}</li>))}
                </ul>
              </article>
            ))}
          </div>
          <div className="mt-6 rounded-3xl border p-6" style={{ borderColor: LINE }}>
            <h3 className="font-extrabold" style={{ color: NAVY }}>The offer, in the open</h3>
            <ul className="mt-3 space-y-2 text-[14px] leading-relaxed" style={{ color: MUTED }}>
              <li><strong style={{ color: INK }}>Career Sprint:</strong> Full tuition ₦150,000 · First-cohort scholarship (locked rate): you pay ₦50,000 · You save ₦100,000. Or 2 × ₦75,000 instalments. 30-day money-back guarantee.</li>
              <li><strong style={{ color: INK }}>Both Routes Flagship:</strong> Full tuition ₦250,000 · Founding January cohort ₦225,000 (you save ₦25,000) · First-cohort scholarship (locked rate): you pay ₦75,000 · You save ₦175,000.</li>
              <li><strong style={{ color: INK }}>Starter:</strong> ₦20,000, fully credited toward Sprint or Flagship. {DSS_GRANDFATHER_NOTE}</li>
            </ul>
            <p className="mt-3 text-[13px] leading-relaxed" style={{ color: MUTED }}>{DSS_CAREER_HONESTY}</p>
          </div>
        </div>
      </section>

      {/* Programmes + fees */}
      <section
        id="programmes"
        className="border-y bg-white"
        style={{ borderColor: LINE }}
      >
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16" id="fees">
          <SectionHead
            eyebrow="Programmes & fees"
            title="Pick your starting point. Prices are published — same for everyone."
            sub="Pay in full or in instalments. Enrol below, or apply first if you want guidance."
          />
          <div className="mt-8 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {ladder.map((product) => {
              const copy = PLAIN[product.slug] ?? {
                who: product.targetAudience,
                outcome: product.deliverables[0] ?? product.description,
                points: product.features,
                cta: `Enrol — ${product.shortTitle}`,
              };
              const highlight = product.slug === 'dss-career-sprint';
              return (
                <article
                  key={product.slug}
                  className="flex flex-col rounded-3xl border p-6"
                  style={{
                    borderColor: highlight ? ELECTRIC : LINE,
                    borderWidth: highlight ? 2 : 1,
                    background: highlight ? TINT : '#FFFFFF',
                  }}
                >
                  {product.badge ? (
                    <p
                      className="text-[11px] font-bold uppercase tracking-[0.14em]"
                      style={{ color: ELECTRIC }}
                    >
                      {product.badge}
                    </p>
                  ) : null}
                  <h3 className="mt-1 text-xl font-extrabold" style={{ color: INK }}>
                    {product.title}
                  </h3>
                  <p className="mt-1 text-[13px] font-semibold" style={{ color: NAVY }}>
                    {product.duration}
                  </p>
                  {copy ? (
                    <>
                      <p className="mt-3 text-[14px] leading-relaxed" style={{ color: MUTED }}>
                        <strong style={{ color: INK }}>Who:</strong> {copy.who}
                      </p>
                      <p className="mt-1 text-[14px] leading-relaxed" style={{ color: MUTED }}>
                        <strong style={{ color: INK }}>Outcome:</strong> {copy.outcome}
                      </p>
                      <ul
                        className="mt-3 space-y-1.5 text-[14px] leading-relaxed"
                        style={{ color: MUTED }}
                      >
                        {copy.points.map((point) => (
                          <li key={point}>✓ {point}</li>
                        ))}
                      </ul>
                    </>
                  ) : null}
                  <div className="mt-5 border-t pt-4" style={{ borderColor: LINE }}>
                    <PriceBlock product={product} />
                  </div>
                  <button
                    type="button"
                    onClick={() => openCheckout(product)}
                    className="mt-5 w-full rounded-full px-6 py-3.5 text-[15px] font-bold text-white"
                    style={{ background: highlight ? ELECTRIC : NAVY }}
                  >
                    {copy?.cta ?? `Enrol — ${product.shortTitle}`}
                  </button>
                  <p className="mt-2 text-center text-[12px]" style={{ color: MUTED }}>
                    {product.certificationName}
                  </p>
                </article>
              );
            })}
          </div>

          {/* Instalments, simply */}
          <div
            className="mt-8 rounded-3xl border p-6 sm:p-8"
            style={{ borderColor: LINE, background: TINT }}
          >
            <h3 className="text-lg font-extrabold" style={{ color: NAVY }}>
              Instalments, simply
            </h3>
            <div
              className="mt-3 grid gap-3 text-[14px] leading-relaxed sm:grid-cols-3"
              style={{ color: MUTED }}
            >
              <p>
                <strong style={{ color: INK }}>Split any fee in 2.</strong>{' '}
                ₦150,000 becomes 2 × ₦75,000. Both Routes can also split in 3.
              </p>
              <p>
                <strong style={{ color: INK }}>Same total.</strong> Splitting
                costs nothing extra. Pay the first part today to enrol.
              </p>
              <p>
                <strong style={{ color: INK }}>Starter counts.</strong> Your{' '}
                {formatPrice(DSS_STARTER_CREDIT_NGN)} Starter fee comes off
                Sprint or Flagship automatically.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Guarantee band */}
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div
          className="rounded-3xl border bg-white p-6 sm:p-8"
          style={{ borderColor: LINE }}
        >
          <p
            className="text-[11px] font-bold uppercase tracking-[0.18em]"
            style={{ color: ELECTRIC }}
          >
            Career Sprint guarantee
          </p>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight">
            30 days to decide. Money back if it is not for you.
          </h2>
          <p
            className="mt-2 max-w-2xl text-[15px] leading-relaxed"
            style={{ color: MUTED }}
          >
            The guarantee covers the 4-Week Career Sprint only, under the terms
            in our{' '}
            <Link href="/refund-policy" className="font-semibold underline" style={{ color: NAVY }}>
              refund policy
            </Link>
            . No pressure, no hard feelings — read the terms before you enrol.
          </p>
        </div>
      </section>

      {/* Curriculum snapshot */}
      <section className="mx-auto max-w-6xl px-4 pb-12 sm:px-6 sm:pb-16">
        <SectionHead
          eyebrow="Inside the Sprint"
          title="Four weeks, week by week."
          sub="12 live workshops. Each week ends with work you keep."
        />
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SPRINT_WEEKS.map((week) => (
            <article
              key={week.weekNumber}
              className="rounded-3xl border bg-white p-5"
              style={{ borderColor: LINE }}
            >
              <p
                className="text-[12px] font-bold uppercase tracking-wide"
                style={{ color: ELECTRIC }}
              >
                Week {week.weekNumber} · Workshops {week.workshops.join(', ')}
              </p>
              <h3 className="mt-2 font-extrabold leading-snug" style={{ color: NAVY }}>
                {week.title}
              </h3>
              <p className="mt-2 text-[14px] leading-relaxed" style={{ color: MUTED }}>
                {week.evidence}
              </p>
            </article>
          ))}
        </div>
        <div className="mt-10">
          <SectionHead
            eyebrow="Expanded curriculum"
            title="Brand You, proof, and the 30-Day Booked Calls Challenge."
            sub="Built into the existing Starter, Sprint and Flagship structure — same weeks, same published prices, same 12-of-16 certification rubric."
          />
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {DSS_CURRICULUM_EXPANSIONS.map((item) => (
              <article key={item.id} className="rounded-3xl border bg-white p-6" style={{ borderColor: LINE }}>
                <p className="text-[11px] font-bold uppercase tracking-[0.16em]" style={{ color: ELECTRIC }}>{item.where}</p>
                <h3 className="mt-1 text-lg font-extrabold" style={{ color: NAVY }}>{item.title}</h3>
                <p className="mt-2 text-[14px] leading-relaxed" style={{ color: MUTED }}>{item.summary}</p>
                <ul className="mt-3 space-y-1.5 text-[14px] leading-relaxed" style={{ color: MUTED }}>
                  {item.points.map((point) => (<li key={point}>✓ {point}</li>))}
                </ul>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Apply / enquiry */}
      <section
        id="apply"
        className="border-y bg-white"
        style={{ borderColor: LINE }}
      >
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-2">
          <div>
            <SectionHead
              eyebrow="Apply / ask admissions"
              title="Not sure where to start? Tell us your goal."
              sub="Send this short form. Admissions replies with your best starting point and next step — no obligation."
            />
            <ul
              className="mt-5 space-y-2 text-[15px] leading-relaxed"
              style={{ color: MUTED }}
            >
              <li>✓ Outside Nigeria? Pay the $199 Sprint price in US dollars at checkout.</li>
              <li>✓ Unsure between programmes? We will recommend one.</li>
              <li>✓ Ready now? You can also enrol directly above.</li>
            </ul>
          </div>
          {applyState === 'sent' ? (
            <div
              className="rounded-3xl border p-6"
              style={{ borderColor: LINE, background: TINT }}
              role="status"
            >
              <h3 className="text-lg font-extrabold" style={{ color: NAVY }}>
                Received — thank you.
              </h3>
              <p className="mt-2 text-[15px] leading-relaxed" style={{ color: MUTED }}>
                Admissions will reply to your email with your next step. Meanwhile,
                the free masterclass is a good place to begin.
              </p>
              <Link
                href="/dss/masterclass"
                className="mt-4 inline-block rounded-full px-6 py-3 text-sm font-bold text-white"
                style={{ background: ELECTRIC }}
              >
                Watch the free masterclass
              </Link>
            </div>
          ) : (
            <form onSubmit={submitApply} className="space-y-4">
              <div>
                <label htmlFor={`${uid}-apply-name`} className="mb-1 block text-sm font-bold">
                  Your name *
                </label>
                <input
                  id={`${uid}-apply-name`}
                  required
                  autoComplete="name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className={inputCls}
                  style={inputStyle}
                />
              </div>
              <div>
                <label htmlFor={`${uid}-apply-email`} className="mb-1 block text-sm font-bold">
                  Email *
                </label>
                <input
                  id={`${uid}-apply-email`}
                  type="email"
                  required
                  autoComplete="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className={inputCls}
                  style={inputStyle}
                />
              </div>
              <div>
                <label htmlFor={`${uid}-apply-phone`} className="mb-1 block text-sm font-bold">
                  Phone / WhatsApp (optional)
                </label>
                <input
                  id={`${uid}-apply-phone`}
                  type="tel"
                  autoComplete="tel"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className={inputCls}
                  style={inputStyle}
                />
              </div>
              <div>
                <label htmlFor={`${uid}-apply-goal`} className="mb-1 block text-sm font-bold">
                  Your goal *
                </label>
                <select
                  id={`${uid}-apply-goal`}
                  required
                  value={form.goal}
                  onChange={(e) => setForm({ ...form, goal: e.target.value })}
                  className={inputCls}
                  style={inputStyle}
                >
                  <option value="">Choose one…</option>
                  <option>Get a remote setter job</option>
                  <option>Get a remote closer job</option>
                  <option>Grow sales in my own business</option>
                  <option>Explore — not sure yet</option>
                </select>
              </div>
              <div>
                <label htmlFor={`${uid}-apply-route`} className="mb-1 block text-sm font-bold">
                  Programme you are considering
                </label>
                <select
                  id={`${uid}-apply-route`}
                  value={form.route}
                  onChange={(e) => setForm({ ...form, route: e.target.value })}
                  className={inputCls}
                  style={inputStyle}
                >
                  <option>Not sure yet</option>
                  <option>Free masterclass</option>
                  {ladder.map((p) => (
                    <option key={p.slug}>{p.title}</option>
                  ))}
                </select>
              </div>
              <label className="flex items-start gap-3 text-[14px] leading-relaxed" style={{ color: MUTED }}>
                <input
                  type="checkbox"
                  required
                  checked={form.consent}
                  onChange={(e) => setForm({ ...form, consent: e.target.checked })}
                  className="mt-1 h-4 w-4 shrink-0"
                />
                <span>I agree to be contacted about Digital Sales School programmes.</span>
              </label>
              {applyError ? (
                <p role="alert" className="text-sm font-semibold text-red-700">
                  {applyError}
                </p>
              ) : null}
              <button
                type="submit"
                disabled={applyState === 'sending'}
                aria-busy={applyState === 'sending' || undefined}
                className="dss-btn dss-btn--primary min-h-[52px] w-full rounded-full px-6 py-3.5 text-[15px]"
                style={{ background: NAVY }}
              >
                {applyState === 'sending' ? 'Sending…' : 'Send to admissions'}
              </button>
              <p className="text-[13px]" style={{ color: MUTED }}>
                What happens next: admissions replies by email with your
                recommended starting point.
              </p>
            </form>
          )}
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16">
        <SectionHead eyebrow="Questions" title="Plain answers." />
        <div className="mt-6 space-y-3">
          {FAQS.map((faq) => (
            <details
              key={faq.q}
              className="rounded-2xl border bg-white px-5 py-4"
              style={{ borderColor: LINE }}
            >
              <summary className="cursor-pointer font-bold" style={{ color: NAVY }}>
                {faq.q}
              </summary>
              <p className="mt-2 text-[14px] leading-relaxed" style={{ color: MUTED }}>
                {faq.a}
              </p>
            </details>
          ))}
        </div>
      </section>

      {/* Closing navy band + honest small print */}
      <section style={{ background: NAVY }} className="text-white">
        <div className="mx-auto max-w-6xl px-4 py-12 text-center sm:px-6 sm:py-16">
          <h2 className="mx-auto max-w-2xl text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">
            Start free. Or start for ₦20,000 — credited toward everything after.
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-[15px] leading-relaxed text-white/80">
            Your next step takes one minute: watch the masterclass, enrol in
            Starter, or apply and let admissions guide you.
          </p>
          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <Link
              href="/dss/masterclass"
              className="rounded-full bg-white px-7 py-3.5 text-[15px] font-bold"
              style={{ color: NAVY }}
            >
              Watch the free masterclass
            </Link>
            <a
              href="#programmes"
              className="rounded-full border border-white/40 px-7 py-3.5 text-[15px] font-bold text-white"
            >
              See programmes &amp; fees
            </a>
          </div>
          <p className="mx-auto mt-8 max-w-3xl text-left text-[12px] leading-relaxed text-white/60">
            * Earnings honesty: trained setters typically earn $800–$1,800/month
            once ramped; experienced closers typically earn 10–15% of the deals
            they close. These are advertised ranges as of December 2026, not a
            guarantee — your results depend on your effort, skill and the role
            you land. We do not guarantee jobs, placements or client work.
            Photos on this page are illustrative, not DSS students. Prices are
            published and identical for everyone; the Both Routes founding-cohort
            price applies to the January 2027 group. Pay in naira in Nigeria,
            or in US dollars outside Nigeria — Sprint international price $199.
          </p>
        </div>
      </section>

      <BrevoNewsletterSection
        id="dss-newsletter"
        badge="REMOTE SALES LESSONS"
        headline="Start building your remote sales skills."
        description="Get practical appointment-setting lessons and updates about upcoming DSS training."
        accessibleTitle="Subscribe to Digital Sales School lessons"
        theme="dss"
      />

      <footer className="border-t bg-white" style={{ borderColor: LINE }}>
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 py-8 text-sm sm:flex-row sm:items-center sm:px-6">
          <DSSLogo variant="full" size="sm" theme="dark" alt="Digital Sales School" />
          <p style={{ color: MUTED }}>
            Digital Sales School — practical sales training powered by Closecraft.
          </p>
          <nav aria-label="Footer" className="flex flex-wrap gap-5 font-semibold" style={{ color: NAVY }}>
            <Link href="/" className="hover:underline">
              Closecraft
            </Link>
            <Link href="/login" className="hover:underline">
              Student login
            </Link>
            <Link href="/refund-policy" className="hover:underline">
              Refund policy
            </Link>
            <Link href="/dss/help" className="hover:underline">
              Help Centre
            </Link>
          </nav>
        </div>
      </footer>

      {/* Checkout modal */}
      {checkoutProduct ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
          onClick={() => setCheckoutProduct(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Enrol in ${checkoutProduct.title}`}
            className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-6 sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-extrabold" style={{ color: INK }}>
                  {checkoutProduct.title}
                </h2>
                <p className="mt-0.5 text-[13px]" style={{ color: MUTED }}>
                  {checkoutProduct.duration}
                </p>
              </div>
              <button
                ref={closeRef}
                type="button"
                onClick={() => setCheckoutProduct(null)}
                aria-label="Close checkout"
                className="shrink-0 rounded-full border px-3 py-1.5 text-sm font-bold"
                style={{ borderColor: LINE, color: NAVY }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={submitCheckout} className="mt-5 space-y-4">
              <div>
                <label htmlFor={nameId} className="mb-1 block text-sm font-bold">
                  Full name *
                </label>
                <input
                  id={nameId}
                  required
                  autoComplete="name"
                  value={learnerName}
                  onChange={(e) => setLearnerName(e.target.value)}
                  className={inputCls}
                  style={inputStyle}
                />
              </div>
              <div>
                <label htmlFor={emailId} className="mb-1 block text-sm font-bold">
                  Email *
                </label>
                <input
                  id={emailId}
                  type="email"
                  required
                  autoComplete="email"
                  value={learnerEmail}
                  onChange={(e) => setLearnerEmail(e.target.value)}
                  className={inputCls}
                  style={inputStyle}
                />
                <p className="mt-1 text-[12px]" style={{ color: MUTED }}>
                  Use your Starter email and your {formatPrice(DSS_STARTER_CREDIT_NGN)}{' '}
                  credit is applied automatically, if eligible.
                </p>
                <p className="mt-2 rounded-xl px-3 py-2 text-[13px] font-semibold" style={{ background: TINT, color: NAVY }}>
                  Pay → check your email → set your password → start Lesson 1.
                  No account yet? We create it for this email automatically.
                </p>
              </div>

              <fieldset>
                <legend className="mb-2 text-sm font-bold">Where are you paying from?</legend>
                <div className="grid grid-cols-2 gap-2">
                  {([
                    ['NGN', 'In Nigeria', 'Pay in naira'],
                    ['USD', 'Outside Nigeria', 'Pay in US dollars'],
                  ] as const).map(([cur, label, sub]) => (
                    <label key={cur} className="flex cursor-pointer items-center gap-2 rounded-2xl border px-3 py-3"
                      style={{ borderColor: checkoutCurrency === cur ? ELECTRIC : LINE, background: checkoutCurrency === cur ? TINT : '#FFFFFF' }}>
                      <input type="radio" name="checkoutCurrency" checked={checkoutCurrency === cur}
                        onChange={() => setCheckoutCurrency(cur)} />
                      <span className="text-[13px] font-semibold">{label}<br /><span style={{ color: MUTED }}>{sub}</span></span>
                    </label>
                  ))}
                </div>
                {checkoutCurrency === 'NGN' ? (
                  <div className="mt-2 grid grid-cols-2 gap-2" aria-label="Payment provider">
                    {([
                      ['bachs', 'Bachs (recommended)'],
                      ['paystack', 'Paystack'],
                    ] as const).map(([prov, label]) => (
                      <label key={prov} className="flex cursor-pointer items-center gap-2 rounded-2xl border px-3 py-2.5"
                        style={{ borderColor: checkoutProvider === prov ? ELECTRIC : LINE, background: checkoutProvider === prov ? TINT : '#FFFFFF' }}>
                        <input type="radio" name="checkoutProvider" checked={checkoutProvider === prov}
                          onChange={() => setCheckoutProvider(prov)} />
                        <span className="text-[13px] font-semibold">{label}</span>
                      </label>
                    ))}
                  </div>
                ) : null}
              </fieldset>

              {checkoutCurrency === 'USD' ? (
                <p className="rounded-2xl px-4 py-3 text-[14px] font-semibold leading-relaxed" style={{ background: '#EAF3FF', color: NAVY }}>
                  {scholarshipPriceUSDFor(checkoutProduct.slug)
                    ? `${scholarshipPriceUSDFor(checkoutProduct.slug)!.line}. If you hold a scholarship award, check out with your application email and your half applies automatically.`
                    : `Full tuition ${formatUSD(checkoutProduct.priceUSD)}.`}
                  {' '}Card/payment fees, if any, are shown before you confirm.
                </p>
              ) : scholarshipPriceFor(checkoutProduct.slug) ? (
                <p className="rounded-2xl px-4 py-3 text-[14px] font-semibold leading-relaxed" style={{ background: '#EAF3FF', color: NAVY }}>
                  {scholarshipPriceFor(checkoutProduct.slug)!.line}. If you hold a scholarship
                  award, check out with your application email and your half applies automatically
                  — instalments split what you pay.
                </p>
              ) : null}
              {checkoutCurrency === 'NGN' ? (
              <fieldset>
                <legend className="mb-2 text-sm font-bold">How will you pay?</legend>
                <div className="space-y-2">
                  <label
                    className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border px-4 py-3"
                    style={{
                      borderColor: paymentPlanChoice === 'full' ? ELECTRIC : LINE,
                      background: paymentPlanChoice === 'full' ? TINT : '#FFFFFF',
                    }}
                  >
                    <span className="flex items-center gap-2 text-[14px] font-semibold">
                      <input
                        type="radio"
                        name="paymentPlan"
                        checked={paymentPlanChoice === 'full'}
                        onChange={() => setPaymentPlanChoice('full')}
                      />
                      Pay in full
                    </span>
                    <span className="font-extrabold" style={{ color: NAVY }}>
                      {formatPrice(payable)}
                    </span>
                  </label>
                  {checkoutProduct.instalmentOptions.map((count) => {
                    const parts = displaySplits(payable, count);
                    const active =
                      paymentPlanChoice === 'instalments' && instalmentCount === count;
                    return (
                      <label
                        key={count}
                        className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border px-4 py-3"
                        style={{
                          borderColor: active ? ELECTRIC : LINE,
                          background: active ? TINT : '#FFFFFF',
                        }}
                      >
                        <span className="flex items-center gap-2 text-[14px] font-semibold">
                          <input
                            type="radio"
                            name="paymentPlan"
                            checked={active}
                            onChange={() => {
                              setPaymentPlanChoice('instalments');
                              setInstalmentCount(count);
                            }}
                          />
                          {count} instalments
                        </span>
                        <span className="text-right text-[13px]" style={{ color: MUTED }}>
                          {parts.map((n) => formatPrice(n)).join(' + ')}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
              ) : null}

              <div
                className="rounded-2xl px-4 py-3 text-[14px] leading-relaxed"
                style={{ background: TINT, color: MUTED }}
              >
                <p>
                  <strong style={{ color: NAVY }}>
                    Due today: {checkoutCurrency === 'USD' ? formatUSD(checkoutProduct.priceUSD) : formatPrice(dueToday)}
                  </strong>
                  {checkoutCurrency === 'NGN' && paymentPlanChoice === 'instalments'
                    ? ` of ${formatPrice(payable)} total.`
                    : checkoutCurrency === 'USD' && scholarshipPriceUSDFor(checkoutProduct.slug)
                      ? ' Scholarship holders pay half — applied automatically with your application email.'
                      : '.'}
                </p>
                <p className="mt-1">
                  What happens next: you go to our secure payment page to confirm
                  the final amount and pay. Then we email your access details.
                </p>
              </div>

              {checkoutError ? (
                <p role="alert" className="text-sm font-semibold text-red-700">
                  {checkoutError}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={checkoutLoading}
                aria-busy={checkoutLoading || undefined}
                className="dss-btn dss-btn--accent min-h-[52px] w-full rounded-full px-6 py-3.5 text-[15px]"
                style={{ background: ELECTRIC }}
              >
                {checkoutLoading
                  ? 'Starting checkout…'
                  : checkoutCurrency === 'USD'
                    ? `Continue to payment — ${formatUSD(checkoutProduct.priceUSD)}`
                    : `Continue to payment — ${formatPrice(dueToday)} today`}
              </button>
              <p className="text-center text-[12px]" style={{ color: MUTED }}>
                Secure checkout. Your place opens after payment is confirmed —
                we email your access details.
              </p>
            </form>
          </div>
        </div>
      ) : null}
    </main>
  );
}
