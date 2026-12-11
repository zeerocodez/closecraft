'use client';

import React, { FormEvent, useId, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Loader2, MailCheck } from 'lucide-react';

type Status = 'idle' | 'submitting' | 'success' | 'error';

const GOALS = [
  'Get my first remote sales job',
  'Earn extra income online',
  'Learn closing for my own business',
  'Just exploring — is this for me?',
] as const;

const inputClassName =
  'w-full min-h-[52px] rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-[#036DFF] focus:ring-4 focus:ring-[#036DFF]/15 disabled:cursor-not-allowed disabled:opacity-60';

const labelClassName = 'block text-sm font-bold text-[#0A2E6E]';

/**
 * Registration form for the free DSS masterclass.
 *
 * Posts to the shared DSS enquiry endpoint with route "Free Masterclass".
 * The endpoint is the source of truth: success is only shown after it
 * confirms, and session details are confirmed to the registrant by email
 * from admissions — this form never invents a date or time.
 */
export default function MasterclassClient() {
  const uid = useId();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [goal, setGoal] = useState('');
  const [consent, setConsent] = useState(false);
  // Honeypot: real people never see or fill this field.
  const [website, setWebsite] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  const submitting = status === 'submitting';

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setStatus('submitting');
    setErrorMessage('');

    try {
      const response = await fetch('/api/dss/enquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          goal,
          route: 'Free Masterclass',
          consent: true,
          website,
        }),
      });

      const data = (await response.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
      } | null;

      if (!response.ok || data?.success === false) {
        throw new Error(
          data?.error || 'Something went wrong. Please try again.',
        );
      }

      setStatus('success');
    } catch (error) {
      setStatus('error');
      setErrorMessage(
        error instanceof Error && error.message
          ? error.message
          : 'Something went wrong. Please check your connection and try again.',
      );
    }
  }

  if (status === 'success') {
    return (
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-[#0A2E6E]/5 sm:p-8">
        <div aria-live="polite">
          <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#036DFF]/10 text-[#036DFF]">
            <MailCheck className="h-7 w-7" aria-hidden="true" />
          </span>
          <h3 className="mt-5 text-2xl font-extrabold tracking-tight text-[#0A2E6E]">
            You&rsquo;re registered.
          </h3>
          <p className="mt-3 text-base leading-relaxed text-slate-700">
            <strong className="font-bold text-slate-900">Next step:</strong>{' '}
            check your email. Admissions will confirm your session details
            there — check spam or promotions if you don&rsquo;t see it.
          </p>
          <p className="mt-3 text-base leading-relaxed text-slate-700">
            While you wait, see how the first paid step works. Starter is{' '}
            ₦20,000, and every naira is credited toward the Sprint or
            Flagship if you upgrade.
          </p>
        </div>
        <Link
          href="/dss"
          className="mt-6 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#0A2E6E] px-6 py-3 text-base font-bold text-white transition hover:bg-[#0d3a8a] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#036DFF]/40 sm:w-auto"
        >
          Explore Starter
          <ArrowRight className="h-5 w-5" aria-hidden="true" />
        </Link>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-[#0A2E6E]/5 sm:p-8"
    >
      <h3 className="text-2xl font-extrabold tracking-tight text-[#0A2E6E]">
        Save your free seat
      </h3>
      <p className="mt-2 text-base leading-relaxed text-slate-600">
        Free. Online. No experience needed.
      </p>

      <div className="mt-6 space-y-5">
        <div>
          <label htmlFor={`${uid}-name`} className={labelClassName}>
            Your name
          </label>
          <input
            id={`${uid}-name`}
            name="name"
            type="text"
            autoComplete="name"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            disabled={submitting}
            placeholder="e.g. Adaeze Okafor"
            className={`${inputClassName} mt-2`}
          />
        </div>

        <div>
          <label htmlFor={`${uid}-email`} className={labelClassName}>
            Email address
          </label>
          <input
            id={`${uid}-email`}
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={submitting}
            placeholder="you@example.com"
            aria-describedby={`${uid}-email-hint`}
            className={`${inputClassName} mt-2`}
          />
          <p id={`${uid}-email-hint`} className="mt-2 text-sm text-slate-500">
            Your session details are sent here.
          </p>
        </div>

        <div>
          <label htmlFor={`${uid}-phone`} className={labelClassName}>
            Phone / WhatsApp{' '}
            <span className="font-semibold text-slate-500">(optional)</span>
          </label>
          <input
            id={`${uid}-phone`}
            name="phone"
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            disabled={submitting}
            placeholder="+234 …"
            className={`${inputClassName} mt-2`}
          />
        </div>

        <div>
          <label htmlFor={`${uid}-goal`} className={labelClassName}>
            What is your goal?
          </label>
          <select
            id={`${uid}-goal`}
            name="goal"
            required
            value={goal}
            onChange={(event) => setGoal(event.target.value)}
            disabled={submitting}
            className={`${inputClassName} mt-2 appearance-none`}
          >
            <option value="" disabled>
              Choose one
            </option>
            {GOALS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </div>

        {/* Honeypot — hidden from people, tempting to bots. */}
        <div className="sr-only" aria-hidden="true">
          <label htmlFor={`${uid}-website`}>Website</label>
          <input
            id={`${uid}-website`}
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(event) => setWebsite(event.target.value)}
          />
        </div>

        <div className="flex items-start gap-3">
          <input
            id={`${uid}-consent`}
            name="consent"
            type="checkbox"
            required
            checked={consent}
            onChange={(event) => setConsent(event.target.checked)}
            disabled={submitting}
            className="mt-1 h-5 w-5 shrink-0 rounded border-slate-300 accent-[#0A2E6E] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#036DFF]/30"
          />
          <label
            htmlFor={`${uid}-consent`}
            className="text-sm leading-relaxed text-slate-700"
          >
            I agree that DSS admissions may contact me about this masterclass
            and related programmes.
          </label>
        </div>
      </div>

      <div aria-live="polite" className="mt-5">
        {status === 'error' && (
          <p
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold leading-relaxed text-red-800"
          >
            {errorMessage} Your details are still here — just tap Try again.
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="mt-5 inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-xl bg-[#0A2E6E] px-6 py-3.5 text-base font-bold text-white transition hover:bg-[#0d3a8a] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#036DFF]/40 disabled:cursor-not-allowed disabled:opacity-70"
      >
        {submitting ? (
          <>
            <Loader2
              className="h-5 w-5 animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
            Registering…
          </>
        ) : status === 'error' ? (
          'Try again'
        ) : (
          <>
            Register free
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </>
        )}
      </button>

      <p className="mt-4 flex items-start gap-2 text-sm leading-relaxed text-slate-500">
        <CheckCircle2
          className="mt-0.5 h-4 w-4 shrink-0 text-[#036DFF]"
          aria-hidden="true"
        />
        No card. No payment. Session details confirmed by email.
      </p>
    </form>
  );
}
