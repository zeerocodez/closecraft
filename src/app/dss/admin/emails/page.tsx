import React from 'react';
import { Mail } from 'lucide-react';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { renderEmail } from '@/lib/email/service';
import EmailPreviewClient, { ALL_TEMPLATES } from './EmailPreviewClient';
import { safeAdminQuery } from '@/lib/dss/admin-safe';
import AdminNotAvailable from '../AdminNotAvailable';
import { followupStateForLeads } from '@/lib/dss/followup-sequence';

export default async function DSSAdminEmailsPage() {
  const session = await auth();
  if (!session?.user) redirect('/login');

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://www.closecrafthq.com';

  // Synthetic sample data for all templates. Keys are snake_case: the
  // template renderers (src/lib/email/templates/*, typed in
  // src/lib/email/types.ts) read snake_case, so camelCase keys render
  // as "undefined" in previews.
  const syntheticDataset: Record<string, any> = {
    'CC-01': {
      first_name: 'Alex',
      verification_url: `${baseUrl}/verify?token=synthetic_token_demo_only`,
      verification_expiry_description: 'in 24 hours',
    },
    'CC-02': {
      first_name: 'Alex',
      workspace_name: 'Acme Growth Labs',
      trial_end_datetime: '7 November 2026 at 18:00 WAT',
      dashboard_url: `${baseUrl}/dashboard`,
      support_url: `${baseUrl}/support`,
    },
    'CC-03': {
      first_name: 'Alex',
      workspace_name: 'Acme Growth Labs',
      trial_end_datetime: 'tomorrow at 18:00 WAT',
      billing_url: `${baseUrl}/billing`,
    },
    'CC-04': {
      first_name: 'Alex',
      workspace_name: 'Acme Growth Labs',
      trial_end_datetime: '6 November 2026 at 18:00 WAT',
      billing_url: `${baseUrl}/billing`,
      support_url: `${baseUrl}/support`,
    },
    'CC-05': {
      first_name: 'Alex',
      workspace_name: 'Acme Growth Labs',
      plan_name: 'Starter',
      billing_period: 'Monthly',
      amount_paid: '₦20,000',
      payment_reference: 'PAY-CC-98234-SYNTH',
      dashboard_url: `${baseUrl}/dashboard`,
      billing_url: `${baseUrl}/billing`,
    },
    'CC-06': {
      first_name: 'Alex',
      workspace_name: 'Acme Growth Labs',
      amount_due: '₦20,000',
      billing_url: `${baseUrl}/billing`,
      support_url: `${baseUrl}/support`,
      order_reference: 'ORD-CC-77123',
    },
    'CC-07': {
      first_name: 'Alex',
      workspace_name: 'Acme Growth Labs',
      access_end_datetime: '30 November 2026 at 23:59 WAT',
      recurring_disabled: true,
      billing_url: `${baseUrl}/billing`,
      support_url: `${baseUrl}/support`,
    },
    'CC-08': {
      first_name: 'Alex',
      reset_url: `${baseUrl}/reset-password?token=synthetic_token_demo_only`,
      reset_expiry_description: 'in 1 hour',
    },
    'CC-09': {
      first_name: 'Alex',
      security_event_datetime: '30 October 2026 at 14:15 WAT',
      account_recovery_url: `${baseUrl}/security/recover`,
      support_url: `${baseUrl}/support`,
    },
    'CC-10': {
      first_name: 'Jordan',
      inviter_name: 'Alex Rivera',
      workspace_name: 'Acme Growth Labs',
      invited_role_label: 'Pipeline Setter',
      invitation_url: `${baseUrl}/invite/accept?token=synthetic_invite_demo`,
      invitation_expiry_datetime: '6 November 2026 at 23:59 WAT',
    },
    'CC-11': {
      first_name: 'Alex',
      workspace_name: 'Acme Growth Labs',
      onboarding_url: `${baseUrl}/onboarding`,
    },
    'CC-12': {
      first_name: 'Alex',
      workspace_name: 'Acme Growth Labs',
      inbox_url: `${baseUrl}/inbox`,
    },
    'CC-13': {
      first_name: 'Alex',
      workspace_name: 'Acme Growth Labs',
      trial_end_datetime: '7 November 2026 at 18:00 WAT',
      billing_url: `${baseUrl}/billing`,
    },
    'CC-14': {
      first_name: 'Alex',
      workspace_name: 'Acme Growth Labs',
      plan_name: 'Growth',
      period_end_datetime: '7 November 2026 at 18:00 WAT',
      billing_url: `${baseUrl}/billing`,
    },
    'CC-15': {
      first_name: 'Alex',
      workspace_name: 'Acme Growth Labs',
      plan_name: 'Growth',
      period_end_datetime: '7 November 2026 at 18:00 WAT',
      billing_url: `${baseUrl}/billing`,
    },
    'CC-16': {
      first_name: 'Alex',
      workspace_name: 'Acme Growth Labs',
      plan_name: 'Growth',
      period_end_datetime: '7 November 2026 at 18:00 WAT',
      billing_url: `${baseUrl}/billing`,
    },
    'CC-17': {
      first_name: 'Alex',
      workspace_name: 'Acme Growth Labs',
      plan_name: 'Growth',
      period_end_datetime: '7 November 2026 at 18:00 WAT',
      billing_url: `${baseUrl}/billing`,
    },

    // DSS by Closecraft Templates
    'DSS-01': {
      first_name: 'Adeola',
      programme_name: 'DSS Four-Week Remote Sales Sprint',
      cohort_name: 'Cohort 001',
      review_required: true,
      application_url: `${baseUrl}/dss/apply`,
      application_reference: 'DSS-APP-48291',
    },
    'DSS-02': {
      first_name: 'Adeola',
      programme_name: 'Setters Route',
      cohort_name: 'Cohort 001',
      offer_url: `${baseUrl}/dss/masterclass`,
      offer_expiry_datetime: '5 November 2026 at 18:00 WAT',
      support_url: `${baseUrl}/dss/support`,
    },
    'DSS-03': {
      first_name: 'Adeola',
      programme_name: 'Setters Route',
      cohort_name: 'Cohort 001',
      original_fee: '₦100,000',
      discount_amount: '₦50,000',
      amount_paid: '₦50,000',
      payment_reference: 'PAY-DSS-883719',
      order_reference: 'DSS-ORD-17933-2819',
      access_status: 'ACTIVE',
      receipt_url: `${baseUrl}/dss/dashboard?order=DSS-ORD-17933-2819`,
      support_url: `${baseUrl}/dss/support`,
    },
    'DSS-04': {
      first_name: 'Adeola',
      programme_name: 'Setters Route',
      cohort_name: 'Cohort 001',
      dashboard_url: `${baseUrl}/dss/dashboard`,
      has_live_schedule: true,
      start_datetime: 'Monday, 10 November 2026 at 19:00 WAT',
    },
    'DSS-05': {
      first_name: 'Adeola',
      cohort_name: 'Cohort 001',
      schedule_action_label: 'confirmed',
      schedule_url: `${baseUrl}/dss/dashboard/schedule`,
      display_timezone: 'West Africa Time (WAT)',
    },
    'DSS-06': {
      first_name: 'Adeola',
      session_title: 'Workshop 1: Calibrated 60-Second Value Pitch & Account Research',
      session_datetime: 'Monday, 3 November 2026 at 19:00 WAT',
      programme_name: 'Setters Route',
      session_url: `${baseUrl}/dss/dashboard/workshops/1`,
      approved_preparation_note: 'Review ICP research template in your student manual before joining.',
    },
    'DSS-07': {
      first_name: 'Adeola',
      assignment_title: 'Sprint Group 1: 60-Second Audio Pitch Submission',
      feedback_url: `${baseUrl}/dss/dashboard/submissions/grp-1`,
      revision_due_datetime: '10 November 2026 at 18:00 WAT',
    },
    'DSS-08': {
      first_name: 'Adeola',
      programme_name: 'DSS Four-Week Remote Sales Sprint',
      completion_review_url: `${baseUrl}/dss/dashboard/completion-review`,
      revision_due_datetime: '10 November 2026 at 18:00 WAT',
    },
    'DSS-09': {
      first_name: 'Adeola',
      programme_name: 'Setters Route (DSS-SDR)',
      certificate_url: `${baseUrl}/dss/verify/CERT-DSS-2026-ADEOLA`,
    },
    'DSS-10': {
      first_name: 'Adeola',
      programme_name: 'Setters Route',
      order_url: `${baseUrl}/dss/checkout?route=dss-setters-route`,
      support_url: `${baseUrl}/dss/support`,
      order_reference: 'DSS-ORD-17933-2819',
    },
    'DSS-11': {
      first_name: 'Adeola',
      programme_name: 'Setters Route',
      order_reference: 'DSS-ORD-17933-2819',
      refund_reference: 'REF-DSS-9921',
      refund_amount: '₦50,000',
      refund_processed_datetime: '30 October 2026',
      refund_details_url: `${baseUrl}/dss/dashboard`,
      support_url: `${baseUrl}/dss/support`,
    },
    'DSS-12': { first_name: 'Adeola', programme_name: '4-Week Career Sprint', claim_url: `${baseUrl}/dss/claim?token=sample` },
    'DSS-13': { first_name: 'Adeola', programme_name: '4-Week Career Sprint', cohort_name: 'January 2027 cohort', pod_name: 'Pod A', coach_name: 'Emmanuel (head coach)', dashboard_url: `${baseUrl}/dss/dashboard` },
    'DSS-14': { first_name: 'Adeola', next_lesson_title: 'Opening a conversation', dashboard_url: `${baseUrl}/dss/dashboard`, unsubscribe_url: `${baseUrl}/dss/help` },
    'DSS-15': { first_name: 'Adeola', programme_name: '4-Week Career Sprint', balance_amount: '₦50,000', pay_url: `${baseUrl}/dss/dashboard` },
    'DSS-16': { first_name: 'Adeola', employer_name: 'Example Agency', role_title: 'Setter', placement_url: `${baseUrl}/dss/placement` },
    'DSS-17': { first_name: 'Adeola', programme_name: 'Digital Sales School', route_name: '4-Week Career Sprint', cta_url: `${baseUrl}/services/dss`, unsubscribe_url: `${baseUrl}/dss/help` },
    'DSS-18': { first_name: 'Adeola', programme_name: 'Digital Sales School', cta_url: `${baseUrl}/dss/masterclass`, unsubscribe_url: `${baseUrl}/dss/help` },
    'DSS-19': { first_name: 'Adeola', programme_name: 'Digital Sales School', readiness_label: 'Ready, with support', cta_url: `${baseUrl}/dss/apply`, unsubscribe_url: `${baseUrl}/dss/help` },
    'DSS-20': { first_name: 'Adeola', programme_name: 'Digital Sales School', seats_line: 'January 2027 cohort is capped at 45 students and 38 places remain at the time of writing.', cta_url: `${baseUrl}/dss/apply`, unsubscribe_url: `${baseUrl}/dss/help` },
    'DSS-21': { first_name: 'Adeola', programme_name: 'Digital Sales School', cta_url: `${baseUrl}/dss/apply`, whatsapp_url: 'https://wa.me/2349026365853', unsubscribe_url: `${baseUrl}/dss/help` },
    'DSS-22': { first_name: 'Adeola', price_line: 'Full tuition ₦150,000 · First-cohort scholarship (locked rate): you pay ₦50,000 · You save ₦100,000', seats_line: '20 of 25 scholarship seats remain for the first cohort. Applying is free — scholarship is awarded on application, readiness and acceptance.', apply_url: `${baseUrl}/dss/scholarship`, unsubscribe_url: `${baseUrl}/dss/help` },
    'DSS-23': { first_name: 'Adeola', price_line: 'Full tuition ₦150,000 · First-cohort scholarship (locked rate): you pay ₦50,000 · You save ₦100,000', seats_line: '20 of 25 scholarship seats remain for the first cohort.', apply_url: `${baseUrl}/dss/scholarship`, unsubscribe_url: `${baseUrl}/dss/help` },
    'DSS-24': { first_name: 'Adeola', price_line: 'Full tuition ₦150,000 · First-cohort scholarship (locked rate): you pay ₦50,000 · You save ₦100,000', seats_line: '20 of 25 scholarship seats remain for the first cohort.', apply_url: `${baseUrl}/dss/scholarship`, unsubscribe_url: `${baseUrl}/dss/help` },
    'DSS-25': { first_name: 'Adeola', price_line: 'Full tuition ₦150,000 · First-cohort scholarship (locked rate): you pay ₦50,000 · You save ₦100,000', seats_line: '20 of 25 scholarship seats remain for the first cohort. Applying is free — scholarship is awarded on application, readiness and acceptance.', apply_url: `${baseUrl}/dss/scholarship`, unsubscribe_url: `${baseUrl}/dss/help` },
    'DSS-26': { first_name: 'Adeola', programme_name: '4-Week Career Sprint', cohort_name: 'January 2027 cohort', price_line: 'Full tuition ₦150,000 · First-cohort scholarship (locked rate): you pay ₦50,000 · You save ₦100,000', full_tuition: '₦150,000', claim_line: 'Your student account is ready — set your password with the button below, then complete payment at checkout with this same email and your locked scholarship rate applies automatically.', cta_url: `${baseUrl}/dss/dashboard` },
    'DSS-27': { first_name: 'Adeola', programme_name: '4-Week Career Sprint', cohort_name: 'January 2027 cohort', price_line: 'Full tuition ₦150,000 · First-cohort scholarship (locked rate): you pay ₦50,000 · You save ₦100,000', full_tuition: '₦150,000', claim_line: 'Your student account is ready — set your password with the button below, then complete payment at checkout with this same email.', cta_url: `${baseUrl}/dss/dashboard` },
    'DSS-28': { first_name: 'Adeola', cta_url: `${baseUrl}/dss/masterclass`, apply_url: `${baseUrl}/dss/apply` },
    'DSS-29': { first_name: 'Adeola', apply_url: `${baseUrl}/dss/apply` },
    'DSS-30': { first_name: 'Adeola', programme_name: '4-Week Career Sprint', amount_line: 'First instalment ₦25,000 of ₦50,000 total', step_line: 'Your checkout is saved. One payment starts your enrolment, pod placement and Lesson 1.', pay_url: `${baseUrl}/dss/apply`, unsubscribe_url: `${baseUrl}/dss/help` },
    'DSS-31': { first_name: 'Adeola', price_line: 'Full tuition ₦150,000 · First-cohort scholarship (locked rate): you pay ₦50,000 · You save ₦100,000', apply_url: `${baseUrl}/dss/scholarship` },
    'DSS-32': { first_name: 'Adeola', programme_name: '4-Week Career Sprint', balance_amount: '₦25,000', pay_url: `${baseUrl}/dss/dashboard` },
    'DSS-33': { first_name: 'Emmanuel', date_label: '2026-12-12', digest_lines: ['<strong>Nothing needs your decision today.</strong> The school ran itself.', 'Yesterday: 3 new application(s), 2 acceptance(s), 1 payment(s) totalling ₦25,000.', 'Scholarship: 20 of 25 seats remain.'], dashboard_url: `${baseUrl}/dss/admin` },
    'DSS-34': { first_name: 'Adeola', dashboard_url: `${baseUrl}/dss/dashboard`, unsubscribe_url: `${baseUrl}/dss/help` },
    'DSS-35': { first_name: 'Adeola', programme_name: '4-Week Career Sprint', provider_name: 'Nestuge', order_reference: 'NST-1001', help_url: `${baseUrl}/dss/help` },
    'DSS-36': { first_name: 'Adeola', programme_name: '4-Week Career Sprint', provider_name: 'Nestuge', claim_url: `${baseUrl}/dss/claim?token=preview` },
    'DSS-37': { first_name: 'Adeola', programme_name: '4-Week Career Sprint', provider_name: 'Nestuge', reason: 'We could not find that order reference in our Nestuge sales.', claim_url: `${baseUrl}/dss/claim?provider=nestuge` },
    'DSS-38': { first_name: 'Emmanuel', programme_name: '4-Week Career Sprint', provider_name: 'Nestuge', order_reference: 'NST-1001', buyer_email: 'adeola@example.com', admin_url: `${baseUrl}/dss/admin/claims` },
  };
  // Render previews for all 21 templates
  const previews: Record<string, { subject: string; preheader: string; html: string; text: string }> = {};

  for (const tmpl of ALL_TEMPLATES) {
    const data = syntheticDataset[tmpl.id] || {};
    try {
      const rendered = renderEmail(tmpl.id, data);
      previews[tmpl.id] = {
        subject: rendered.subject,
        preheader: rendered.preheader,
        html: rendered.html,
        text: rendered.text,
      };
    } catch (err: any) {
      // One broken template degrades its own preview, never the page,
      // and the raw error stays in the server log.
      console.error(`[dss-admin-emails] template ${tmpl.id} render failed:`, err);
      previews[tmpl.id] = {
        subject: `${tmpl.id} preview not available yet`,
        preheader: '',
        html: `<p>This template preview is not available yet. The other templates below are live.</p>`,
        text: 'This template preview is not available yet.',
      };
    }
  }

  // Recent transactional email logs — failure-isolated (11 Dec 2026).
  // This unguarded query crashed the whole Email tab to the plain
  // error page (ref 1167011925): TransactionalEmailLog has no
  // migration in this repo, so production may not have the table.
  // The template gallery must render regardless; the audit trail
  // degrades to an honest "not available yet".
  const logsResult = await safeAdminQuery('email delivery log', [] as any[], () =>
    db.transactionalEmailLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 20,
    }),
  );
  const emailLogs = logsResult.value.map((log: any) => ({
    ...log,
    // The client reads recipientEmail; the stored field is recipient.
    recipientEmail: log.recipientEmail ?? log.recipient ?? '',
    createdAt: new Date(log.createdAt).toISOString(),
  }));
  // Follow-up sequence state per recent DSS lead (who is being
  // followed up) — failure-isolated like the log above.
  const followupResult = await safeAdminQuery('enquiry follow-up state', [] as any[], () =>
    db.lead.findMany({
      where: { source: { startsWith: 'DSS' } },
      orderBy: { createdAt: 'desc' }, take: 25,
      select: { id: true, name: true, email: true, status: true, source: true, createdAt: true, optedOutOfMarketing: true },
    }),
  );
  const followupLeads = followupResult.value;
  const followupStateResult = await safeAdminQuery(
    'enquiry follow-up state',
    new Map(),
    () => followupStateForLeads(db as any, followupLeads.map((l: any) => l.id)),
  );
  const followupState = followupStateResult.value;

  const senderConfig = {
    fromAddress: process.env.EMAIL_FROM_ADDRESS || 'info@closecrafthq.com',
    hasApiKey: Boolean(process.env.RESEND_API_KEY && process.env.RESEND_API_KEY !== 're_dummy_key'),
    isTestMode: process.env.EMAIL_TEST_MODE === 'true',
    allowlist: (process.env.EMAIL_ALLOWLIST || '').split(',').map((e) => e.trim()).filter(Boolean),
  };

  return (
    <div className="flex-1 bg-dss-navy font-sans text-brand-ink">
      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-8">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-dss-sky bg-dss-blue/10 px-3 py-1 rounded-full border border-dss-blue/30 mb-2">
            <Mail size={13} /> Multi-Brand Transactional Engine
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-student-navy">
            Email Template Gallery & Test Console
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-1">
            31 responsive HTML templates with plain-text parity, deduplication key enforcement, and test allowlisting.
          </p>
        </div>

        {logsResult.unavailable && (
          <div className="mb-6">
            <AdminNotAvailable what="Email delivery log" />
          </div>
        )}

        <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
          <h2 className="text-lg font-extrabold text-student-navy">Enquiry follow-up sequence</h2>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-1">Every new enquiry/signup gets: confirmation now, value on day 1, honest answers day 3, January places day 5, last note day 10. Stops on enrolment or unsubscribe.</p>
          {followupLeads.length === 0 ? (
            <p className="mt-4 text-sm">No DSS enquiries yet — the first one will appear here with its follow-up state.</p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {followupLeads.map((lead: any) => {
                const st = followupState.get(lead.id);
                const steps = st?.sentSteps?.length ? `steps sent: ${[...st.sentSteps].sort().join(', ')}` : 'no follow-up sent yet';
                const state = lead.optedOutOfMarketing ? 'unsubscribed' : ['WON'].includes(lead.status) ? 'converted' : steps;
                return (
                  <li key={lead.id} className="flex flex-wrap items-baseline justify-between gap-2 py-3">
                    <span className="font-semibold">{lead.name} <span className="font-normal text-slate-500">({lead.email})</span></span>
                    <span className="text-xs sm:text-sm text-slate-600">{lead.source} · {state}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <EmailPreviewClient
          previews={previews}
          emailLogs={emailLogs}
          senderConfig={senderConfig}
        />
      </main>
    </div>
  );
}
