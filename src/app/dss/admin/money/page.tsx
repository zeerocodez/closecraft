import React from 'react';
import Link from 'next/link';
import { Download, Wallet } from 'lucide-react';
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import {
  filterPaymentRows, loadPaymentRows, summarizePaymentSplit,
  type PaymentRow,
} from '@/lib/payments/payment-tags';

/**
 * Admin Money — tagged split (Emmanuel, 11 Dec 2026: "Create and tag
 * every payment"). DSS tuition vs CloseCraft SaaS, by product +
 * entity + currency, across Bachs and Paystack. Legacy records are
 * classified only where provable; the rest stay UNCLASSIFIED and are
 * never allocated. EduVistar money lives on its own platform/rail
 * and never appears here.
 */

const PRODUCT_LABEL: Record<string, string> = {
  DSS: 'DSS tuition',
  CLOSECRAFT_SAAS: 'CloseCraft SaaS',
  UNCLASSIFIED: 'Unclassified',
};

function money(amount: number, currency: string): string {
  const symbol = currency === 'NGN' ? '₦' : currency === 'USD' ? '$' : `${currency} `;
  return `${symbol}${amount.toLocaleString('en-NG', { maximumFractionDigits: 2 })}`;
}

const FILTERS: { key: string; label: string; options: [string, string][] }[] = [
  {
    key: 'product', label: 'Product',
    options: [['', 'All products'], ['DSS', 'DSS tuition'], ['CLOSECRAFT_SAAS', 'CloseCraft SaaS'], ['UNCLASSIFIED', 'Unclassified']],
  },
  {
    key: 'currency', label: 'Currency',
    options: [['', 'All currencies'], ['NGN', 'Naira (NGN)'], ['USD', 'US dollars (USD)']],
  },
  {
    key: 'provider', label: 'Rail',
    options: [['', 'Both rails'], ['BACHS', 'Bachs'], ['PAYSTACK', 'Paystack']],
  },
];

export default async function DSSAdminMoneyPage({
  searchParams,
}: {
  searchParams: Promise<{ product?: string; entity?: string; currency?: string; provider?: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect('/login');
  const params = await searchParams;

  let rows: PaymentRow[] = [];
  let unavailable = false;
  try {
    rows = filterPaymentRows(await loadPaymentRows(db as any), params);
  } catch (err) {
    console.error('[dss-admin-money] payment records unavailable:', err);
    unavailable = true;
  }
  const buckets = summarizePaymentSplit(rows);
  const query = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v) as [string, string][],
  ).toString();

  return (
    <div className="flex-1 bg-student-canvas text-student-navy">
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        <p className="text-xs font-extrabold uppercase tracking-widest text-student-blue">
          Digital Sales School · Admin
        </p>
        <h1 className="mt-1 flex items-center gap-2 text-3xl font-extrabold tracking-tight">
          <Wallet size={28} aria-hidden /> Money — tagged split
        </h1>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-600">
          Every payment tagged by product and entity: DSS tuition separate from CloseCraft
          SaaS, across Bachs and Paystack. Older records are classified only where the
          evidence proves it — anything else stays Unclassified, never guessed.
          EduVistar money is on its own platform and never appears here.
        </p>

        <form method="get" className="mt-5 flex flex-wrap items-end gap-3 rounded-3xl border border-student-line bg-white p-4 shadow-sm">
          {FILTERS.map((f) => (
            <label key={f.key} className="flex min-w-[160px] flex-1 flex-col gap-1 text-xs font-bold uppercase tracking-wide text-slate-600">
              {f.label}
              <select
                name={f.key}
                defaultValue={(params as any)[f.key] || ''}
                className="min-h-[48px] rounded-xl border border-student-line bg-student-raised px-3 text-sm font-semibold normal-case tracking-normal text-student-navy focus:outline-none focus-visible:ring-2 focus-visible:ring-student-blue"
              >
                {f.options.map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </label>
          ))}
          <button
            type="submit"
            className="min-h-[48px] rounded-xl bg-student-navy px-5 font-bold text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-student-blue"
          >
            Apply filters
          </button>
          <a
            href={`/api/dss/admin/money/export${query ? `?${query}` : ''}`}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-admin-money px-5 font-bold text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-admin-money-bright"
          >
            <Download size={18} aria-hidden /> Download payments CSV
          </a>
        </form>

        {unavailable ? (
          <p role="status" className="mt-5 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm leading-relaxed text-amber-900">
            Payment records could not be read just now. Nothing is shown rather than a
            partial split presented as complete — try again in a few minutes.
          </p>
        ) : (
          <>
            <section aria-label="Totals by product and entity" className="mt-5 grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-3">
              {buckets.length === 0 && (
                <p className="rounded-3xl border border-student-line bg-white p-5 text-sm text-slate-600">
                  No payments match these filters yet.
                </p>
              )}
              {buckets.map((b) => (
                <article
                  key={`${b.product}-${b.entity}-${b.currency}`}
                  className="rounded-3xl border border-student-line bg-white p-5 shadow-sm"
                >
                  <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-600">
                    {PRODUCT_LABEL[b.product]} · {b.currency}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">{b.entity}</p>
                  <p className="mt-3 text-3xl font-extrabold tracking-tight">
                    {money(b.collected, b.currency)}
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">
                    Collected from {b.collectedCount} payment{b.collectedCount === 1 ? '' : 's'}.
                    {' '}Outstanding {money(b.outstanding, b.currency)} ({b.outstandingCount}).
                    {b.refunded > 0 ? ` Refunded ${money(b.refunded, b.currency)}.` : ''}
                    {b.unclassifiedCount > 0
                      ? ` ${b.unclassifiedCount} record(s) could not be proven to a product.`
                      : ''}
                  </p>
                </article>
              ))}
            </section>

            <section aria-label="Payments" className="mt-6 overflow-hidden rounded-3xl border border-student-line bg-white shadow-sm">
              <h2 className="border-b border-student-line px-5 py-4 text-lg font-extrabold">
                Payments ({rows.length})
              </h2>
              {rows.length === 0 ? (
                <p className="px-5 py-4 text-sm text-slate-600">No payments recorded yet.</p>
              ) : (
                <ul className="divide-y divide-student-raised">
                  {rows.slice(0, 200).map((r, i) => (
                    <li key={`${r.provider}-${r.reference}-${r.status}-${i}`} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-5 py-3">
                      <span className="font-extrabold">{money(r.amount, r.currency)}</span>
                      <span className="text-sm font-semibold">{PRODUCT_LABEL[r.product]}</span>
                      <span className="text-sm text-slate-600">{r.purpose}</span>
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        {r.provider} · {r.status}
                      </span>
                      <span className="min-w-0 break-all text-xs text-slate-500">
                        {r.reference}
                        {r.payerEmail ? ` · ${r.payerEmail}` : ''}
                        {r.classification === 'LEGACY_PROVABLE' ? ' · legacy, provable' : ''}
                        {r.classification === 'UNCLASSIFIED' ? ' · unclassified' : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {rows.length > 200 && (
                <p className="border-t border-student-line px-5 py-3 text-sm text-slate-600">
                  Showing the latest 200 — download the CSV for the full list.
                </p>
              )}
            </section>
          </>
        )}

        <p className="mt-5 text-sm text-slate-600">
          <Link href="/dss/admin" className="font-bold text-student-blue underline">
            Back to the school at a glance
          </Link>
        </p>
      </main>
    </div>
  );
}
