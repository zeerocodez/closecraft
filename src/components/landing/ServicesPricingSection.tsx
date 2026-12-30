'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Database, Globe, Users } from 'lucide-react';
import PageHeader from '@/components/ui/PageHeader';
import { ProductPackages } from '@/components/landing/ProductPackages';

type MarketCode = 'NG' | 'US' | 'GB' | 'CA';

const MARKET_META: Record<MarketCode, { label: string; symbol: string; currency: string }> = {
  NG: { label: 'Nigeria (NGN)', symbol: '₦', currency: 'NGN' },
  US: { label: 'United States (USD)', symbol: '$', currency: 'USD' },
  GB: { label: 'United Kingdom (GBP)', symbol: '£', currency: 'GBP' },
  CA: { label: 'Canada (CAD)', symbol: 'CA$', currency: 'CAD' },
};

const RECOVERY_TIERS_PUBLIC = [
  { code: 'TIER_500', name: 'Tier 1 — Up to 500 Historical Leads', ngn: '₦25,000', usd: '$35', detail: 'Import, segmentation, context messaging & tracked responses.' },
  { code: 'TIER_2000', name: 'Tier 2 — 501 to 2,000 Historical Leads', ngn: '₦50,000', usd: '$69', detail: 'Multi-segment reactivation waves & objection tagging.' },
  { code: 'TIER_5000', name: 'Tier 3 — 2,001 to 5,000 Historical Leads', ngn: '₦100,000', usd: '$129', detail: 'High-volume campaign batching & handoff to your in-house team.' },
  { code: 'CUSTOM', name: '5,000+ Enterprise Reactivation', ngn: 'Custom Quote', usd: 'Custom Quote', detail: 'Dedicated data cleanup & staged regional delivery.' },
];


/**
 * ServicesPricingSection — Lead Recovery tiers and the upgraded offer
 * ladder (Audit / Setup / Pilot / Kit / Team Sprint / conditional
 * placement). Platform Upgrade Phase 3
 * moved them out of HomepagePricingSection onto their own page
 * (/pricing/services) so the workspace plans stand alone on /pricing and
 * the homepage. Panel copy, tiers and values are verbatim from the
 * combined pricing section; the market selector mirrors the plans page so
 * tier prices keep their Nigeria / international behaviour.
 */
export function ServicesPricingSection({ onOpenEnterpriseModal }: { onOpenEnterpriseModal?: () => void }) {
  const [market, setMarket] = useState<MarketCode>('NG');

  return (
    <section className="py-20 px-4 sm:px-6 lg:px-8 bg-mkt-canvas">
      <div className="max-w-7xl mx-auto space-y-12">
        <PageHeader
          tone="marketing"
          size="display"
          eyebrow="Pricing"
          title="Services Pricing"
          description="Fixed packages, published prices, written terms — Nigeria ₦ / International $. Free Teardown, Audit, 30-Day Sprint, Ads-Only, setter and closer training, and Lead Recovery."
        />

        {/* Regional Currency Control — mirrors the workspace plans page */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-4 p-4 rounded-2xl bg-mkt-bar border border-mkt-bar-line">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-mk-muted font-semibold inline-flex items-center gap-1.5 mr-1">
              <Globe size={14} className="text-mk-accent-strong" />
              Market:
            </span>
            {(Object.keys(MARKET_META) as MarketCode[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setMarket(code)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  market === code
                    ? 'bg-accent-lime text-deep-ink'
                    : 'bg-mkt-chip text-mk-muted hover:bg-mkt-chip-hover'
                }`}
              >
                {MARKET_META[code].label}
              </button>
            ))}
          </div>
        </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Stream B & C: Introductory Services & Lead Recovery Tiers */}
            <div className="p-6 rounded-3xl bg-mkt-card border border-mkt-card-line space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-mk-accent-strong font-bold">
                    Independent Commercial Streams
                  </span>
                  <h3 className="text-lg font-heading font-extrabold text-mk-ink mt-1 flex items-center gap-2">
                    <Database size={18} className="text-mk-accent-strong" />
                    <span>Lead Recovery &amp; Introductory Services</span>
                  </h3>
                </div>
                <Link
                  href="/services"
                  className="px-4 py-2 rounded-xl bg-accent-lime hover:bg-accent-lime-soft text-deep-ink font-extrabold text-xs shrink-0"
                >
                  GET STARTED
                </Link>
              </div>

              <p className="text-xs text-mk-muted leading-relaxed">
                Run structured reactivation of your own consented lead list: dedupe and suppression, approved templates, an attribution window and a weekly verified-revenue statement. WhatsApp usage is prepaid or passed through separately — never absorbed silently.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {RECOVERY_TIERS_PUBLIC.map((tier) => (
                  <div key={tier.code} className="p-3 rounded-xl bg-mkt-tier border border-mk-line space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-mk-ink">{tier.name}</span>
                    </div>
                    <div className="text-xs font-mono font-extrabold text-mk-accent-strong">
                      {market === 'NG' ? tier.ngn : tier.usd}
                    </div>
                    <p className="text-[11px] text-mk-muted">{tier.detail}</p>
                  </div>
                ))}
              </div>

              {/* Offer B2: Dead Leads, New Money — approved pricing model */}
              <div className="p-4 rounded-2xl bg-mkt-offer border border-mk-accent/30 space-y-1.5">
                <p className="text-xs font-bold text-mk-ink">Dead Leads, New Money &mdash; how Lead Recovery is priced</p>
                <p className="text-[11px] text-mk-muted leading-relaxed">
                  A campaign fee for the reactivation work above, plus 10% of verified net cash collected (upfront cap agreed before launch; refund clawback applies), charged only on{' '}
                  <strong className="text-mk-ink">verified</strong> recovered revenue. Verified means a deal tracked
                  closed inside CloseCraft &mdash; you watch every revived conversation and every verified closed deal in
                  your workspace, so a success fee is never charged on a claim you cannot see.
                </p>
              </div>
            </div>

            {/* Upgraded offers: system + training for the client's in-house team */}
            <div className="p-6 rounded-3xl bg-mkt-card border border-mkt-card-line space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-mk-accent-strong font-bold">
                    Productized Packages — Fixed Scope, Fixed Price
                  </span>
                  <h3 className="text-lg font-heading font-extrabold text-mk-ink mt-1 flex items-center gap-2">
                    <Users size={18} className="text-mk-accent-strong" />
                    <span>Every Service Is a Fixed Package</span>
                  </h3>
                </div>
                {onOpenEnterpriseModal ? (
                  <button
                    type="button"
                    onClick={onOpenEnterpriseModal}
                    className="px-4 py-2 rounded-xl bg-mk-raised hover:bg-mk-line border border-mk-line text-mk-ink font-extrabold text-xs shrink-0 cursor-pointer"
                  >
                    REQUEST AN ASSESSMENT
                  </button>
                ) : (
                  <Link
                    href="/signup?intent=sales-enablement"
                    className="px-4 py-2 rounded-xl bg-mk-raised hover:bg-mk-line border border-mk-line text-mk-ink font-extrabold text-xs shrink-0"
                  >
                    REQUEST AN ASSESSMENT
                  </Link>
                )}
              </div>

              <p className="text-xs text-mk-muted leading-relaxed">
                Fixed scope, fixed timeline, named deliverables, published price — Nigeria in naira, international in USD invoiced via our Grey Business account (details on your invoice). Ad spend is always paid by you directly to Meta. Setters and closers: DSS trains your in-house team now; graduate placement is future and conditional — we do not currently supply setters or closers. Workspace plans (Starter ₦25,000, Growth ₦50,000, Scale ₦100,000 per month) are software and system pricing — not ad management and not supplied salespeople.
              </p>

              <ProductPackages market={market === 'NG' ? 'NG' : 'INTL'} />
            </div>
          </div>
      </div>
    </section>
  );
}

export default ServicesPricingSection;
