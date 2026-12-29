'use client';

import { useState } from 'react';
import { PROVIDER_CATEGORIES } from '@/lib/providers/application';

const inputCls =
  'min-h-[48px] w-full rounded-lg border border-brand-gray bg-brand-surface px-3 py-2 text-base text-brand-ink placeholder:text-gray-500 focus:border-brand-teal focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal';
const labelCls = 'block text-sm font-semibold text-brand-ink';
const hintCls = 'mt-1 text-xs text-gray-600';

const AGREEMENTS: Array<[string, string]> = [
  ['honestProof', 'My portfolio and results are mine and truthful.'],
  ['confidentiality', 'I will keep client data, conversations and results confidential.'],
  ['noPoaching', 'I will never solicit CloseCraft clients directly or take work off-platform.'],
  ['dataHandling', 'I will use least-privilege access and never export or reuse client lists/data.'],
  ['paidTrial', 'I understand shortlisting may lead to screening, calibration and a paid trial — not guaranteed work.'],
  ['probationQa', 'I accept probation, QA scorecards, SLAs and removal for cause.'],
];

export default function ProviderApplyForm() {
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setState('sending');
    setMessage('');
    const fd = new FormData(e.currentTarget);
    const agreements: Record<string, boolean> = {};
    for (const [key] of AGREEMENTS) agreements[key] = fd.get(`agree-${key}`) === 'on';
    const payload = {
      fullName: fd.get('fullName'),
      email: fd.get('email'),
      whatsapp: fd.get('whatsapp'),
      country: fd.get('country'),
      city: fd.get('city'),
      timezone: fd.get('timezone'),
      category: fd.get('category'),
      secondaryCategories: fd.getAll('secondaryCategories'),
      yearsExperience: Number(fd.get('yearsExperience')),
      portfolioUrl: fd.get('portfolioUrl'),
      proofSummary: fd.get('proofSummary'),
      bestResult: fd.get('bestResult'),
      references: fd.get('references'),
      tools: fd.get('tools'),
      rateExpectation: fd.get('rateExpectation'),
      availabilityHoursPerWeek: Number(fd.get('availabilityHoursPerWeek')),
      startAvailability: fd.get('startAvailability'),
      conflicts: fd.get('conflicts'),
      dataHandling: fd.get('dataHandling'),
      agreements,
      consent: fd.get('consent') === 'on',
      hpField: fd.get('hpField'),
    };
    try {
      const res = await fetch('/api/providers/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setState('error');
        setMessage(data.error || 'Something went wrong. Please check the form and try again.');
        return;
      }
      setState('done');
      setMessage(data.message || 'Application received.');
    } catch {
      setState('error');
      setMessage('Network error. Please try again.');
    }
  }

  if (state === 'done') {
    return (
      <div role="status" className="rounded-2xl border border-brand-teal bg-brand-surface p-6">
        <h2 className="font-display text-xl font-semibold text-brand-ink">Application received</h2>
        <p className="mt-2 text-sm text-gray-700">{message}</p>
        <p className="mt-2 text-sm text-gray-700">
          Next steps for shortlisted providers: proof and reference checks, a calibration
          exercise, then a paid trial under QA. We contact only shortlisted applicants.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-8" noValidate={false}>
      {/* Honeypot — hidden from people, filled by bots */}
      <input type="text" name="hpField" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />

      <fieldset className="space-y-4">
        <legend className="font-display text-lg font-semibold text-brand-ink">Who you are</legend>
        <div>
          <label htmlFor="fullName" className={labelCls}>Full name *</label>
          <input id="fullName" name="fullName" required autoComplete="name" className={inputCls} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="email" className={labelCls}>Email *</label>
            <input id="email" name="email" type="email" required autoComplete="email" className={inputCls} />
          </div>
          <div>
            <label htmlFor="whatsapp" className={labelCls}>WhatsApp (with country code) *</label>
            <input id="whatsapp" name="whatsapp" type="tel" required autoComplete="tel" placeholder="+234…" className={inputCls} />
          </div>
          <div>
            <label htmlFor="country" className={labelCls}>Country *</label>
            <input id="country" name="country" required autoComplete="country-name" className={inputCls} />
          </div>
          <div>
            <label htmlFor="city" className={labelCls}>City</label>
            <input id="city" name="city" autoComplete="address-level2" className={inputCls} />
          </div>
          <div>
            <label htmlFor="timezone" className={labelCls}>Timezone *</label>
            <input id="timezone" name="timezone" required placeholder="Africa/Lagos (WAT)" className={inputCls} />
          </div>
          <div>
            <label htmlFor="yearsExperience" className={labelCls}>Years of experience *</label>
            <input id="yearsExperience" name="yearsExperience" type="number" min={0} max={60} required className={inputCls} />
          </div>
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="font-display text-lg font-semibold text-brand-ink">Your craft</legend>
        <div>
          <label htmlFor="category" className={labelCls}>Primary category *</label>
          <select id="category" name="category" required defaultValue="" className={inputCls}>
            <option value="" disabled>Choose your strongest category</option>
            {PROVIDER_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </select>
        </div>
        <div>
          <span className={labelCls}>Also strong in (optional, up to 3)</span>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {PROVIDER_CATEGORIES.map((c) => (
              <label key={c.id} className="flex min-h-[44px] items-center gap-2 rounded-lg border border-brand-gray px-3 text-sm text-brand-ink">
                <input type="checkbox" name="secondaryCategories" value={c.id} className="h-5 w-5" />
                {c.label}
              </label>
            ))}
          </div>
        </div>
        <div>
          <label htmlFor="portfolioUrl" className={labelCls}>Portfolio / proof link *</label>
          <input id="portfolioUrl" name="portfolioUrl" type="url" required placeholder="https://…" className={inputCls} />
          <p className={hintCls}>Work samples, case studies, dashboards (redacted), recordings — proof, not promises.</p>
        </div>
        <div>
          <label htmlFor="proofSummary" className={labelCls}>Proof summary *</label>
          <textarea id="proofSummary" name="proofSummary" required minLength={80} rows={5} className={inputCls}
            placeholder="Real work you have done: for whom (type of business), scope, your exact role, and outcomes with numbers." />
        </div>
        <div>
          <label htmlFor="bestResult" className={labelCls}>Best measurable result *</label>
          <textarea id="bestResult" name="bestResult" required minLength={30} rows={3} className={inputCls}
            placeholder="e.g. Cut cost per qualified booked call from ₦X to ₦Y over 30 days for a clinic…" />
        </div>
        <div>
          <label htmlFor="references" className={labelCls}>References we may verify *</label>
          <textarea id="references" name="references" required minLength={20} rows={3} className={inputCls}
            placeholder="Name, role/company, email or WhatsApp. At least one." />
        </div>
        <div>
          <label htmlFor="tools" className={labelCls}>Tools you work in *</label>
          <input id="tools" name="tools" required placeholder="Meta Ads Manager, WhatsApp Business, CapCut, Figma…" className={inputCls} />
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="font-display text-lg font-semibold text-brand-ink">Terms &amp; availability</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="rateExpectation" className={labelCls}>Rate expectation *</label>
            <input id="rateExpectation" name="rateExpectation" required placeholder="₦…/hour or per project/month" className={inputCls} />
          </div>
          <div>
            <label htmlFor="availabilityHoursPerWeek" className={labelCls}>Hours available per week *</label>
            <input id="availabilityHoursPerWeek" name="availabilityHoursPerWeek" type="number" min={1} max={80} required className={inputCls} />
          </div>
        </div>
        <div>
          <label htmlFor="startAvailability" className={labelCls}>When can you start? *</label>
          <input id="startAvailability" name="startAvailability" required placeholder="Immediately / from 12 Jan…" className={inputCls} />
        </div>
        <div>
          <label htmlFor="conflicts" className={labelCls}>Conflicts of interest *</label>
          <textarea id="conflicts" name="conflicts" required rows={2} className={inputCls}
            placeholder="Other agencies/clients in the same niche, or write “None”." />
        </div>
        <div>
          <label htmlFor="dataHandling" className={labelCls}>How do you handle client data? *</label>
          <textarea id="dataHandling" name="dataHandling" required minLength={30} rows={3} className={inputCls}
            placeholder="Confidentiality, passwords/access, client lists, screenshots, device security…" />
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="font-display text-lg font-semibold text-brand-ink">Our standards — please confirm</legend>
        {AGREEMENTS.map(([key, text]) => (
          <label key={key} className="flex min-h-[44px] items-start gap-3 rounded-lg border border-brand-gray px-3 py-2 text-sm text-brand-ink">
            <input type="checkbox" name={`agree-${key}`} required className="mt-0.5 h-5 w-5 shrink-0" />
            <span>{text}</span>
          </label>
        ))}
        <label className="flex min-h-[44px] items-start gap-3 rounded-lg border border-brand-gray px-3 py-2 text-sm text-brand-ink">
          <input type="checkbox" name="consent" required className="mt-0.5 h-5 w-5 shrink-0" />
          <span>I consent to CloseCraft storing and reviewing this application to assess me for provider work.</span>
        </label>
      </fieldset>

      {state === 'error' && (
        <p role="alert" className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
          {message}
        </p>
      )}

      <button
        type="submit"
        disabled={state === 'sending'}
        className="min-h-[52px] w-full rounded-lg bg-brand-teal px-4 text-base font-semibold text-brand-onAccent hover:bg-brand-tealDeep focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal focus-visible:ring-offset-2 disabled:opacity-60"
      >
        {state === 'sending' ? 'Submitting…' : 'Submit application'}
      </button>
      <p className="text-xs text-gray-600">
        Applying does not guarantee work, a trial, or payment. We contact only shortlisted
        providers. Your details are used only to assess this application.
      </p>
    </form>
  );
}
