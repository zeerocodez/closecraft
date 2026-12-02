import React from 'react';
import Link from 'next/link';
import { Mail, ArrowLeft, Shield } from 'lucide-react';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { DSSLogo } from '@/components/ui/Logo';
import { renderEmail } from '@/lib/email/service';
import EmailPreviewClient, { ALL_TEMPLATES } from './EmailPreviewClient';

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
      offer_url: `${baseUrl}/dss/checkout?code=cohort001`,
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
      previews[tmpl.id] = {
        subject: `[Render Error] ${tmpl.id}`,
        preheader: '',
        html: `<p style="color:red;">Error rendering ${tmpl.id}: ${err.message}</p>`,
        text: `Error rendering ${tmpl.id}: ${err.message}`,
      };
    }
  }

  // Fetch recent transactional email logs
  const emailLogs = await db.transactionalEmailLog.findMany({
    orderBy: { createdAt: 'desc' },
    take: 20,
  });

  const senderConfig = {
    fromAddress: process.env.EMAIL_FROM_ADDRESS || 'info@closecrafthq.com',
    hasApiKey: Boolean(process.env.RESEND_API_KEY && process.env.RESEND_API_KEY !== 're_dummy_key'),
    isTestMode: process.env.EMAIL_TEST_MODE === 'true',
    allowlist: (process.env.EMAIL_ALLOWLIST || '').split(',').map((e) => e.trim()).filter(Boolean),
  };

  return (
    <div className="min-h-screen bg-[#071126] text-[#F3F7FA] font-sans">
      {/* Top Header */}
      <header className="bg-[#071126]/90 backdrop-blur-xl border-b border-white/10 h-16 flex items-center px-6 sticky top-0 z-40">
        <div className="w-full flex items-center justify-between">
          <div className="flex items-center gap-3">
            <DSSLogo variant="icon" size="sm" alt="Digital Sales School" />
            <span className="font-bold text-white text-base sm:text-lg">Transactional Email System</span>
          </div>

          <div className="flex items-center gap-4">
            <nav className="hidden md:flex gap-6 text-xs font-bold">
              <Link href="/dss/admin" className="text-[#94A3B8] hover:text-white py-5">
                Curriculum
              </Link>
              <Link href="/dss/admin/students" className="text-[#94A3B8] hover:text-white py-5">
                Students
              </Link>
              <Link href="/dss/admin/campaigns" className="text-[#94A3B8] hover:text-white py-5">
                Campaigns
              </Link>
              <Link
                href="/dss/admin/emails"
                className="text-[#38BDF8] border-b-2 border-[#38BDF8] py-5"
              >
                Email Previews
              </Link>
            </nav>

            <Link
              href="/dss"
              className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-semibold border border-white/10"
            >
              &larr; View Landing Page
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="mb-8">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#38BDF8] bg-[#0066FF]/10 px-3 py-1 rounded-full border border-[#0066FF]/30 mb-2">
            <Mail size={13} /> Multi-Brand Transactional Engine
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
            Email Template Gallery & Test Console
          </h1>
          <p className="text-xs sm:text-sm text-[#94A3B8] mt-1">
            21 responsive HTML templates with plain-text parity, deduplication key enforcement, and test allowlisting.
          </p>
        </div>

        <EmailPreviewClient
          previews={previews}
          emailLogs={emailLogs}
          senderConfig={senderConfig}
        />
      </main>
    </div>
  );
}
