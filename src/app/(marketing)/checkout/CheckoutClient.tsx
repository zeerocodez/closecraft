'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowRight, CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { resolveBundleCheckoutQuote, bundleFitQuestions, evaluateBundleFit } from '@/lib/billing/bundle-checkout';
import { BUNDLE_PLANS } from '@/lib/pricing-global';
import { MARKET_META, type MarketCode } from '@/components/landing/PricingControls';
import { resolveDigitalProduct } from '@/lib/billing/digital-products';

/**
 * Bundle checkout (Emmanuel, 30 Dec 2026): "Get Offer" lands here,
 * not on WhatsApp. Order summary first, honest terms, one dominant
 * action. Payment itself happens on the secure Bachs hosted checkout
 * created server-side by /api/billing/checkout — amounts are never
 * taken from the browser. A workspace account is required so the
 * bundle, workspace and delivery attach to the client's tenant.
 */
export default function CheckoutClient() {
  const searchParams = useSearchParams();
  const digital = resolveDigitalProduct(searchParams.get('product'));
  if (digital) return <DigitalCheckout productCode={digital.code} />;
  return <BundleCheckout />;
}

function BundleCheckout() {
  const searchParams = useSearchParams();
  const bundle = searchParams.get('bundle') || 'GROWTH';
  const market = searchParams.get('market') || 'US';
  const interval = searchParams.get('interval') || 'MONTHLY';

  const quote = useMemo(
    () => resolveBundleCheckoutQuote({ bundleCode: bundle, market, billingInterval: interval }),
    [bundle, market, interval],
  );
  const plan = BUNDLE_PLANS.find((p) => p.code === quote?.bundleCode);

  const [agreed, setAgreed] = useState(false);
  const [fitAnswers, setFitAnswers] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth/session')
      .then((r) => r.json().catch(() => null))
      .then((data) => {
        if (!cancelled) setSignedIn(Boolean(data?.user?.id || data?.user?.email));
      })
      .catch(() => {
        if (!cancelled) setSignedIn(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!quote || !plan) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="font-serif-display text-3xl font-semibold text-mk-ink">Choose your bundle</h1>
        <p className="mt-3 text-sm text-mk-muted">That bundle link was not recognised. Pick a bundle and we will bring you back here.</p>
        <Link href="/pricing#done-for-you-pricing" className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl bg-mk-accent px-6 py-3 text-sm font-bold text-mk-on-accent">
          See done-for-you pricing <ArrowRight size={16} aria-hidden />
        </Link>
      </div>
    );
  }

  const symbol = MARKET_META[quote.market as MarketCode].symbol;
  const fmt = (n: number) => `${symbol}${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  const checkoutPath = `/checkout?bundle=${quote.bundleCode}&market=${quote.market}&interval=${quote.billingInterval}`;
  const callback = encodeURIComponent(checkoutPath);

  const startCheckout = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bundleCode: quote.bundleCode,
          market: quote.market,
          billingInterval: quote.billingInterval,
          consentConfirmed: true,
          fitAnswers,
          attribution: {
            utm_source: searchParams.get('utm_source') || undefined,
            utm_medium: searchParams.get('utm_medium') || undefined,
            utm_campaign: searchParams.get('utm_campaign') || undefined,
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        setSignedIn(false);
        setError('Sign in or create your workspace first — then this checkout continues where you left off.');
        setBusy(false);
        return;
      }
      if (!res.ok || !data.checkout_url) {
        throw new Error(data.error || 'Checkout could not be started. Please try again.');
      }
      window.location.href = data.checkout_url;
    } catch (err: any) {
      setError(err?.message || 'Checkout could not be started. Please try again.');
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-mk-accent">Checkout · Done-for-you bundle</p>
      <h1 className="mt-2 font-serif-display text-3xl font-semibold tracking-tight text-mk-ink sm:text-4xl">
        {plan.name} bundle — {fmt(quote.dueToday)} due today
      </h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-mk-muted sm:text-base">
        {plan.tagline} Your Revenue Engine workspace is included for the bundle term. Secure payment
        is taken on our payment provider&apos;s hosted checkout — we never see or store your card.
      </p>

      <div className="mt-8 grid gap-5 md:grid-cols-[1.2fr_1fr]">
        <section className="rounded-3xl border border-mk-line bg-mkt-card p-6" aria-label="What is included">
          <h2 className="text-base font-extrabold text-mk-ink">What you are getting</h2>
          <ul className="mt-4 space-y-2.5 text-sm text-mk-muted">
            {plan.features.map((feature) => (
              <li key={feature} className="flex items-start gap-2">
                <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-mk-accent-strong" aria-hidden />
                <span>{feature}</span>
              </li>
            ))}
          </ul>
          <div className="mt-6 space-y-2 rounded-2xl border border-mk-line bg-mk-raised p-4 text-sm leading-relaxed text-mk-muted">
            <p><strong className="text-mk-ink">Before ads go live:</strong> free Lead Leak Teardown and fit check — ticket, margin, close-rate maths, offer grade and closer capacity. If we cannot help, we say so plainly.</p>
            <p><strong className="text-mk-ink">Your closer:</strong> every bundle needs a closer on your side — the owner or a named team member who takes the booked calls and closes. We do not supply setters or closers.</p>
            <p><strong className="text-mk-ink">Ad spend:</strong> paid by you directly to Meta in your own currency. We never hold ad money.</p>
          </div>
        </section>

        <section className="h-fit rounded-3xl border border-mk-accent/50 bg-mkt-card p-6" aria-label="Order summary">
          <h2 className="text-base font-extrabold text-mk-ink">Order summary</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-mk-muted">{plan.name} bundle · {plan.period}</dt>
              <dd className="font-mono font-bold text-mk-ink">{fmt(quote.totalAmount)}</dd>
            </div>
            {quote.balanceDue > 0 && (
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-mk-muted">{quote.balanceDueLabel}</dt>
                <dd className="font-mono font-bold text-mk-ink">{fmt(quote.balanceDue)}</dd>
              </div>
            )}
            <div className="flex items-baseline justify-between gap-3 border-t border-mk-line pt-3">
              <dt className="font-extrabold text-mk-ink">Due today</dt>
              <dd className="font-mono text-xl font-black text-mk-ink">{fmt(quote.dueToday)}</dd>
            </div>
            <p className="text-xs leading-relaxed text-mk-muted">
              {quote.balanceDue > 0
                ? '50% to start, 50% at ads-live. Written scope, caps and guarantee conditions are confirmed before ads go live.'
                : 'Workspace included while subscribed. Renewal or cancellation is confirmed in writing before any further charge — no silent charge.'}
            </p>
          </dl>

          <div className="mt-5 rounded-2xl border border-mk-line bg-mk-raised p-4">
            <p className="text-sm font-extrabold text-mk-ink">Fit check before payment</p>
            <p className="mt-1 text-xs leading-relaxed text-mk-muted">
              Tick every line that is true today. If any line is not true yet, do not pay — start
              with the free Lead Leak Teardown and we will tell you plainly what to fix first.
            </p>
            <div className="mt-3 space-y-2.5">
              {bundleFitQuestions(quote.bundleCode).map((q) => (
                <label key={q.key} className="flex cursor-pointer items-start gap-2.5 text-sm leading-relaxed text-mk-muted">
                  <input
                    type="checkbox"
                    checked={Boolean(fitAnswers[q.key])}
                    onChange={(e) => setFitAnswers((prev) => ({ ...prev, [q.key]: e.target.checked }))}
                    className="mt-1 h-4 w-4 shrink-0 accent-current"
                  />
                  <span>{q.label}</span>
                </label>
              ))}
            </div>
            {!evaluateBundleFit(quote.bundleCode, fitAnswers).ok && (
              <Link
                href="/#teardown"
                className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-extrabold text-mk-accent-strong hover:underline"
              >
                Not all true yet — get the free teardown first <ArrowRight size={15} aria-hidden />
              </Link>
            )}
          </div>

          <label className="mt-5 flex cursor-pointer items-start gap-2.5 text-sm leading-relaxed text-mk-muted">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              className="mt-1 h-4 w-4 shrink-0 accent-current"
            />
            <span>
              I understand: a closer on my side takes and closes the booked calls, ad spend is paid
              by me directly to Meta, and the free teardown/fit check happens before ads go live.
            </span>
          </label>

          {error && (
            <p role="alert" className="mt-4 rounded-xl border border-mk-line bg-mk-raised p-3 text-sm text-mk-ink">{error}</p>
          )}

          {signedIn === false ? (
            <div className="mt-5 space-y-3">
              <Link
                href={`/signup?callbackUrl=${callback}`}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent-lime px-6 py-3 text-sm font-extrabold text-deep-ink transition-colors hover:bg-accent-lime-soft"
              >
                Create my workspace to continue <ArrowRight size={16} aria-hidden />
              </Link>
              <Link
                href={`/login?callbackUrl=${callback}`}
                className="flex min-h-12 w-full items-center justify-center rounded-xl border border-mk-line bg-mkt-cta px-6 py-3 text-sm font-extrabold text-mk-ink transition-colors hover:bg-mkt-cta-hover"
              >
                I already have an account — sign in
              </Link>
              <p className="text-center text-xs text-mk-muted">Your bundle choice is kept — you return straight to this checkout.</p>
            </div>
          ) : (
            <button
              type="button"
              disabled={!agreed || !evaluateBundleFit(quote.bundleCode, fitAnswers).ok || busy || signedIn === null}
              onClick={startCheckout}
              className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent-lime px-6 py-3 text-sm font-extrabold text-deep-ink transition-colors hover:bg-accent-lime-soft disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Lock size={16} aria-hidden />
              {busy ? 'Opening secure checkout…' : `Continue to secure checkout — ${fmt(quote.dueToday)}`}
            </button>
          )}

          <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-mk-muted">
            <ShieldCheck size={15} className="mt-0.5 shrink-0 text-mk-accent-strong" aria-hidden />
            <span>Payment is processed by Bachs on a hosted checkout page. Your workspace, bundle record and invoice attach to your account automatically once payment clears.</span>
          </p>
        </section>
      </div>
    </div>
  );
}
function DigitalCheckout({ productCode }: { productCode: 'kit' | 'toolkit' }) {
  const searchParams = useSearchParams();
  const product = resolveDigitalProduct(productCode)!;
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [grey, setGrey] = useState<any>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  useEffect(() => {
    fetch('/api/auth/session').then((r) => r.json().catch(() => null))
      .then((d) => setSignedIn(Boolean(d?.user?.id || d?.user?.email)))
      .catch(() => setSignedIn(false));
  }, []);
  const callback = encodeURIComponent(`/checkout?product=${product.code}`);
  const pay = async (paymentMethod: 'bachs' | 'grey') => {
    setBusy(paymentMethod); setError(null);
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productCode: product.code, paymentMethod, consentConfirmed: true,
          attribution: { utm_source: searchParams.get('utm_source') || undefined, utm_medium: searchParams.get('utm_medium') || undefined, utm_campaign: searchParams.get('utm_campaign') || undefined },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) { setSignedIn(false); setError('Sign in or create your workspace first — then this checkout continues.'); setBusy(null); return; }
      if (data.already_owned && data.download_url) { window.location.href = data.download_url; return; }
      if (!res.ok) throw new Error(data.error || 'Checkout could not be started. Please try again.');
      if (paymentMethod === 'grey') { setGrey(data); setBusy(null); return; }
      if (!data.checkout_url) throw new Error('Checkout could not be started. Please try again.');
      window.location.href = data.checkout_url;
    } catch (err: any) { setError(err?.message || 'Checkout could not be started.'); setBusy(null); }
  };
  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-mk-accent">Checkout · DIY digital product</p>
      <h1 className="mt-2 font-serif-display text-3xl font-semibold tracking-tight text-mk-ink sm:text-4xl">{product.name} — ${product.amount} one-time</h1>
      <p className="mt-3 text-sm leading-relaxed text-mk-muted sm:text-base">Instant delivery after payment clears: download from your workspace. Yours to keep, no subscription. No income promises — this is a system, results depend on your offer and follow-through.</p>
      <section className="mt-8 rounded-3xl border border-mk-accent/50 bg-mkt-card p-6" aria-label="Order summary">
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <span className="text-mk-muted">{product.name}</span>
          <span className="font-mono text-xl font-black text-mk-ink">${product.amount}.00</span>
        </div>
        <label className="mt-5 flex cursor-pointer items-start gap-2.5 text-sm leading-relaxed text-mk-muted">
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-current" />
          <span>I understand this is a DIY digital download, delivered after payment clears, with no income guarantee.</span>
        </label>
        {error && <p role="alert" className="mt-4 rounded-xl border border-mk-line bg-mk-raised p-3 text-sm text-mk-ink">{error}</p>}
        {grey ? (
          <div className="mt-5 rounded-2xl border border-mk-line bg-mk-raised p-4 text-sm leading-relaxed text-mk-muted">
            <p className="font-extrabold text-mk-ink">Grey USD transfer — ${grey.amount} </p>
            <p>Account name: {grey.grey_transfer.accountName}</p>
            <p>Account number: {grey.grey_transfer.accountNumber}</p>
            <p>Routing number: {grey.grey_transfer.routingNumber}</p>
            <p>Bank: {grey.grey_transfer.bankName}</p>
            <p>Reference: <strong className="text-mk-ink">{grey.reference}</strong></p>
            <p>{grey.note}</p>
          </div>
        ) : signedIn === false ? (
          <div className="mt-5 space-y-3">
            <Link href={`/signup?callbackUrl=${callback}`} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent-lime px-6 py-3 text-sm font-extrabold text-deep-ink">Create my workspace to continue <ArrowRight size={16} aria-hidden /></Link>
            <Link href={`/login?callbackUrl=${callback}`} className="flex min-h-12 w-full items-center justify-center rounded-xl border border-mk-line bg-mkt-cta px-6 py-3 text-sm font-extrabold text-mk-ink">I already have an account — sign in</Link>
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            <button type="button" disabled={!agreed || busy !== null || signedIn === null} onClick={() => pay('bachs')} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent-lime px-6 py-3 text-sm font-extrabold text-deep-ink disabled:cursor-not-allowed disabled:opacity-50">
              <Lock size={16} aria-hidden /> {busy === 'bachs' ? 'Opening secure checkout…' : `Pay by card — $${product.amount}`}
            </button>
            <button type="button" disabled={!agreed || busy !== null || signedIn === null} onClick={() => pay('grey')} className="flex min-h-12 w-full items-center justify-center rounded-xl border border-mk-line bg-mkt-cta px-6 py-3 text-sm font-extrabold text-mk-ink disabled:cursor-not-allowed disabled:opacity-50">
              {busy === 'grey' ? 'Preparing transfer details…' : 'Pay by Grey USD transfer'}
            </button>
          </div>
        )}
        <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-mk-muted">
          <ShieldCheck size={15} className="mt-0.5 shrink-0 text-mk-accent-strong" aria-hidden />
          <span>Card payment is processed by Bachs on a hosted checkout page. Grey transfer details are shown only after sign-in and invoice creation.</span>
        </p>
      </section>
    </div>
  );
}
