import type { Metadata } from 'next';
import MarketingHeader from '@/components/marketing/MarketingHeader';
import MarketingFooter from '@/components/marketing/MarketingFooter';

export const metadata: Metadata = {
  alternates: {
    canonical: 'https://www.closecrafthq.com/managed-service-terms',
  },
  title: 'Managed Service Terms',
  description: 'Terms governing the Lead Leak Audit, Follow-Up Setup, 30-Day Ads + Follow-Up Pilot, First Campaign Kit, Lead Recovery and DSS Team Sprint. CloseCraft does not currently supply closers or appointment setters.',
};

export default function ManagedServiceTermsPage() {
  return (
    <div className="min-h-screen bg-surface flex flex-col">
      <MarketingHeader />
      <div className="max-w-4xl mx-auto w-full px-4 pt-32 pb-20 flex-1">
        <div className="mb-8 flex items-center justify-end">
          <span className="text-xs text-on-surface-variant">Version 2026.2 · December 15, 2026</span>
        </div>

        <div className="mb-10">
          <div className="eyebrow mb-3">SERVICE ENGAGEMENT TERMS</div>
          <h1 className="text-3xl md:text-5xl font-bold tracking-tight text-on-surface mb-4">
            Managed Service Terms
          </h1>
          <p className="text-base md:text-lg text-on-surface-variant leading-relaxed">
            These terms govern separately agreed service engagements — Lead Leak Audit, Follow-Up Setup, the 30-Day Ads + Follow-Up Pilot, First Campaign Kit, Lead Recovery and DSS Team Sprint. <strong>CloseCraft does not currently supply closers or appointment setters.</strong> DSS Team Sprint trains your in-house sales team; graduate placement is future and conditional only (interest list, no dates, counts or hire guarantee).
          </p>
        </div>

        <div className="space-y-10 text-on-surface text-sm md:text-base leading-relaxed">
          {/* Section 1 */}
          <section className="bg-surface-container-lowest p-6 sm:p-8 rounded-2xl border border-outline-variant/20 shadow-sm">
            <h2 className="text-xl font-bold text-on-surface mb-3 flex items-center gap-2">
              <span className="text-primary font-mono text-sm">01.</span> Distinction from Software Subscription
            </h2>
            <p className="text-on-surface-variant mb-3">
              The CloseCraft SaaS subscription (Starter ₦25,000/mo, Growth ₦50,000/mo, Scale ₦100,000/mo) is software and system pricing for your existing internal sales personnel — not ad management and not supplied salespeople.
            </p>
            <p className="text-on-surface-variant">
              Published service prices: <strong>Lead Leak Audit</strong> ₦50,000 credited within 30 days; <strong>Follow-Up Setup</strong> from ₦150,000 plus the Growth workspace; <strong>30-Day Ads + Follow-Up Pilot</strong> from ₦250,000 plus ad spend paid separately to Meta (we coach and train your closers — we are not the closers); <strong>First Campaign Kit</strong> from ₦100,000; <strong>Lead Recovery</strong> campaign tiers plus 10% of verified net cash collected, capped upfront. <strong>DSS Team Sprint</strong> is priced per team after assessment, with no published per-seat rate.
            </p>
          </section>

          {/* Section 2 */}
          <section className="bg-surface-container-lowest p-6 sm:p-8 rounded-2xl border border-outline-variant/20 shadow-sm">
            <h2 className="text-xl font-bold text-on-surface mb-3 flex items-center gap-2">
              <span className="text-primary font-mono text-sm">02.</span> Pre-Activation Requirements & Dual Approval
            </h2>
            <p className="text-on-surface-variant mb-3">
              To ensure service quality, a pilot cannot commence until all four activation prerequisites are verified:
            </p>
            <ul className="space-y-2 text-on-surface-variant list-disc pl-5 text-sm">
              <li><strong>Signed Proposal & Agreed Scope:</strong> Customer agrees the statement of work, including any pilot process target agreed before launch.</li>
              <li><strong>Client Sales Brief & Materials:</strong> Customer provides verifiable offer pricing, refund terms, and clear qualification criteria.</li>
              <li><strong>Named In-House Closer:</strong> Pilots require a named in-house closer, calendar capacity, a stable offer, minimum ad spend and approvals within 48 hours.</li>
              <li><strong>Deposit Verification:</strong> Pilot deposit is verified via Bachs.io hosted checkout.</li>
            </ul>
          </section>

          {/* Section 3 */}
          <section className="bg-surface-container-lowest p-6 sm:p-8 rounded-2xl border border-outline-variant/20 shadow-sm">
            <h2 className="text-xl font-bold text-on-surface mb-3 flex items-center gap-2">
              <span className="text-primary font-mono text-sm">03.</span> Operational Boundaries & Working Hours
            </h2>
            <ul className="space-y-2 text-on-surface-variant list-disc pl-5 text-sm">
              <li>Your in-house team works the pipeline; CloseCraft coaching, setup and campaign management happen within agreed business windows.</li>
              <li>You own your ad account, data and WhatsApp number. Ad spend and WhatsApp usage are separate and never absorbed silently.</li>
              <li>There is no revenue or ROAS guarantee. A pilot carries a bounded process guarantee only: if the agreed process target is missed due to CloseCraft, management continues fee-free for up to 14 more days.</li>
            </ul>
          </section>

          {/* Section 4 */}
          <section className="bg-surface-container-lowest p-6 sm:p-8 rounded-2xl border border-outline-variant/20 shadow-sm">
            <h2 className="text-xl font-bold text-on-surface mb-3 flex items-center gap-2">
              <span className="text-primary font-mono text-sm">04.</span> Performance Attribution & Verified Collections
            </h2>
            <p className="text-on-surface-variant mb-3">
              Where Lead Recovery includes a success fee:
            </p>
            <ul className="space-y-2 text-on-surface-variant list-disc pl-5 text-sm">
              <li>The success fee is 10% of <strong>verified net cash collected</strong> (upfront cap agreed before launch, refund clawback applies), never against uncollected proposals or estimated valuations. Only your own consented list is used, with dedupe and suppression.</li>
              <li>Leads with documented customer contact within the 30 days preceding the pilot are disqualified from performance share to prevent attribution disputes.</li>
            </ul>
          </section>

          {/* Section 5 */}
          <section className="bg-surface-container-lowest p-6 sm:p-8 rounded-2xl border border-outline-variant/20 shadow-sm">
            <h2 className="text-xl font-bold text-on-surface mb-3 flex items-center gap-2">
              <span className="text-primary font-mono text-sm">05.</span> Completion, Continuity & Handover
            </h2>
            <p className="text-on-surface-variant">
              Upon conclusion of a pilot or sprint, CloseCraft conducts a handover review: weekly scorecards, per-rep scorecards where applicable, lead stages and follow-up history remain in your workspace, which you own.
            </p>
          </section>
        </div>
      </div>
      <MarketingFooter />
    </div>
  );
}
