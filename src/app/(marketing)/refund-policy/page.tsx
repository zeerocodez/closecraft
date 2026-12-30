import type { Metadata } from 'next';
import MarketingHeader from '@/components/marketing/MarketingHeader';
import MarketingFooter from '@/components/marketing/MarketingFooter';

export const metadata: Metadata = {
  alternates: {
    canonical: 'https://www.closecrafthq.com/refund-policy',
  },
  title: 'Cancellation and Refund Policy',
  description: 'Understand subscription cancellation, manual renewal terms, and refund eligibility for Closecraft.',
};

export default function RefundPolicyPage() {
  return (
    <div className="min-h-screen bg-surface flex flex-col">
      <MarketingHeader />
      <div className="max-w-4xl mx-auto w-full px-4 pt-32 pb-20 flex-1">
        <div className="mb-8 flex items-center justify-end">
          <span className="text-xs text-on-surface-variant">Effective Date: December 11, 2026</span>
        </div>

        <div className="mb-10">
          <div className="eyebrow mb-3">BILLING & FAIR PLAY</div>
          <h1 className="text-3xl md:text-5xl font-bold tracking-tight text-on-surface mb-4">
            Cancellation & Refund Policy
          </h1>
          <p className="text-base md:text-lg text-on-surface-variant leading-relaxed">
            At Closecraft (operated by <strong>Zeerocodes Automation Limited</strong>), we maintain transparent, predictable pricing. This policy sets forth the cancellation procedures, renewal behaviour, and refund rules for software subscriptions and managed service engagements.
          </p>
        </div>

        <div className="space-y-10 text-on-surface text-sm md:text-base leading-relaxed">
          {/* Section 1 */}
          <section className="bg-surface-container-lowest p-6 sm:p-8 rounded-2xl border border-outline-variant/20 shadow-sm">
            <h2 className="text-xl font-bold text-on-surface mb-3 flex items-center gap-2">
              <span className="text-primary font-mono text-sm">01.</span> Manual Monthly Renewal Model (No Surprise Charges)
            </h2>
            <p className="text-on-surface-variant mb-3">
              Closecraft operates on a <strong>manual monthly renewal model</strong>. We do not automatically charge your payment card or bank account upon cycle expiration.
            </p>
            <p className="text-on-surface-variant">
              Each month, an approved renewal invoice is generated in your workspace billing dashboard. You maintain complete control over whether and when to settle your renewal through our payment partner, <strong>Bachs (Bachs.io)</strong>.
            </p>
          </section>

          {/* Section 2 */}
          <section className="bg-surface-container-lowest p-6 sm:p-8 rounded-2xl border border-outline-variant/20 shadow-sm">
            <h2 className="text-xl font-bold text-on-surface mb-3 flex items-center gap-2">
              <span className="text-primary font-mono text-sm">02.</span> How to Cancel Your Software Subscription
            </h2>
            <p className="text-on-surface-variant mb-3">
              Because renewals are manual, cancelling your subscription is straightforward:
            </p>
            <ul className="space-y-2 text-on-surface-variant list-disc pl-5 text-sm">
              <li><strong>Zero Action Required to Stop:</strong> Simply decline or ignore the monthly renewal invoice. No recurring charges will occur.</li>
              <li><strong>Formal Workspace Deactivation:</strong> Workspace Owners can initiate immediate workspace closure from <em>Settings &gt; Workspace &gt; Danger Zone</em> or by notifying our support desk at <a href="mailto:info@closecrafthq.com" className="text-primary hover:underline">info@closecrafthq.com</a> (or for sales contracts: <a href="mailto:sales@closecrafthq.com" className="text-primary hover:underline">sales@closecrafthq.com</a>).</li>
              <li><strong>Grace Period:</strong> Following the end of any paid-through period, you receive a <strong>7-day grace period</strong> with uninterrupted access to export customer records and follow up on pending opportunities.</li>
            </ul>
          </section>

          {/* Section 3 */}
          <section className="bg-surface-container-lowest p-6 sm:p-8 rounded-2xl border border-outline-variant/20 shadow-sm">
            <h2 className="text-xl font-bold text-on-surface mb-3 flex items-center gap-2">
              <span className="text-primary font-mono text-sm">03.</span> Software Subscription Refund Eligibility
            </h2>
            <ul className="space-y-3 text-on-surface-variant list-disc pl-5 text-sm">
              <li>
                <strong className="text-on-surface">7-Day Free Trial:</strong> Because all workspaces start with an uncharged 7-day trial (168 hours), customers have full opportunity to evaluate the platform before any fee is requested.
              </li>
              <li>
                <strong className="text-on-surface">Billing Errors & Technical Failures:</strong> In the event of a duplicated Bachs payment, erroneous charge, or significant prolonged service disruption attributable directly to Closecraft infrastructure, we will issue a full 100% refund of the affected billing transaction.
              </li>
              <li>
                <strong className="text-on-surface">Ordinary Monthly Usage:</strong> Monthly subscription fees (Starter ₦25,000, Growth ₦50,000, Scale ₦100,000) compensate for active multi-tenant server compute, database storage, and AI qualification routing during the paid 30-day window and are non-refundable once the billing month has commenced.
              </li>
            </ul>
          </section>

          {/* Section 4 */}
          <section className="bg-surface-container-lowest p-6 sm:p-8 rounded-2xl border border-outline-variant/20 shadow-sm">
            <h2 className="text-xl font-bold text-on-surface mb-3 flex items-center gap-2">
              <span className="text-primary font-mono text-sm">04.</span> Service Engagements (Audit, Setup, Pilot, Kit, Team Sprint)
            </h2>
            <p className="text-on-surface-variant mb-3">
              Fees for service engagements (Lead Leak Audit ₦50,000 credited within 30 days; Follow-Up Setup from ₦150,000; 30-Day Ads + Follow-Up Pilot from ₦250,000 plus ad spend; First Campaign Kit from ₦100,000; DSS Team Sprint priced per team after assessment) are subject to the agreed statement of work. CloseCraft does not currently supply closers or appointment setters:
            </p>
            <ul className="space-y-2 text-on-surface-variant list-disc pl-5 text-sm">
              <li>Engagements require mutual prerequisite confirmation (accepted terms, sales brief approval, named in-house closer for pilots) before activation.</li>
              <li>If CloseCraft cannot start the agreed engagement for reasons within its control, fees paid for work not yet delivered will be refunded. The Lead Leak Audit fee is credited within 30 days toward a follow-on engagement; written findings are yours either way.</li>
              <li>Once work has been delivered (setup installed, campaign launched, training delivered), fees for that delivered work are non-refundable. Ad spend paid to Meta and WhatsApp usage are separate and governed by those providers.</li>
            </ul>
          </section>

          {/* Section 5 */}
          <section className="bg-surface-container-lowest p-6 sm:p-8 rounded-2xl border border-outline-variant/20 shadow-sm">
            <h2 className="text-xl font-bold text-on-surface mb-3 flex items-center gap-2">
              <span className="text-primary font-mono text-sm">05.</span> Refund Processing Method
            </h2>
            <p className="text-on-surface-variant">
              Approved refunds are credited back to the original source account via <strong>Bachs</strong> within 5 to 10 Nigerian banking business days. Cash or third-party bank account diversions are strictly prohibited for anti-money laundering compliance.
            </p>
          </section>

          {/* Section 6 — DSS */}
          <section className="bg-surface-container-lowest p-6 sm:p-8 rounded-2xl border border-outline-variant/20 shadow-sm">
            <h2 className="text-xl font-bold text-on-surface mb-3 flex items-center gap-2">
              <span className="text-primary font-mono text-sm">06.</span> Digital Sales School (DSS) Fees &amp; the Sprint Guarantee
            </h2>
            <ul className="space-y-3 text-on-surface-variant list-disc pl-5 text-sm">
              <li>
                <strong className="text-on-surface">4-Week Career Sprint — 30-day money-back guarantee:</strong> If the Sprint is not right for you, email <a href="mailto:info@closecrafthq.com" className="text-primary hover:underline">info@closecrafthq.com</a> within 30 days of your enrolment payment and we will refund the Sprint fee you paid, back to your original payment method. No forms, no exit interview. Access ends when the refund is processed.
              </li>
              <li>
                <strong className="text-on-surface">Starter credit:</strong> The ₦20,000 DSS Starter fee is credited in full toward the Career Sprint or Flagship when you upgrade. If you use the Sprint guarantee after applying starter credit, the refund is the amount you actually paid for the Sprint; the starter credit is not refunded separately.
              </li>
              <li>
                <strong className="text-on-surface">Other DSS programmes:</strong> Flagship routes and the Both Routes bundle do not carry a money-back guarantee. Instalment balances remain payable as agreed; your access is never blocked while a balance is outstanding, and there is no late fee.
              </li>
              <li>
                <strong className="text-on-surface">Billing errors:</strong> Duplicate or erroneous DSS charges are refunded in full, as in Section 03.
              </li>
            </ul>
          </section>
        </div>
      </div>
      <MarketingFooter />
    </div>
  );
}
