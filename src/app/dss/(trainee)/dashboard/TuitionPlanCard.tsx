import React from 'react';
import { Wallet, CheckCircle2, Clock } from 'lucide-react';
import PayBalanceButton from './PayBalanceButton';
import {
  instalmentCountForPlan,
  nextInstalmentForPlan,
  paidKoboForPlan,
  outstandingKoboForPlan,
} from '@/lib/dss/tuition-plan';

function nairaFromKobo(kobo: number): string {
  return `₦${(kobo / 100).toLocaleString('en-NG')}`;
}

function formatDate(date: Date | string | null | undefined): string | null {
  if (!date) return null;
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

/**
 * Student-dashboard view of a DSS tuition instalment plan. Rendered
 * only from plan records reconciled server-side against Paystack, so
 * every figure shown is a provider-verified fact: total fee, amount
 * verifiably paid, and the outstanding balance. No due date is shown —
 * none has been set — and access is never gated on the balance.
 */
export default function TuitionPlanCard({ plan }: { plan: any }) {
  if (!plan || plan.status === 'SUPERSEDED') return null;

  const total = nairaFromKobo(plan.totalPayableKobo);
  const paid = nairaFromKobo(paidKoboForPlan(plan));
  const balance = nairaFromKobo(outstandingKoboForPlan(plan));
  const firstPaidDate = formatDate(plan.firstPaidAt);
  const instalmentCount = instalmentCountForPlan(plan);
  const next = nextInstalmentForPlan(plan);
  const nextLabel = next ? nairaFromKobo(next.amountKobo) : balance;
  const settledDate = formatDate(plan.settledAt);

  if (plan.status === 'SETTLED') {
    return (
      <section className="bg-student-surface border border-student-success/30 rounded-2xl p-5 sm:p-6 shadow-[0_1px_2px_rgba(10,46,110,0.06)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="p-2.5 shrink-0 rounded-xl bg-student-success-soft text-student-success border border-student-success/30">
              <CheckCircle2 size={20} />
            </div>
            <div>
              <h3 className="font-bold text-student-navy text-base">Tuition Paid in Full</h3>
              <p className="text-xs text-student-muted mt-1 leading-relaxed">
                {plan.programmeTitle} — {total} tuition settled
                {settledDate ? ` on ${settledDate}` : ''}. All instalments are confirmed.
              </p>
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className="text-xs text-student-muted">Balance</div>
            <div className="text-lg font-bold text-student-success">₦0</div>
          </div>
        </div>
      </section>
    );
  }

  if (plan.status === 'AWAITING_FIRST_PAYMENT') {
    return (
      <section className="bg-student-surface border border-student-warn/30 rounded-2xl p-5 sm:p-6 shadow-[0_1px_2px_rgba(10,46,110,0.06)]">
        <div className="flex items-start gap-3.5">
          <div className="p-2.5 shrink-0 rounded-xl bg-student-warn-soft text-student-warn border border-student-warn/30">
            <Clock size={20} />
          </div>
          <div>
            <h3 className="font-bold text-student-navy text-base">First Instalment Not Yet Confirmed</h3>
            <p className="text-xs text-student-muted mt-1 leading-relaxed max-w-2xl">
              We have not yet confirmed your first instalment of {nairaFromKobo(plan.instalment1Kobo)}{' '}
              for {plan.programmeTitle}. If you completed the payment, this card updates automatically
              once the payment provider confirms it — no action is needed. If your payment did not go
              through, you can restart enrolment checkout from the DSS page.
            </p>
          </div>
        </div>
      </section>
    );
  }

  // ACTIVE_BALANCE_OUTSTANDING
  return (
    <section className="bg-student-surface border border-student-blue/40 rounded-2xl p-5 sm:p-6 md:p-8 shadow-[0_1px_2px_rgba(10,46,110,0.06)]">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-3 max-w-2xl min-w-0">
          <div className="inline-flex items-center gap-2 text-[10px] uppercase font-bold tracking-widest text-student-blue bg-student-blue-soft px-2.5 py-1 rounded-full border border-student-line">
            <Wallet size={13} />
            <span>Tuition Instalment Plan</span>
          </div>
          <h3 className="text-xl md:text-2xl font-bold text-student-navy">
            {plan.programmeTitle} — Balance Outstanding
          </h3>
          <p className="text-student-muted text-sm leading-relaxed">
            Your enrolment is active. You split your tuition into {instalmentCount}{' '}
            instalments. Your next payment is instalment {next?.number} of {instalmentCount} (
            {nextLabel}). You can pay it at any time from this dashboard — no deadline, and
            your access is never blocked while a balance remains.
          </p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 text-xs text-student-muted">
            <span>
              Total tuition: <span className="font-bold text-student-navy">{total}</span>
            </span>
            <span>
              Paid so far{firstPaidDate ? ` (from ${firstPaidDate})` : ''}:{' '}
              <span className="font-bold text-student-success">{paid}</span>
            </span>
            <span>
              Still to pay: <span className="font-bold text-student-warn">{balance}</span>
            </span>
          </div>
        </div>
        <div className="shrink-0 w-full lg:w-auto">
          <PayBalanceButton planId={plan.id} balanceLabel={nextLabel} />
        </div>
      </div>
    </section>
  );
}
