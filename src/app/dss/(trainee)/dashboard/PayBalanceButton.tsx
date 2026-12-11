'use client';

import React, { useState } from 'react';
import { ArrowRight, AlertCircle } from 'lucide-react';

/**
 * Pay-balance action for a DSS tuition instalment plan. Asks the
 * server to initialize a Paystack payment for the exact outstanding
 * balance on the signed-in learner's own plan, then hands the browser
 * to Paystack. The server enforces ownership and amount; this button
 * never names a price of its own beyond the label it was rendered with.
 */
export default function PayBalanceButton({
  planId,
  balanceLabel,
}: {
  planId: string;
  balanceLabel: string;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePay = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/dss/tuition/pay-balance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Payment could not be started. Please try again.');
      } else if (data.alreadySettled) {
        window.location.reload();
      } else if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
      } else {
        setError('Payment could not be started. Please try again.');
      }
    } catch {
      setError('Payment could not be started. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={handlePay}
        disabled={loading}
        aria-busy={loading || undefined}
        className="w-full sm:w-auto whitespace-nowrap px-6 py-3.5 bg-student-navy hover:bg-student-blue text-white font-bold rounded-xl transition-all shadow-lg shadow-accent-deep/20 flex items-center justify-center gap-2 group text-sm disabled:opacity-60 min-h-[48px]"
      >
        {loading && <span className="dss-btn__spinner" aria-hidden="true" />}
        <span>{loading ? 'Preparing secure payment…' : `Pay Balance — ${balanceLabel}`}</span>
        <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
      </button>
      {error && (
        <p className="text-xs text-student-danger flex items-start gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
