import { NextResponse } from 'next/server';
import { safePublicError, logApiError } from '@/lib/apiGuard';
import { requireSuperAdmin } from '@/lib/apiSecurity';
import { auth } from '@/lib/auth';
import { rateLimit, clientIp } from '@/lib/rateLimit';
import { sendTransactionalEmailEvent } from '@/lib/email/service';
import { ClosecraftTemplateId, DSSTemplateId } from '@/lib/email/types';

export async function POST(req: Request) {
  const ip = clientIp(req);
  const limiter = await rateLimit(`admin-email-test:${ip}`, 10, 60 * 1000);
  if (!limiter.allowed) {
    return NextResponse.json({ error: 'Too many test emails requested. Please wait a minute.' }, { status: 429 });
  }

  try {
    const session = await auth();
    const admin = await requireSuperAdmin(session);
    if (!admin.authorized) return admin.response;
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized: Admin authentication required' }, { status: 401 });
    }

    const body = await req.json();
    const { templateId, recipientEmail } = body;

    const cleanEmail = typeof recipientEmail === 'string' ? recipientEmail.trim().toLowerCase() : '';
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json({ error: 'Valid recipient email address is required' }, { status: 400 });
    }

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://www.closecrafthq.com';

    // Synthetic test data payload. Keys are snake_case: the template
    // renderers (src/lib/email/templates/*, typed in src/lib/email/types.ts)
    // read snake_case, so camelCase keys render as "undefined".
    const testData: Record<string, any> = {
      first_name: session.user.name?.split(' ')[0] || 'Tester',
      workspace_name: 'Demo Workspace',
      programme_name: 'Setters Route',
      cohort_name: 'Cohort 001',
      original_fee: '₦100,000',
      discount_amount: '₦50,000',
      amount_paid: '₦50,000',
      amount_due: '₦20,000',
      plan_name: 'Starter',
      billing_period: 'Monthly',
      payment_reference: `TEST-PAY-${Date.now()}`,
      order_reference: `TEST-ORD-${Date.now()}`,
      verification_url: `${baseUrl}/verify?token=demo_test_token`,
      verification_expiry_description: 'in 24 hours',
      reset_url: `${baseUrl}/reset-password?token=demo_test_token`,
      reset_expiry_description: 'in 1 hour',
      dashboard_url: `${baseUrl}/dashboard`,
      billing_url: `${baseUrl}/billing`,
      support_url: `${baseUrl}/support`,
      application_url: `${baseUrl}/dss/apply`,
      application_reference: `DSS-TEST-${Date.now()}`,
      review_required: true,
      offer_url: `${baseUrl}/dss/checkout`,
      offer_expiry_datetime: 'in 5 days at 18:00 WAT',
      access_status: 'ACTIVE',
      receipt_url: `${baseUrl}/dss/dashboard`,
      access_end_datetime: 'in 30 days at 23:59 WAT',
      recurring_disabled: true,
      onboarding_url: `${baseUrl}/onboarding`,
      inbox_url: `${baseUrl}/inbox`,
      schedule_action_label: 'confirmed',
      schedule_url: `${baseUrl}/dss/dashboard`,
      session_url: `${baseUrl}/dss/dashboard`,
      session_title: 'Workshop 1: Calibrated 60-Second Value Pitch',
      session_datetime: 'Monday at 19:00 WAT',
      approved_preparation_note: 'Review the sample preparation note before joining.',
      display_timezone: 'West Africa Time (WAT)',
      assignment_title: 'Sprint Group 1 Submission',
      feedback_url: `${baseUrl}/dss/dashboard`,
      revision_due_datetime: 'in 3 days at 18:00 WAT',
      completion_review_url: `${baseUrl}/dss/dashboard`,
      certificate_url: `${baseUrl}/dss/verify/CERT-TEST-DEMO`,
      order_url: `${baseUrl}/dss/dashboard`,
      refund_reference: `REF-TEST-${Date.now()}`,
      refund_amount: '₦50,000',
      refund_processed_datetime: new Date().toLocaleDateString('en-GB'),
      refund_details_url: `${baseUrl}/dss/dashboard`,
      trial_end_datetime: 'in 7 days at 18:00 WAT',
      security_event_datetime: new Date().toLocaleDateString('en-GB'),
      account_recovery_url: `${baseUrl}/security/recover`,
      inviter_name: session.user.name || 'Admin',
      invited_role_label: 'Member',
      invitation_url: `${baseUrl}/invite/accept?token=demo`,
      invitation_expiry_datetime: 'in 7 days',
    };

    const result = await sendTransactionalEmailEvent({
      templateId: templateId as ClosecraftTemplateId | DSSTemplateId,
      recipientEmail: cleanEmail,
      recipientName: session.user.name || 'Test User',
      data: testData,
      deduplicationKey: `test-${templateId}-${cleanEmail}-${Date.now()}`,
      sourceEvent: 'ADMIN_TEST_DISPATCH',
    });

    return NextResponse.json(result);
  } catch (err: any) {
    logApiError('[Admin Email Test Error]', err);
    return NextResponse.json({ error: safePublicError(err, 'Failed to dispatch test email', 500) }, { status: 500 });
  }
}
