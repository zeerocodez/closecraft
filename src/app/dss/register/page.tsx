'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { DSSLogo } from '@/components/ui/Logo';
import DSSPublicHeader from '@/components/dss/DSSPublicHeader';
import DSSPublicFooter from '@/components/dss/DSSPublicFooter';
import { DSS_PRODUCTS, getDSSProduct, type DSSProduct } from '@/lib/dss/products';

// Phase 5 (fix for audit finding D3): this form previously submitted a GET to
// /dss/dashboard with unnamed inputs — it created nothing, and the student
// landed on the login page with no confirmation, no error, and no account.
// The form now creates the account through the platform's existing
// registration endpoint and ends in a real confirmation state: what the
// student registered for, and exactly what happens next. Account creation
// alone does not enrol anyone — enrolment activates on confirmed tuition
// payment — and the confirmation says so plainly.
//
// Student-only accounts (Dec 2026): the form sends the explicit
// accountType=DSS_STUDENT registration context, so the endpoint creates a
// student account and NO personal CloseCraft workspace (Emmanuel's
// decision: "Use a student only account"). The selected route is sent as
// the track so the student's profile carries it from day one.
export default function DSSRegisterPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [track, setTrack] = useState('dss-both-routes');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accountExists, setAccountExists] = useState(false);
  const [created, setCreated] = useState<{ firstName: string; email: string } | null>(null);

  const [extraProducts, setExtraProducts] = useState<DSSProduct[]>([]);
  useEffect(() => {
    fetch('/api/dss/catalogue')
      .then((r) => r.json())
      .then((d) => setExtraProducts(Array.isArray(d.products) ? d.products : []))
      .catch(() => setExtraProducts([]));
  }, []);
  const allProducts = [...DSS_PRODUCTS, ...extraProducts];
  const selectedProduct =
    getDSSProduct(track) ?? extraProducts.find((p) => p.slug === track) ?? DSS_PRODUCTS[0];
  const formatNGN = (value: number) => `₦${value.toLocaleString('en-NG')}`;

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setAccountExists(false);
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          whatsappNumber: whatsappNumber.trim(),
          password,
          accountType: 'DSS_STUDENT',
          track,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setCreated({
          firstName: name.trim().split(' ')[0] || 'there',
          email: email.trim(),
        });
      } else {
        if (res.status === 409) setAccountExists(true);
        setError(data?.error || 'Registration failed. Please check your details and try again.');
      }
    } catch {
      setError('Registration failed. Please check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  const inputClasses =
    'w-full rounded-lg border border-transparent bg-surface-container px-4 py-3 text-on-surface outline-none transition-all focus:border-primary focus:bg-surface-container-lowest';

  return (
    <div className="flex min-h-screen flex-col bg-dss-ink">
      <DSSPublicHeader />

      <main className="flex flex-1 flex-col items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-surface-container bg-surface-container-lowest p-8 shadow-pop card-sheen">
          <div className="mb-6 flex justify-center">
            <DSSLogo variant="full" size="xl" alt="Digital Sales School" />
          </div>

          {created ? (
            <div>
              <div className="mb-5 flex justify-center">
                <span className="flex h-14 w-14 items-center justify-center rounded-full border border-accent-deep/40 bg-accent-deep/15 text-brand-teal">
                  <CheckCircle2 size={28} />
                </span>
              </div>
              <h1 className="mb-3 text-center text-xl font-bold text-on-surface">
                Account created — welcome, {created.firstName}.
              </h1>
              <p className="mb-6 text-center text-sm leading-relaxed text-on-surface-variant">
                You registered for the <strong className="text-on-surface">{selectedProduct.title}</strong>{' '}
                ({formatNGN(selectedProduct.priceNGN)}). Your account is ready. Your enrolment activates
                when your tuition payment is confirmed — registration alone does not enrol you.
              </p>

              <h2 className="mb-3 text-sm font-bold uppercase tracking-widest text-on-surface">
                What happens next
              </h2>
              <ol className="mb-8 list-decimal space-y-3 pl-5 text-sm leading-relaxed text-on-surface-variant">
                <li>
                  <strong className="text-on-surface">Verify your email.</strong> We sent a 6-digit
                  verification code to {created.email}.
                </li>
                <li>
                  <strong className="text-on-surface">Sign in</strong> with your email and the password
                  you just set.
                </li>
                <li>
                  <strong className="text-on-surface">Complete your tuition payment</strong> for the{' '}
                  {selectedProduct.title}. Once payment is confirmed, your course opens in your student
                  dashboard with Module 1 unlocked.
                </li>
              </ol>

              <div className="flex flex-col gap-3">
                <Link
                  href="/verify-email"
                  className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 font-bold text-on-primary shadow-sm transition-colors hover:bg-primary-container"
                >
                  Verify Email <ArrowRight size={18} />
                </Link>
                <Link
                  href="/login"
                  className="flex min-h-[48px] items-center justify-center rounded-xl border border-surface-container px-4 py-3 font-bold text-on-surface transition-colors hover:bg-surface-container"
                >
                  Sign In
                </Link>
              </div>
            </div>
          ) : (
            <>
              <p className="mb-8 text-center font-body-md text-on-surface-variant">
                Create your account to access the AI-powered LMS, training routes, and certifications.
              </p>

              <form className="space-y-4" onSubmit={handleSubmit}>
                <div>
                  <label htmlFor="dss-register-name" className="mb-1 block text-sm font-medium text-on-surface">
                    Full Name
                  </label>
                  <input
                    id="dss-register-name"
                    required
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className={inputClasses}
                    placeholder="e.g. Alex Rivera"
                  />
                </div>
                <div>
                  <label htmlFor="dss-register-email" className="mb-1 block text-sm font-medium text-on-surface">
                    Email Address
                  </label>
                  <input
                    id="dss-register-email"
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={inputClasses}
                    placeholder="alex@example.com"
                  />
                </div>
                <div>
                  <label htmlFor="dss-register-whatsapp" className="mb-1 block text-sm font-medium text-on-surface">
                    WhatsApp Number
                  </label>
                  <input
                    id="dss-register-whatsapp"
                    required
                    type="tel"
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value)}
                    className={inputClasses}
                    placeholder="+234 800 000 0000"
                  />
                </div>
                <div>
                  <label htmlFor="dss-register-track" className="mb-1 block text-sm font-medium text-on-surface">
                    Training Route / Track
                  </label>
                  <select
                    id="dss-register-track"
                    value={track}
                    onChange={(e) => setTrack(e.target.value)}
                    className={`${inputClasses} text-sm`}
                  >
                    {allProducts.map((product) => (
                      <option key={product.slug} value={product.slug}>
                        {product.title} ({formatNGN(product.priceNGN)})
                        {product.savingsNGN ? ` — Save ${formatNGN(product.savingsNGN)}` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="dss-register-password" className="mb-1 block text-sm font-medium text-on-surface">
                    Password
                  </label>
                  <input
                    id="dss-register-password"
                    required
                    type="password"
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={inputClasses}
                    placeholder="••••••••"
                  />
                  <p className="mt-1 text-xs text-on-surface-variant">At least 8 characters.</p>
                </div>

                {error && (
                  <div role="alert" className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-300">
                    {error}
                    {accountExists && (
                      <>
                        {' '}
                        <Link href="/login" className="font-bold text-white underline">
                          Sign in instead
                        </Link>
                      </>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting} aria-busy={submitting || undefined}
                  className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 font-bold font-label-lg text-on-primary shadow-sm transition-colors hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? 'Creating Account…' : 'Create Account'} <ArrowRight size={18} />
                </button>
              </form>

              <p className="mt-6 text-center text-sm text-on-surface-variant">
                Already have an account?{' '}
                <Link href="/login" className="font-bold text-primary hover:underline">
                  Sign In
                </Link>
              </p>
            </>
          )}
        </div>
      </main>

      <DSSPublicFooter />
    </div>
  );
}
