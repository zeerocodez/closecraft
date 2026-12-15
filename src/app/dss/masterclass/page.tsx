import React from 'react';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  BadgeCheck,
  CalendarClock,
  Check,
  MessagesSquare,
  NotebookPen,
  PhoneCall,
  Sparkles,
  Video,
} from 'lucide-react';
import { DSSLogo } from '@/components/ui/Logo';
import {
  DSS_FOUNDING_BUNDLE_NGN,
  formatPrice,
  getDSSProduct,
} from '@/lib/dss/products';
import MasterclassClient from './MasterclassClient';

export const metadata: Metadata = {
  title: 'Free Remote Sales Masterclass for Beginners | Digital Sales School',
  description:
    'A free, beginner-friendly online masterclass: what remote setters and closers actually do, how the money works, one real tactic taught live, and live Q&A. Register free — session details confirmed by email.',
  alternates: {
    canonical: 'https://www.closecrafthq.com/dss/masterclass',
  },
  openGraph: {
    title: 'Free Remote Sales Masterclass for Beginners | Digital Sales School',
    description:
      'What setters and closers do, how the money works, and your first real tactic — taught live, free, for complete beginners.',
    url: 'https://www.closecrafthq.com/dss/masterclass',
    siteName: 'Digital Sales School',
    locale: 'en_US',
    type: 'website',
    images: [
      {
        url: '/images/dss-masterclass-og.png',
        width: 1200,
        height: 630,
        alt: 'Digital Sales School — Free Remote Sales Masterclass',
        type: 'image/png',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Free Remote Sales Masterclass for Beginners | Digital Sales School',
    description:
      'What setters and closers do, how the money works, and your first real tactic — taught live, free, for complete beginners.',
    images: ['/images/dss-masterclass-og.png'],
    creator: '@closecrafthq',
  },
};

const NAVY = '#0A2E6E';

const HERO_POINTS = [
  'Free to attend',
  'Online — join from your phone',
  'Made for complete beginners',
  'Plan for about an hour',
] as const;

const LEARN_ITEMS = [
  {
    title: 'What the job actually is',
    body: 'A setter books sales calls. A closer runs the call and helps the buyer decide and pay. You will see what each person does, day to day.',
  },
  {
    title: 'How the money works — honestly',
    body: 'Real advertised ranges, explained in plain words. No hype, and no income promises. The numbers are below.',
  },
  {
    title: 'Your first real tactic, taught live',
    body: 'The 3-question opener: ask permission, name one likely problem, offer a short next step. You leave with words you can actually use.',
  },
  {
    title: 'The experience trap — and the way out',
    body: 'Companies want experience. Beginners have none. DSS: train, get scored (pass mark 12 of 16), get certified, get put in front of work.',
  },
  {
    title: 'Mentor-hosted demo + cold-sales practice',
    body: 'Weekend masterclasses are hosted by DSS mentors: watch the full sales process demonstrated live, try a cold opener yourself, and get kind, specific feedback on the spot.',
  },
  {
    title: 'Live Q&A',
    body: 'Ask anything. “Am I too shy?” “Do I need a laptop?” “Where do the jobs come from?” Straight answers, live.',
  },
] as const;

const EXPECT_ITEMS = [
  {
    icon: Sparkles,
    title: 'Free',
    body: 'No card. No payment. Register and come.',
  },
  {
    icon: Video,
    title: 'Online',
    body: 'Join from your phone or laptop, wherever you are.',
  },
  {
    icon: MessagesSquare,
    title: 'Beginner-friendly',
    body: 'Every sales word explained. No jargon left standing.',
  },
  {
    icon: NotebookPen,
    title: 'Bring a notebook',
    body: 'Or just your phone. You will want to write the tactic down.',
  },
] as const;

const NEXT_STEPS = [
  {
    title: 'Register free',
    body: 'Name, email, your goal. That is it.',
  },
  {
    title: 'Check your email',
    body: 'Admissions confirms your session details by email.',
  },
  {
    title: 'Attend and ask',
    body: 'Learn the tactic. Ask your questions live. Then decide.',
  },
] as const;

export default function DSSMasterclassPage() {
  const starter = getDSSProduct('dss-starter');
  const sprint = getDSSProduct('dss-career-sprint');

  const starterPrice = formatPrice(starter?.priceNGN ?? 20000);
  const sprintPrice = formatPrice(sprint?.priceNGN ?? 150000);
  const sprintInstalment = formatPrice(
    sprint?.instalmentPlan.perInstalmentNGN ?? 75000,
  );
  const flagshipFoundingPrice = formatPrice(DSS_FOUNDING_BUNDLE_NGN);

  const ladder = [
    {
      step: 'Step 1',
      name: 'Starter',
      price: starterPrice,
      body: 'Your gentle first step. The full fee is credited toward the Sprint or Flagship when you upgrade — you never pay it twice.',
    },
    {
      step: 'Step 2',
      name: 'Career Sprint',
      price: sprintPrice,
      body: `Four weeks, 12 live workshops, pod mentor, portfolio projects, interview prep and 30 days career support. Pay in two parts: 2 × ${sprintInstalment}. Covered by a 30-day money-back guarantee.`,
    },
    {
      step: 'Step 3',
      name: 'Flagship bundle',
      price: flagshipFoundingPrice,
      body: 'The complete setter + closer programme. Founding price for the January 2027 cohort.',
    },
  ] as const;

  return (
    <div className="dss-public min-h-screen overflow-x-clip bg-[#F8FBFF] font-sans text-slate-900 antialiased selection:bg-[#036DFF]/15">
      {/* Header */}
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
        <DSSLogo theme="dark" size="md" href="/dss" priority />
        <nav aria-label="Masterclass" className="flex items-center gap-2 sm:gap-4">
          <Link
            href="/dss"
            className="inline-flex min-h-[48px] items-center px-2 text-sm font-bold text-[#0A2E6E] transition hover:text-[#036DFF] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#036DFF]/30 rounded-lg"
          >
            See programmes
          </Link>
          <a
            href="#register"
            className="inline-flex min-h-[48px] items-center rounded-xl bg-[#0A2E6E] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#0d3a8a] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#036DFF]/40"
          >
            Register free
          </a>
        </nav>
      </header>

      <main>
        {/* Hero — free, what, who, next step in 10 seconds */}
        <section className="mx-auto grid w-full max-w-6xl items-center gap-10 px-5 pb-14 pt-4 sm:px-8 lg:grid-cols-2 lg:gap-14 lg:pb-20 lg:pt-10">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-2 rounded-full border border-[#036DFF]/25 bg-white px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wider text-[#0A2E6E]">
              <span className="h-2 w-2 rounded-full bg-[#036DFF]" aria-hidden="true" />
              Free masterclass · For complete beginners
            </p>
            <h1 className="mt-5 text-4xl font-extrabold leading-[1.08] tracking-tight text-[#0A2E6E] sm:text-5xl lg:text-6xl">
              Remote sales,
              <br />
              explained from zero.
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-slate-700">
              What setters and closers actually do. How the money works. And
              your first real tactic — taught live.
            </p>
            <p className="mt-3 max-w-xl text-base leading-relaxed text-slate-600">
              Never sold anything? Perfect. This session assumes nothing.
            </p>

            <ul className="mt-7 grid gap-2.5 sm:grid-cols-2">
              {HERO_POINTS.map((point) => (
                <li
                  key={point}
                  className="flex items-center gap-2.5 text-base font-semibold text-slate-800"
                >
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#036DFF]/10 text-[#036DFF]">
                    <Check className="h-4 w-4" aria-hidden="true" />
                  </span>
                  {point}
                </li>
              ))}
            </ul>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <a
                href="#register"
                className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-xl bg-[#0A2E6E] px-7 py-3.5 text-base font-bold text-white shadow-lg shadow-[#0A2E6E]/15 transition hover:bg-[#0d3a8a] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#036DFF]/40"
              >
                Save my free seat
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </a>
              <a
                href="#learn"
                className="inline-flex min-h-[56px] items-center justify-center rounded-xl border border-slate-300 bg-white px-7 py-3.5 text-base font-bold text-[#0A2E6E] transition hover:border-[#036DFF]/50 hover:text-[#036DFF] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#036DFF]/30"
              >
                See what you&rsquo;ll learn
              </a>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-slate-500">
              Register in under a minute. Admissions confirms your session
              details by email.
            </p>
          </div>

          <div className="min-w-0">
            <div className="relative overflow-hidden rounded-[2rem] shadow-2xl shadow-[#0A2E6E]/15">
              <Image
                src="/images/dss/hero-sales-woman.webp"
                alt="A remote sales professional wearing a headset, working at a laptop"
                width={1080}
                height={1350}
                priority
                sizes="(max-width: 1024px) 100vw, 560px"
                className="aspect-[4/5] w-full object-cover object-top"
              />
              <p className="absolute bottom-4 left-4 right-4 rounded-2xl bg-white/95 px-4 py-3 text-sm font-semibold leading-relaxed text-[#0A2E6E] shadow-lg sm:right-auto sm:max-w-xs">
                Real work. Real conversations. Done from a phone or laptop.
              </p>
            </div>
          </div>
        </section>

        {/* Plain-words definitions */}
        <section
          aria-label="Setter and closer, in plain words"
          className="mx-auto grid w-full max-w-6xl gap-4 px-5 pb-14 sm:grid-cols-2 sm:px-8 lg:pb-20"
        >
          <div className="min-w-0 rounded-3xl border border-slate-200 bg-white p-6 sm:p-7">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#036DFF]/10 text-[#036DFF]">
              <CalendarClock className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-xl font-extrabold tracking-tight text-[#0A2E6E]">
              Setter = books the calls
            </h2>
            <p className="mt-2 text-base leading-relaxed text-slate-700">
              The person who starts conversations and books sales calls into
              the calendar.
            </p>
          </div>
          <div className="min-w-0 rounded-3xl border border-slate-200 bg-white p-6 sm:p-7">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#036DFF]/10 text-[#036DFF]">
              <PhoneCall className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-xl font-extrabold tracking-tight text-[#0A2E6E]">
              Closer = runs the call
            </h2>
            <p className="mt-2 text-base leading-relaxed text-slate-700">
              The person who runs the call and helps the buyer decide — and
              pay.
            </p>
          </div>
        </section>

        {/* What you'll learn */}
        <section id="learn" className="scroll-mt-6 bg-white">
          <div className="mx-auto w-full max-w-6xl px-5 py-14 sm:px-8 lg:py-20">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#036DFF]">
              Inside the session
            </p>
            <h2 className="mt-3 max-w-2xl text-3xl font-extrabold leading-tight tracking-tight text-[#0A2E6E] sm:text-4xl">
              What you&rsquo;ll learn
            </h2>
            <p className="mt-3 max-w-2xl text-lg leading-relaxed text-slate-600">
              Five things. Short, clear, useful — even if you never enrol.
            </p>

            <ol className="mt-10 grid gap-4 md:grid-cols-2">
              {LEARN_ITEMS.map((item, index) => (
                <li
                  key={item.title}
                  className={`min-w-0 rounded-3xl border border-slate-200 bg-[#F8FBFF] p-6 sm:p-7 ${
                    index === LEARN_ITEMS.length - 1 ? 'md:col-span-2' : ''
                  }`}
                >
                  <span className="text-sm font-extrabold text-[#036DFF]">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <h3 className="mt-2 text-xl font-extrabold tracking-tight text-[#0A2E6E]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-base leading-relaxed text-slate-700">
                    {item.body}
                  </p>
                </li>
              ))}
            </ol>

            {/* Honest money */}
            <div className="mt-6 rounded-3xl border border-[#036DFF]/20 bg-[#F8FBFF] p-6 sm:p-8">
              <h3 className="text-xl font-extrabold tracking-tight text-[#0A2E6E]">
                The money, in plain words
              </h3>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div className="min-w-0 rounded-2xl bg-white p-5">
                  <p className="text-sm font-bold uppercase tracking-wide text-slate-500">
                    Trained setters
                  </p>
                  <p className="mt-1.5 text-2xl font-extrabold tracking-tight text-[#0A2E6E] sm:text-3xl">
                    $800–$1,800<span className="text-base font-bold text-slate-500">/month</span>
                  </p>
                  <p className="mt-1.5 text-base leading-relaxed text-slate-700">
                    Typically, once ramped up in the role.
                  </p>
                </div>
                <div className="min-w-0 rounded-2xl bg-white p-5">
                  <p className="text-sm font-bold uppercase tracking-wide text-slate-500">
                    Experienced closers
                  </p>
                  <p className="mt-1.5 text-2xl font-extrabold tracking-tight text-[#0A2E6E] sm:text-3xl">
                    10–15%<span className="text-base font-bold text-slate-500"> of deals</span>
                  </p>
                  <p className="mt-1.5 text-base leading-relaxed text-slate-700">
                    Commission on the sales they close.
                  </p>
                </div>
              </div>
              <p className="mt-5 text-sm leading-relaxed text-slate-500">
                Advertised ranges for remote setter and closer roles, as seen
                in December 2026. Pay varies by company, country, experience
                and results. These figures are information, not a guarantee
                or a promise of income — nobody honest can promise you that.
                What training changes is your skill and your proof.
              </p>
            </div>
          </div>
        </section>

        {/* What to expect + next steps */}
        <section className="mx-auto w-full max-w-6xl px-5 py-14 sm:px-8 lg:py-20">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#036DFF]">
            No surprises
          </p>
          <h2 className="mt-3 text-3xl font-extrabold leading-tight tracking-tight text-[#0A2E6E] sm:text-4xl">
            What to expect
          </h2>

          <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {EXPECT_ITEMS.map((item) => (
              <li
                key={item.title}
                className="min-w-0 rounded-3xl border border-slate-200 bg-white p-6"
              >
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#036DFF]/10 text-[#036DFF]">
                  <item.icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-lg font-extrabold tracking-tight text-[#0A2E6E]">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-base leading-relaxed text-slate-700">
                  {item.body}
                </p>
              </li>
            ))}
          </ul>

          <div className="mt-6 grid items-center gap-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
            <div className="min-w-0 overflow-hidden rounded-3xl">
              <Image
                src="/images/dss/practice-notebook.webp"
                alt="A sales professional wearing a headset, writing notes in a notebook"
                width={900}
                height={1350}
                sizes="(max-width: 1024px) 100vw, 480px"
                className="aspect-[4/3] w-full object-cover object-top lg:aspect-[4/5]"
              />
            </div>
            <div className="min-w-0">
              <h3 className="text-2xl font-extrabold tracking-tight text-[#0A2E6E]">
                Your next step, in three moves
              </h3>
              <ol className="mt-6 space-y-5">
                {NEXT_STEPS.map((step, index) => (
                  <li key={step.title} className="flex items-start gap-4">
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0A2E6E] text-sm font-extrabold text-white">
                      {index + 1}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-base font-extrabold text-slate-900">
                        {step.title}
                      </span>
                      <span className="mt-0.5 block text-base leading-relaxed text-slate-600">
                        {step.body}
                      </span>
                    </span>
                  </li>
                ))}
              </ol>
              <p className="mt-6 text-base leading-relaxed text-slate-600">
                Plan for about an hour. Come as you are — questions welcome.
              </p>
            </div>
          </div>
        </section>

        {/* Path after — optional, no pressure */}
        <section className="bg-white">
          <div className="mx-auto w-full max-w-6xl px-5 py-14 sm:px-8 lg:py-20">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#036DFF]">
              If you want more
            </p>
            <h2 className="mt-3 max-w-2xl text-3xl font-extrabold leading-tight tracking-tight text-[#0A2E6E] sm:text-4xl">
              The path after the masterclass
            </h2>
            <p className="mt-3 max-w-2xl text-lg leading-relaxed text-slate-600">
              The masterclass is free whether or not you ever enrol. If you
              do, here is the whole ladder — no hidden steps.
            </p>

            <ol className="mt-10 grid gap-4 md:grid-cols-3">
              {ladder.map((rung) => (
                <li
                  key={rung.name}
                  className="flex min-w-0 flex-col rounded-3xl border border-slate-200 bg-[#F8FBFF] p-6 sm:p-7"
                >
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#036DFF]">
                    {rung.step}
                  </p>
                  <h3 className="mt-2 text-xl font-extrabold tracking-tight text-[#0A2E6E]">
                    {rung.name}
                  </h3>
                  <p className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900">
                    {rung.price}
                  </p>
                  <p className="mt-3 text-base leading-relaxed text-slate-700">
                    {rung.body}
                  </p>
                </li>
              ))}
            </ol>

            <p className="mt-6 flex items-start gap-2.5 text-base leading-relaxed text-slate-600">
              <BadgeCheck
                className="mt-1 h-5 w-5 shrink-0 text-[#036DFF]"
                aria-hidden="true"
              />
              <span>
                Train, get scored against a published standard (pass mark 12
                of 16), get certified, get put in front of work.{' '}
                <Link
                  href="/dss"
                  className="font-bold text-[#0A2E6E] underline decoration-[#036DFF]/40 decoration-2 underline-offset-4 transition hover:text-[#036DFF] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#036DFF]/30 rounded"
                >
                  See all programmes and enrol
                </Link>
                .
              </span>
            </p>
          </div>
        </section>

        {/* Register */}
        <section
          id="register"
          className="mx-auto grid w-full max-w-6xl items-start gap-10 px-5 py-14 sm:px-8 lg:grid-cols-2 lg:gap-14 lg:py-20"
        >
          <div className="min-w-0 lg:pt-4">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#036DFF]">
              Free · Online · Beginners welcome
            </p>
            <h2 className="mt-3 text-3xl font-extrabold leading-tight tracking-tight text-[#0A2E6E] sm:text-4xl">
              Register for the free masterclass
            </h2>
            <p className="mt-4 max-w-xl text-lg leading-relaxed text-slate-700">
              One short form. Then admissions confirms your session details
              by email.
            </p>
            <ul className="mt-7 space-y-3">
              {[
                'What setters and closers do — in plain words',
                'How the money works, honestly',
                'One real tactic you can use straight away',
                'Live answers to your questions',
              ].map((point) => (
                <li
                  key={point}
                  className="flex items-start gap-3 text-base font-semibold text-slate-800"
                >
                  <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#036DFF]/10 text-[#036DFF]">
                    <Check className="h-4 w-4" aria-hidden="true" />
                  </span>
                  {point}
                </li>
              ))}
            </ul>
            <p className="mt-7 max-w-xl text-base leading-relaxed text-slate-600">
              Not ready to register?{' '}
              <Link
                href="/dss"
                className="font-bold text-[#0A2E6E] underline decoration-[#036DFF]/40 decoration-2 underline-offset-4 transition hover:text-[#036DFF] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#036DFF]/30 rounded"
              >
                Explore Digital Sales School first
              </Link>
              .
            </p>
          </div>

          <div className="min-w-0">
            <MasterclassClient />
          </div>
        </section>

        {/* Closing band — the one navy band */}
        <section style={{ backgroundColor: NAVY }}>
          <div className="mx-auto flex w-full max-w-6xl flex-col items-start gap-6 px-5 py-14 sm:px-8 lg:flex-row lg:items-center lg:justify-between lg:py-16">
            <div className="min-w-0">
              <h2 className="text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl">
                Start free. Decide after.
              </h2>
              <p className="mt-3 max-w-xl text-lg leading-relaxed text-blue-100">
                One session. Plain words. A real tactic. Then the choice is
                yours.
              </p>
            </div>
            <a
              href="#register"
              className="inline-flex min-h-[56px] shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-7 py-3.5 text-base font-bold text-[#0A2E6E] transition hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/50"
            >
              Save my free seat
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </a>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-5 py-8 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <p>Digital Sales School · CloseCraft</p>
        <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <Link
            href="/dss"
            className="inline-flex min-h-[44px] items-center font-semibold text-[#0A2E6E] transition hover:text-[#036DFF] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#036DFF]/30 rounded-lg"
          >
            Programmes
          </Link>
          <a
            href="#register"
            className="inline-flex min-h-[44px] items-center font-semibold text-[#0A2E6E] transition hover:text-[#036DFF] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#036DFF]/30 rounded-lg"
          >
            Free masterclass
          </a>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center font-semibold text-[#0A2E6E] transition hover:text-[#036DFF] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#036DFF]/30 rounded-lg"
          >
            CloseCraft home
          </Link>
        </nav>
      </footer>
    </div>
  );
}
