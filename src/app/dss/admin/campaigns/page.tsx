import React from 'react';
import { Tag, CheckCircle2 } from 'lucide-react';
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import {
  DSS_PRODUCTS,
  DSS_LADDER_SLUGS,
  formatPrice,
  getDSSProduct,
  payableNGNForProduct,
  splitIntoInstalments,
} from '@/lib/dss/products';

/**
 * DSS pricing overview (pricing ladder, 11 Dec 2026). Discount codes
 * are retired: pricing is published and identical for everyone. This
 * page shows admissions exactly what checkout charges.
 */
export default async function DSSAdminPricingPage() {
  const session = await auth();
  if (!session?.user) redirect('/login');

  const ladder = DSS_LADDER_SLUGS.map((slug) => getDSSProduct(slug)).filter(
    (p): p is NonNullable<typeof p> => Boolean(p),
  );
  const others = DSS_PRODUCTS.filter((p) => !DSS_LADDER_SLUGS.includes(p.slug));

  return (
    <div className="flex-1 bg-dss-navy font-sans text-brand-ink">
      <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-8">
          <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-dss-blue/30 bg-dss-blue/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-dss-sky">
            <Tag size={13} /> Pricing ladder
          </div>
          <h1 className="text-2xl font-extrabold text-student-navy sm:text-3xl">
            DSS Pricing — What Checkout Charges
          </h1>
          <p className="mt-1 text-xs text-on-surface-variant sm:text-sm">
            No discount codes. Free masterclass → Starter ₦20,000 (fully credited on
            upgrade) → Career Sprint ₦100,000 → Flagship. Founding-cohort bundle
            ₦130,000 for January 2027. Sprint carries a 30-day money-back guarantee.
          </p>
        </div>

        <div className="space-y-4">
          {[...ladder, ...others].map((product, i) => {
            const payable = payableNGNForProduct(product);
            return (
              <section
                key={product.slug}
                className={`rounded-3xl border border-student-line border-l-8 bg-white p-5 shadow-sm ${['border-l-student-blue','border-l-admin-money-bright','border-l-admin-learning-bright','border-l-admin-completion-bright','border-l-admin-outcomes-bright'][i % 5]}`}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-base font-bold text-student-navy">{product.title}</h2>
                  <div className="text-lg font-extrabold text-dss-sky">
                    {formatPrice(payable)}
                    {product.foundingPriceNGN ? (
                      <span className="ml-2 text-xs font-semibold text-on-surface-variant line-through">
                        {formatPrice(product.priceNGN)}
                      </span>
                    ) : null}
                  </div>
                </div>
                <ul className="mt-2 space-y-1 text-xs text-on-surface-variant">
                  {product.instalmentOptions.map((count) => (
                    <li key={count} className="flex items-center gap-1.5">
                      <CheckCircle2 size={13} className="text-dss-sky" />
                      {count} instalments:{' '}
                      {splitIntoInstalments(payable * 100, count)
                        .map((k) => formatPrice(k / 100))
                        .join(' + ')}
                    </li>
                  ))}
                  {product.moneyBackGuaranteeDays ? (
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 size={13} className="text-dss-sky" />
                      {product.moneyBackGuaranteeDays}-day money-back guarantee
                    </li>
                  ) : null}
                  {product.slug === 'dss-career-sprint' ? (
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 size={13} className="text-dss-sky" />
                      International price ${product.priceUSD} displayed; online
                      checkout is naira-only for now
                    </li>
                  ) : null}
                  {product.slug === 'dss-starter' ? (
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 size={13} className="text-dss-sky" />
                      Full fee credited toward Sprint/Flagship on upgrade
                    </li>
                  ) : null}
                </ul>
              </section>
            );
          })}
        </div>
      </main>
    </div>
  );
}
