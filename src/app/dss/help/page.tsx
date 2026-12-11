'use client';

import React, { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import DSSPublicHeader from '@/components/dss/DSSPublicHeader';
import DSSPublicFooter from '@/components/dss/DSSPublicFooter';
import { DSS_HELP_GROUPS } from '@/lib/dss/help-content';

function HelpCentre() {
  const params = useSearchParams();
  const optout = params.get('optout');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return DSS_HELP_GROUPS;
    return DSS_HELP_GROUPS
      .map((g) => ({
        ...g,
        articles: g.articles.filter(
          (a) => a.q.toLowerCase().includes(q) || a.a.toLowerCase().includes(q),
        ),
      }))
      .filter((g) => g.articles.length > 0);
  }, [query]);

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:py-14">
      <p className="text-sm font-bold uppercase tracking-wide" style={{ color: '#036DFF' }}>Help Centre</p>
      <h1 className="mt-2 text-3xl font-bold leading-tight sm:text-4xl" style={{ color: '#0A2E6E' }}>
        Plain answers, no jargon
      </h1>
      <p className="mt-3 text-base leading-relaxed text-slate-600">
        How DSS works, what it costs, and what happens next — the same answers
        we would give you in person.
      </p>

      {optout === 'done' && (
        <p className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 font-semibold text-emerald-900">
          Reminder nudges are off. Receipts, account and class emails still arrive.
        </p>
      )}
      {optout === 'invalid' && (
        <p className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 font-semibold text-amber-900">
          That unsubscribe link was not valid. Use the link in the newest nudge email.
        </p>
      )}

      <label className="mt-8 block">
        <span className="font-bold text-slate-900">Search help</span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Try: instalments, certificate, refund, cohort…"
          className="mt-2 min-h-[52px] w-full rounded-xl border border-slate-200 bg-white px-4 text-base shadow-sm"
        />
      </label>

      {groups.length === 0 && (
        <p className="mt-8 rounded-2xl bg-white p-6 text-slate-600 shadow-sm">
          Nothing matches “{query}”. Email{' '}
          <a className="font-bold underline" href="mailto:dss@closecrafthq.com">dss@closecrafthq.com</a>{' '}
          and a human will answer.
        </p>
      )}

      {groups.map((group) => (
        <section key={group.title} className="mt-10">
          <h2 className="flex items-center gap-2 text-xl font-bold" style={{ color: '#0A2E6E' }}>
            <span className="inline-block h-3 w-3 rounded-full" style={{ background: '#036DFF' }} />
            {group.title}
          </h2>
          <div className="mt-4 space-y-3">
            {group.articles.map((article) => {
              const key = `${group.title}:${article.q}`;
              const isOpen = open === key || query.trim().length > 0;
              return (
                <div key={key} className="rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpen(isOpen && !query ? null : key)}
                    className="flex min-h-[56px] w-full items-center justify-between gap-3 px-5 py-3 text-left font-bold text-slate-900"
                  >
                    {article.q}
                    <span aria-hidden style={{ color: '#036DFF' }}>{isOpen ? '−' : '+'}</span>
                  </button>
                  {isOpen && (
                    <p className="px-5 pb-5 leading-relaxed text-slate-600">{article.a}</p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}

      <section className="mt-12 rounded-2xl p-6 text-white" style={{ background: 'linear-gradient(135deg,#0A2E6E,#036DFF)' }}>
        <h2 className="text-xl font-bold">Still stuck? Talk to a human.</h2>
        <p className="mt-2 text-blue-50">
          Email dss@closecrafthq.com — for payment problems, include your payment
          reference. Students: Ask for help in your dashboard, or bring it to the
          weekend live class.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <a href="mailto:dss@closecrafthq.com" className="inline-flex min-h-[52px] items-center rounded-xl bg-white px-6 font-bold" style={{ color: '#0A2E6E' }}>
            Email DSS
          </a>
          <Link href="/dss/dashboard" className="inline-flex min-h-[52px] items-center rounded-xl border border-white/60 px-6 font-bold text-white">
            My dashboard
          </Link>
        </div>
      </section>
    </main>
  );
}

export default function DssHelpPage() {
  return (
    <div className="min-h-screen" style={{ background: '#F7FAFC' }}>
      <DSSPublicHeader />
      <Suspense fallback={<main className="mx-auto max-w-3xl px-4 py-14 text-slate-600">Loading…</main>}>
        <HelpCentre />
      </Suspense>
      <DSSPublicFooter />
    </div>
  );
}
