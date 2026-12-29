import React from 'react';
import Link from 'next/link';
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { getChartData } from '@/lib/revenue-engine/dashboardService';
import { RevenueChart } from '@/components/revenue-engine/RevenueChart';
import { getQualificationConfig, getScoreboard, type CaptureDb } from '@/lib/capture/service';
import { QualificationConfigEditor } from '@/components/capture/QualificationConfigEditor';

/**
 * Scoreboard (Slice A — Capture + Qualify + Scoreboard).
 * CPL → conversation → qualified → booked → showed → closed, with the
 * denominator beside every conversion and cost per stage only when real
 * ad spend is recorded. One dominant next action, human-owned: AI may
 * draft, a human reviews and sends.
 */

function formatMoney(amount: number | null, currency: string | null): string {
  if (amount === null || !currency) return '—';
  try {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency', currency, maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency} ${Math.round(amount).toLocaleString()}`;
  }
}

function formatRate(rate: number | null): string {
  return rate === null ? '—' : `${Math.round(rate * 100)}%`;
}

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams?: Promise<{ days?: string }>;
}) {
  const session = await auth();
  if (!session?.user || !session.organizationId) redirect('/login');
  const { organizationId } = session;

  const resolved = searchParams ? await searchParams : {};
  const daysParam = Number(resolved?.days);
  const rangeDays = [7, 30, 90].includes(daysParam) ? daysParam : 30;

  const now = new Date();
  const startDate = new Date(now.getTime() - rangeDays * 24 * 60 * 60 * 1000);

  const [{ scoreboard, spendUnavailable }, config, chartData] = await Promise.all([
    getScoreboard(db as unknown as CaptureDb, organizationId, rangeDays, now),
    getQualificationConfig(db as unknown as CaptureDb, organizationId),
    getChartData(organizationId, startDate, now, 'NGN'),
  ]);

  const currency = scoreboard.spend?.currency || null;
  const captured = scoreboard.stages[0].count;

  return (
    <div className="flex flex-col gap-6 w-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-heading font-semibold text-on-surface">Scoreboard</h1>
          <p className="text-sm text-on-surface-variant mt-1">
            Cost per lead to closed deal, last {rangeDays} days. Every rate shows its denominator.
          </p>
        </div>
        <nav className="flex gap-2" aria-label="Scoreboard range">
          {[7, 30, 90].map((days) => (
            <Link
              key={days}
              href={`/dashboard/analytics?days=${days}`}
              className={`min-h-[48px] px-4 inline-flex items-center rounded-md border text-sm font-medium ${
                days === rangeDays
                  ? 'bg-primary text-on-primary border-transparent'
                  : 'bg-surface-container border-outline-variant text-on-surface'
              }`}
            >
              {days}d
            </Link>
          ))}
        </nav>
      </div>

      {/* One dominant next action */}
      <section className="bg-surface-container border border-outline-variant rounded-xl p-4 sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
          Your next move
        </p>
        <h2 className="text-xl font-semibold text-on-surface mt-1">{scoreboard.nextAction.label}</h2>
        <p className="text-sm text-on-surface-variant mt-1">{scoreboard.nextAction.reason}</p>
        <Link
          href={scoreboard.nextAction.href}
          className="mt-4 min-h-[48px] w-full sm:w-auto px-6 inline-flex items-center justify-center rounded-md bg-primary text-on-primary font-medium text-sm"
        >
          Do it now
        </Link>
        <p className="text-xs text-on-surface-variant mt-3">
          AI may draft the message. A human reviews and sends it — nothing is sent automatically.
        </p>
      </section>

      {/* Funnel stages */}
      <section className="bg-surface-container border border-outline-variant rounded-xl p-4 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold text-on-surface">Lead to closed</h2>
          <p className="text-sm text-on-surface-variant">
            {scoreboard.spend
              ? `Ad spend ${formatMoney(scoreboard.spend.amount, currency)} · CPL ${formatMoney(scoreboard.cpl, currency)}`
              : spendUnavailable
                ? 'Ad spend unavailable — costs unknown, not estimated.'
                : 'No ad spend recorded in this period — costs unknown, not estimated.'}
            {scoreboard.otherSpendCurrencies.length > 0 &&
              ` Spend in ${scoreboard.otherSpendCurrencies.join(', ')} excluded (currencies are never mixed).`}
          </p>
        </div>

        {captured === 0 ? (
          <p className="text-sm text-on-surface-variant mt-4">
            No leads captured in the last {rangeDays} days. Connect Meta Lead Ads,
            Click-to-WhatsApp, or a landing-page form and they will appear here with
            their campaign, ad and form recorded.
          </p>
        ) : (
          <ol className="mt-4 flex flex-col divide-y divide-outline-variant">
            {scoreboard.stages.map((stage, i) => (
              <li key={stage.stage} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-on-surface">{stage.label}</p>
                  <p className="text-xs text-on-surface-variant">
                    {i === 0
                      ? `${scoreboard.disqualified} disqualified · ${scoreboard.needsInfo} waiting on answers`
                      : `${formatRate(stage.conversionFromPrevious)} of ${stage.denominator} previous · ${formatRate(stage.conversionFromCaptured)} of ${captured} captured`}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xl font-semibold text-on-surface">{stage.count}</p>
                  <p className="text-xs text-on-surface-variant">
                    {formatMoney(stage.costPerStage, currency)} each
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* By channel + campaign */}
      {captured > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-surface-container border border-outline-variant rounded-xl p-4 sm:p-6">
            <h2 className="text-lg font-semibold text-on-surface">By source</h2>
            <ul className="mt-3 flex flex-col divide-y divide-outline-variant">
              {scoreboard.byChannel.map((row) => (
                <li key={row.channel} className="py-2.5 flex justify-between gap-3 text-sm">
                  <span className="text-on-surface">{row.label}</span>
                  <span className="text-on-surface-variant text-right">
                    {row.captured} captured · {row.qualified} qualified · {row.booked} booked · {row.closed} closed
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <section className="bg-surface-container border border-outline-variant rounded-xl p-4 sm:p-6">
            <h2 className="text-lg font-semibold text-on-surface">By campaign</h2>
            <ul className="mt-3 flex flex-col divide-y divide-outline-variant">
              {scoreboard.byCampaign.map((row) => (
                <li key={row.campaignName} className="py-2.5 flex justify-between gap-3 text-sm">
                  <span className="text-on-surface truncate">{row.campaignName}</span>
                  <span className="text-on-surface-variant text-right shrink-0">
                    {row.captured} captured · {row.qualified} qualified · {row.booked} booked · {row.closed} closed
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      <QualificationConfigEditor initial={config} />

      <section className="bg-surface-container border border-outline-variant rounded-xl p-4 sm:p-6 h-[360px] flex flex-col">
        <h2 className="text-lg font-semibold text-on-surface mb-4">Closed-won value over time</h2>
        <div className="flex-1 min-h-0 w-full">
          <RevenueChart data={chartData} currency="NGN" />
        </div>
      </section>
    </div>
  );
}
