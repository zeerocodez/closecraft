import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { ResultsSummary } from '@/lib/dal/results';
import { formatReplyTime } from '@/lib/results/metrics';

const SOURCE_LABEL: Record<string, string> = {
  WHATSAPP: 'WhatsApp',
  META_ADS: 'Meta Ads',
  WEB: 'Web',
  OTHER: 'Other',
};

function ResultCard({
  label,
  value,
  subtext,
}: {
  label: string;
  value: string;
  subtext: string;
}) {
  return (
    <div className="p-4 sm:p-5 rounded-2xl bg-surface-container-low border border-outline-variant/40 space-y-2 card-sheen">
      <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
        {label}
      </p>
      <p className="text-2xl sm:text-3xl font-mono font-extrabold text-on-surface tracking-tight">
        {value}
      </p>
      <p className="text-[11px] text-on-surface-variant pt-1 border-t border-outline-variant/20">
        {subtext}
      </p>
    </div>
  );
}

/**
 * "Your results" — the enquiry loop's outcomes for the last 30 days,
 * computed from real leads, messages and won deals by
 * src/lib/dal/results.ts. No estimated or placeholder numbers: a metric
 * with no underlying records shows its honest empty state instead.
 */
export function ResultsPanel({ summary }: { summary: ResultsSummary }) {
  const { enquiries, firstReply, repliesSent, dealsClosed } = summary;

  const sourceLine = (Object.keys(enquiries.bySource) as (keyof typeof enquiries.bySource)[])
    .filter((key) => enquiries.bySource[key] > 0)
    .map((key) => `${SOURCE_LABEL[key]} ${enquiries.bySource[key]}`)
    .join(' · ');

  return (
    <section className="space-y-3.5">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight text-on-surface">Your results</h2>
          <p className="text-xs text-on-surface-variant">
            The last {summary.periodDays} days — from your real enquiries, replies and closed sales.
          </p>
        </div>
        <Link
          href="/dashboard/analytics"
          className="text-xs font-bold text-on-surface hover:text-accent-lime flex items-center gap-1 shrink-0"
        >
          <span>Full analytics</span>
          <ArrowRight size={12} />
        </Link>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3.5">
        <ResultCard
          label="Enquiries received"
          value={String(enquiries.total)}
          subtext={enquiries.total > 0 ? sourceLine : 'No enquiries yet in this period'}
        />
        <ResultCard
          label="First reply (median)"
          value={formatReplyTime(firstReply.medianMinutes)}
          subtext={
            firstReply.conversations > 0
              ? `Answered ${firstReply.answered} of ${firstReply.conversations} enquiries`
              : 'No enquiries with messages yet'
          }
        />
        <ResultCard
          label="Replies & follow-ups sent"
          value={String(repliesSent)}
          subtext="Messages you sent from CloseCraft"
        />
        <ResultCard
          label="Deals closed"
          value={String(dealsClosed.count)}
          subtext="Leads marked as won"
        />
        <ResultCard
          label="Value of deals closed"
          value={`₦${dealsClosed.valueNgn.toLocaleString()}`}
          subtext="Estimated value of won leads"
        />
      </div>
    </section>
  );
}
