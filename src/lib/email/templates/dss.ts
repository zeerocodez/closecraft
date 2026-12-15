import {
  RenderedEmail,
  DSS01Data,
  DSS02Data,
  DSS03Data,
  DSS04Data,
  DSS05Data,
  DSS06Data,
  DSS07Data,
  DSS08Data,
  DSS09Data,
  DSS10Data,
  DSS11Data,
  DSS12Data,
  DSS13Data,
  DSS14Data,
  DSS15Data,
  DSS16Data,
  DSS17Data,
  DSS18Data,
  DSS19Data,
  DSS20Data,
  DSS21Data,
  DSS22Data,
  DSS23Data,
  DSS24Data,
  DSS25Data,
  DSS26Data,
  DSS27Data,
  DSS28Data,
  DSS29Data,
  DSS30Data,
  DSS31Data,
  DSS32Data,
  DSS33Data,
  DSS34Data,
  DSS35Data,
  DSS36Data,
  DSS37Data,
  DSS38Data,
} from '../types';
import { wrapEmailHtml, escapeHtml, EMAIL_CONFIG } from '../base-layout';

function fallbackName(name?: string) {
  return name && name.trim() ? name.trim() : 'there';
}

function fallbackSupport(url?: string) {
  return url || EMAIL_CONFIG.dss.supportUrl;
}

export function renderDSS01(data: DSS01Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const subject = 'We’ve received your DSS application';
  const preheader = 'Here’s what happens next.';

  const reviewBlockHtml =
    data.review_required !== false
      ? '<p style="margin: 0 0 16px 0;">Our team will review your application. We’ll email you when there’s an update. This message does not confirm a place or payment.</p>'
      : '<p style="margin: 0 0 16px 0;">You can view your application and the available enrolment steps below.</p>';

  const reviewBlockText =
    data.review_required !== false
      ? 'Our team will review your application. We’ll email you when there’s an update. This message does not confirm a place or payment.'
      : 'You can view your application and the available enrolment steps below.';

  const contentHtml = `
    <p style="margin: 0 0 16px 0;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin: 0 0 16px 0;">Thanks for applying to <strong>${escapeHtml(data.programme_name)}</strong>.</p>
    <p style="margin: 0 0 16px 0;">We’ve received your application for <strong>${escapeHtml(data.cohort_name)}</strong>.</p>
    ${reviewBlockHtml}
    <p style="margin: 20px 0 12px 0; font-size: 13px; color: #64748B;">
      Your application reference is <strong>${escapeHtml(data.application_reference)}</strong>.
    </p>
  `;

  const html = wrapEmailHtml({
    context: 'DSS',
    subject,
    preheader,
    contentHtml,
    buttonText: 'View My Application',
    buttonUrl: data.application_url,
  });

  const text = `Hi ${firstName},

Thanks for applying to ${data.programme_name}.
We’ve received your application for ${data.cohort_name}.

${reviewBlockText}

View My Application: ${data.application_url}

Your application reference is ${data.application_reference}.

DSS by Closecraft
${EMAIL_CONFIG.dss.brandName} · ${EMAIL_CONFIG.dss.legalEntityName}`;

  return { templateId: 'DSS-01', context: 'DSS', subject, preheader, html, text };
}

export function renderDSS02(data: DSS02Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const subject = 'Your DSS application has been accepted';
  const preheader = 'Review your programme details and complete enrolment.';
  const supportUrl = fallbackSupport(data.support_url);

  const windowHtml = data.offer_expiry_datetime
    ? `<p style="margin: 0 0 16px 0; font-size: 13px; color: #64748B;">Your payment window ends on ${escapeHtml(data.offer_expiry_datetime)}.</p>`
    : '';

  const windowText = data.offer_expiry_datetime
    ? `Your payment window ends on ${data.offer_expiry_datetime}.\n\n`
    : '';

  const contentHtml = `
    <p style="margin: 0 0 16px 0;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin: 0 0 16px 0;">
      Your application for <strong>${escapeHtml(data.programme_name)}</strong>, <strong>${escapeHtml(data.cohort_name)}</strong>, has been accepted.
    </p>
    <p style="margin: 0 0 16px 0;">
      Review the programme details and your current fee, then complete payment to confirm enrolment under the cohort’s terms.
    </p>
    ${windowHtml}
    <p style="margin: 20px 0 12px 0; font-size: 13px; color: #64748B;">
      If you have questions before paying, visit <a href="${supportUrl}" style="color: #0066FF;">${supportUrl}</a>.
    </p>
  `;

  const html = wrapEmailHtml({
    context: 'DSS',
    subject,
    preheader,
    contentHtml,
    buttonText: 'Review My Offer',
    buttonUrl: data.offer_url,
  });

  const text = `Hi ${firstName},

Your application for ${data.programme_name}, ${data.cohort_name}, has been accepted.

Review the programme details and your current fee, then complete payment to confirm enrolment under the cohort’s terms.

Review My Offer: ${data.offer_url}

${windowText}If you have questions before paying, visit ${supportUrl}.

DSS by Closecraft
${EMAIL_CONFIG.dss.brandName} · ${EMAIL_CONFIG.dss.legalEntityName}`;

  return { templateId: 'DSS-02', context: 'DSS', subject, preheader, html, text };
}

export function renderDSS03(data: DSS03Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const subject = `DSS payment received — ${data.order_reference}`;
  const preheader = 'Your payment details are inside.';
  const supportUrl = fallbackSupport(data.support_url);

  const discountHtml = data.discount_amount
    ? `<tr><td><strong>Founding price / starter credit:</strong></td><td style="color: #00A86B;">−${escapeHtml(data.discount_amount)}</td></tr>`
    : '';
  const discountText = data.discount_amount
    ? `Founding price / starter credit: −${data.discount_amount}\n`
    : '';

  const taxFeeHtml =
    data.tax_or_fee_label && data.tax_or_fee_amount
      ? `<tr><td><strong>${escapeHtml(data.tax_or_fee_label)}:</strong></td><td>${escapeHtml(data.tax_or_fee_amount)}</td></tr>`
      : '';
  const taxFeeText =
    data.tax_or_fee_label && data.tax_or_fee_amount
      ? `${data.tax_or_fee_label}: ${data.tax_or_fee_amount}\n`
      : '';

  const accessStatusHtml =
    data.access_status === 'ACTIVE'
      ? '<p style="margin: 16px 0 0 0; color: #0F172A;"><strong>Your enrolment is confirmed. Your programme access details are available below.</strong></p>'
      : '<p style="margin: 16px 0 0 0; color: #0F172A;"><strong>Your payment is confirmed. We’re preparing your programme access and will email you when it’s ready.</strong></p>';

  const accessStatusText =
    data.access_status === 'ACTIVE'
      ? 'Your enrolment is confirmed. Your programme access details are available below.'
      : 'Your payment is confirmed. We’re preparing your programme access and will email you when it’s ready.';

  const contentHtml = `
    <p style="margin: 0 0 16px 0;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin: 0 0 16px 0;">
      We’ve received your payment for <strong>${escapeHtml(data.programme_name)}</strong>, <strong>${escapeHtml(data.cohort_name)}</strong>.
    </p>

    <div style="background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; padding: 16px; margin: 20px 0;">
      <h3 style="margin: 0 0 12px 0; font-size: 14px; color: #0F172A;">Your receipt</h3>
      <table role="presentation" width="100%" border="0" cellpadding="4" cellspacing="0" style="font-size: 13px; color: #334155;">
        <tr><td width="48%"><strong>Programme fee:</strong></td><td>${escapeHtml(data.original_fee)}</td></tr>
        ${discountHtml}
        ${taxFeeHtml}
        <tr style="border-top: 1px solid #E2E8F0;"><td style="padding-top: 6px;"><strong>Amount paid:</strong></td><td style="padding-top: 6px;"><strong>${escapeHtml(data.amount_paid)}</strong></td></tr>
        <tr><td><strong>Payment reference:</strong></td><td>${escapeHtml(data.payment_reference)}</td></tr>
        <tr><td><strong>Order reference:</strong></td><td>${escapeHtml(data.order_reference)}</td></tr>
      </table>
      ${accessStatusHtml}
    </div>

    <p style="margin: 20px 0 12px 0; font-size: 13px; color: #64748B;">
      Need help? Visit <a href="${supportUrl}" style="color: #0066FF;">${supportUrl}</a> and include your order reference.
    </p>
  `;

  const html = wrapEmailHtml({
    context: 'DSS',
    subject,
    preheader,
    contentHtml,
    buttonText: 'View My Receipt',
    buttonUrl: data.receipt_url,
  });

  const text = `Hi ${firstName},

We’ve received your payment for ${data.programme_name}, ${data.cohort_name}.

Your receipt
Programme fee: ${data.original_fee}
${discountText}${taxFeeText}Amount paid: ${data.amount_paid}
Payment reference: ${data.payment_reference}
Order reference: ${data.order_reference}

${accessStatusText}

View My Receipt: ${data.receipt_url}

Need help? Visit ${supportUrl} and include your order reference.

DSS by Closecraft
${EMAIL_CONFIG.dss.brandName} · ${EMAIL_CONFIG.dss.legalEntityName}`;

  return { templateId: 'DSS-03', context: 'DSS', subject, preheader, html, text };
}

export function renderDSS04(data: DSS04Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const subject = `You’re enrolled in ${data.programme_name}`;
  const preheader = 'Your DSS dashboard is ready.';

  const startHtml = data.start_datetime
    ? `<p style="margin: 0 0 12px 0;"><strong>Programme starts:</strong> ${escapeHtml(data.start_datetime)}.</p>`
    : '<p style="margin: 0 0 12px 0;">We’ll email you when the cohort schedule is confirmed.</p>';

  const startText = data.start_datetime
    ? `Programme starts: ${data.start_datetime}.\n`
    : 'We’ll email you when the cohort schedule is confirmed.\n';

  const scheduleNoteHtml = data.has_live_schedule
    ? '<p style="margin: 0 0 16px 0; font-size: 13px; color: #64748B;">You’ll find the live-session schedule and joining instructions in your dashboard.</p>'
    : '';

  const scheduleNoteText = data.has_live_schedule
    ? 'You’ll find the live-session schedule and joining instructions in your dashboard.\n\n'
    : '';

  const contentHtml = `
    <p style="margin: 0 0 16px 0;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin: 0 0 16px 0;">
      Your enrolment in <strong>${escapeHtml(data.programme_name)}</strong>, <strong>${escapeHtml(data.cohort_name)}</strong>, is confirmed.
    </p>
    <p style="margin: 0 0 16px 0;">
      Your learner dashboard is ready. Sign in with your Closecraft account to view the available programme materials and instructions.
    </p>
    ${startHtml}
    ${scheduleNoteHtml}
  `;

  const html = wrapEmailHtml({
    context: 'DSS',
    subject,
    preheader,
    contentHtml,
    buttonText: 'Open My DSS Dashboard',
    buttonUrl: data.dashboard_url,
  });

  const text = `Hi ${firstName},

Your enrolment in ${data.programme_name}, ${data.cohort_name}, is confirmed.

Your learner dashboard is ready. Sign in with your Closecraft account to view the available programme materials and instructions.

Open My DSS Dashboard: ${data.dashboard_url}

${startText}${scheduleNoteText}DSS by Closecraft
${EMAIL_CONFIG.dss.brandName} · ${EMAIL_CONFIG.dss.legalEntityName}`;

  return { templateId: 'DSS-04', context: 'DSS', subject, preheader, html, text };
}

export function renderDSS05(data: DSS05Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const subject = `Your DSS cohort schedule ${data.schedule_action_label}`;
  const preheader = `Check the latest dates for ${data.cohort_name}.`;

  const updatedBlockHtml =
    data.schedule_action_label === 'updated' && data.changed_session_title
      ? `<div style="background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; padding: 14px; margin: 16px 0; font-size: 13px; color: #334155;">
          <strong>Changed session:</strong> ${escapeHtml(data.changed_session_title)}<br>
          <strong>Previous time:</strong> ${escapeHtml(data.previous_datetime || 'N/A')}<br>
          <strong>New time:</strong> ${escapeHtml(data.new_datetime || 'N/A')}
        </div>`
      : '';

  const updatedBlockText =
    data.schedule_action_label === 'updated' && data.changed_session_title
      ? `Changed session: ${data.changed_session_title}. Previous time: ${data.previous_datetime || 'N/A'}. New time: ${data.new_datetime || 'N/A'}.\n\n`
      : '';

  const contentHtml = `
    <p style="margin: 0 0 16px 0;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin: 0 0 16px 0;">
      The schedule for <strong>${escapeHtml(data.cohort_name)}</strong> has been <strong>${escapeHtml(data.schedule_action_label)}</strong>.
    </p>
    ${updatedBlockHtml}
    <p style="margin: 0 0 16px 0;">
      You can view the current workshop dates, times and joining instructions in your dashboard.
    </p>
    <p style="margin: 20px 0 12px 0; font-size: 13px; color: #64748B;">
      All times in this email use ${escapeHtml(data.display_timezone)}.
    </p>
  `;

  const html = wrapEmailHtml({
    context: 'DSS',
    subject,
    preheader,
    contentHtml,
    buttonText: 'View My Schedule',
    buttonUrl: data.schedule_url,
  });

  const text = `Hi ${firstName},

The schedule for ${data.cohort_name} has been ${data.schedule_action_label}.

${updatedBlockText}You can view the current workshop dates, times and joining instructions in your dashboard.

View My Schedule: ${data.schedule_url}

All times in this email use ${data.display_timezone}.

DSS by Closecraft
${EMAIL_CONFIG.dss.brandName} · ${EMAIL_CONFIG.dss.legalEntityName}`;

  return { templateId: 'DSS-05', context: 'DSS', subject, preheader, html, text };
}

export function renderDSS06(data: DSS06Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const subject = `DSS session reminder: ${data.session_title}`;
  const preheader = `Your workshop starts on ${data.session_datetime}.`;

  const prepNoteHtml = data.approved_preparation_note
    ? `<p style="margin: 16px 0 0 0; font-size: 13px; color: #0F172A;"><strong>Before the workshop:</strong> ${escapeHtml(data.approved_preparation_note)}</p>`
    : '';

  const prepNoteText = data.approved_preparation_note
    ? `Before the workshop: ${data.approved_preparation_note}\n\n`
    : '';

  const contentHtml = `
    <p style="margin: 0 0 16px 0;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin: 0 0 16px 0;">Your next DSS workshop is <strong>${escapeHtml(data.session_title)}</strong>.</p>
    <p style="margin: 0 0 8px 0;"><strong>When:</strong> ${escapeHtml(data.session_datetime)}</p>
    <p style="margin: 0 0 16px 0;"><strong>Programme:</strong> ${escapeHtml(data.programme_name)}</p>
    <p style="margin: 0 0 16px 0;">
      Open your dashboard for the joining link and any preparation instructions.
    </p>
    ${prepNoteHtml}
  `;

  const html = wrapEmailHtml({
    context: 'DSS',
    subject,
    preheader,
    contentHtml,
    buttonText: 'View Session Details',
    buttonUrl: data.session_url,
  });

  const text = `Hi ${firstName},

Your next DSS workshop is ${data.session_title}.
When: ${data.session_datetime}
Programme: ${data.programme_name}

Open your dashboard for the joining link and any preparation instructions.

View Session Details: ${data.session_url}

${prepNoteText}DSS by Closecraft
${EMAIL_CONFIG.dss.brandName} · ${EMAIL_CONFIG.dss.legalEntityName}`;

  return { templateId: 'DSS-06', context: 'DSS', subject, preheader, html, text };
}

export function renderDSS07(data: DSS07Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const subject = 'Your DSS feedback is ready';
  const preheader = `Review feedback for ${data.assignment_title}.`;

  const revisionHtml = data.revision_due_datetime
    ? `<p style="margin: 16px 0 0 0; font-size: 13px; color: #64748B;">Please submit your revision by ${escapeHtml(data.revision_due_datetime)}.</p>`
    : '';

  const revisionText = data.revision_due_datetime
    ? `Please submit your revision by ${data.revision_due_datetime}.\n\n`
    : '';

  const contentHtml = `
    <p style="margin: 0 0 16px 0;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin: 0 0 16px 0;">Feedback is ready for <strong>${escapeHtml(data.assignment_title)}</strong>.</p>
    <p style="margin: 0 0 16px 0;">
      Open your submission to review the assessment and any recommended next steps.
    </p>
    ${revisionHtml}
  `;

  const html = wrapEmailHtml({
    context: 'DSS',
    subject,
    preheader,
    contentHtml,
    buttonText: 'View My Feedback',
    buttonUrl: data.feedback_url,
  });

  const text = `Hi ${firstName},

Feedback is ready for ${data.assignment_title}.

Open your submission to review the assessment and any recommended next steps.

View My Feedback: ${data.feedback_url}

${revisionText}DSS by Closecraft
${EMAIL_CONFIG.dss.brandName} · ${EMAIL_CONFIG.dss.legalEntityName}`;

  return { templateId: 'DSS-07', context: 'DSS', subject, preheader, html, text };
}

export function renderDSS08(data: DSS08Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const subject = 'Action needed on your DSS completion review';
  const preheader = 'Check the items to complete before your final decision.';

  const revisionHtml = data.revision_due_datetime
    ? `<p style="margin: 0 0 16px 0; font-size: 13px; color: #64748B;">Submit the requested updates by ${escapeHtml(data.revision_due_datetime)}.</p>`
    : '';

  const revisionText = data.revision_due_datetime
    ? `Submit the requested updates by ${data.revision_due_datetime}.\n\n`
    : '';

  const contentHtml = `
    <p style="margin: 0 0 16px 0;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin: 0 0 16px 0;">
      Your completion review for <strong>${escapeHtml(data.programme_name)}</strong> needs a little more work.
    </p>
    <p style="margin: 0 0 16px 0;">
      Open your review to see the required corrections or missing submissions.
    </p>
    ${revisionHtml}
    <p style="margin: 20px 0 12px 0; font-size: 13px; color: #64748B;">
      Your review will be updated after the required work has been assessed.
    </p>
  `;

  const html = wrapEmailHtml({
    context: 'DSS',
    subject,
    preheader,
    contentHtml,
    buttonText: 'View Required Actions',
    buttonUrl: data.completion_review_url,
  });

  const text = `Hi ${firstName},

Your completion review for ${data.programme_name} needs a little more work.

Open your review to see the required corrections or missing submissions.

View Required Actions: ${data.completion_review_url}

${revisionText}Your review will be updated after the required work has been assessed.

DSS by Closecraft
${EMAIL_CONFIG.dss.brandName} · ${EMAIL_CONFIG.dss.legalEntityName}`;

  return { templateId: 'DSS-08', context: 'DSS', subject, preheader, html, text };
}

export function renderDSS09(data: DSS09Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const subject = 'Your DSS Certificate of Completion is ready';
  const preheader = 'View your certificate and completed programme record.';

  const contentHtml = `
    <p style="margin: 0 0 16px 0;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin: 0 0 16px 0;">Congratulations on completing <strong>${escapeHtml(data.programme_name)}</strong>.</p>
    <p style="margin: 0 0 16px 0;">
      Your completion has been confirmed, and your Certificate of Completion is ready.
    </p>
    <p style="margin: 20px 0 12px 0; font-size: 13px; color: #64748B;">
      You can also review your submitted work and completion record in your DSS dashboard.
    </p>
    <p style="margin: 0; font-size: 14px; color: #1E293B;">
      Thank you for the work you put into the programme.
    </p>
  `;

  const html = wrapEmailHtml({
    context: 'DSS',
    subject,
    preheader,
    contentHtml,
    buttonText: 'View My Certificate',
    buttonUrl: data.certificate_url,
  });

  const text = `Hi ${firstName},

Congratulations on completing ${data.programme_name}.

Your completion has been confirmed, and your Certificate of Completion is ready.

View My Certificate: ${data.certificate_url}

You can also review your submitted work and completion record in your DSS dashboard.

Thank you for the work you put into the programme.

DSS by Closecraft
${EMAIL_CONFIG.dss.brandName} · ${EMAIL_CONFIG.dss.legalEntityName}`;

  return { templateId: 'DSS-09', context: 'DSS', subject, preheader, html, text };
}

export function renderDSS10(data: DSS10Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const subject = 'Your DSS payment wasn’t completed';
  const preheader = 'Check your payment status before trying again.';
  const supportUrl = fallbackSupport(data.support_url);

  const contentHtml = `
    <p style="margin: 0 0 16px 0;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin: 0 0 16px 0;">
      Your payment for <strong>${escapeHtml(data.programme_name)}</strong> wasn’t completed.
    </p>
    <p style="margin: 0 0 16px 0;">
      Please review the order status and current total before trying again.
    </p>
    <p style="margin: 20px 0 12px 0; font-size: 13px; color: #64748B;">
      If your bank shows a debit, check the order status or contact <a href="${supportUrl}" style="color: #0066FF;">${supportUrl}</a> with reference <strong>${escapeHtml(data.order_reference)}</strong> before making another payment.
    </p>
  `;

  const html = wrapEmailHtml({
    context: 'DSS',
    subject,
    preheader,
    contentHtml,
    buttonText: 'Review My Payment',
    buttonUrl: data.order_url,
  });

  const text = `Hi ${firstName},

Your payment for ${data.programme_name} wasn’t completed.

Please review the order status and current total before trying again.

Review My Payment: ${data.order_url}

If your bank shows a debit, check the order status or contact ${supportUrl} with reference ${data.order_reference} before making another payment.

DSS by Closecraft
${EMAIL_CONFIG.dss.brandName} · ${EMAIL_CONFIG.dss.legalEntityName}`;

  return { templateId: 'DSS-10', context: 'DSS', subject, preheader, html, text };
}

export function renderDSS11(data: DSS11Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const subject = 'Your DSS refund has been processed';
  const preheader = `Review the refund details for ${data.order_reference}.`;
  const supportUrl = fallbackSupport(data.support_url);

  const accessChangeHtml = data.approved_access_change_message
    ? `<p style="margin: 0 0 16px 0; font-size: 13px; color: #64748B;">${escapeHtml(data.approved_access_change_message)}</p>`
    : '';

  const accessChangeText = data.approved_access_change_message
    ? `${data.approved_access_change_message}\n\n`
    : '';

  const contentHtml = `
    <p style="margin: 0 0 16px 0;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin: 0 0 16px 0;">
      A refund of <strong>${escapeHtml(data.refund_amount)}</strong> has been processed for <strong>${escapeHtml(data.programme_name)}</strong>.
    </p>

    <div style="background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; padding: 16px; margin: 20px 0;">
      <h3 style="margin: 0 0 12px 0; font-size: 14px; color: #0F172A;">Refund details</h3>
      <table role="presentation" width="100%" border="0" cellpadding="4" cellspacing="0" style="font-size: 13px; color: #334155;">
        <tr><td width="48%"><strong>Order reference:</strong></td><td>${escapeHtml(data.order_reference)}</td></tr>
        <tr><td><strong>Refund reference:</strong></td><td>${escapeHtml(data.refund_reference)}</td></tr>
        <tr><td><strong>Refund amount:</strong></td><td>${escapeHtml(data.refund_amount)}</td></tr>
        <tr><td><strong>Processed on:</strong></td><td>${escapeHtml(data.refund_processed_datetime)}</td></tr>
      </table>
    </div>

    <p style="margin: 0 0 16px 0; font-size: 13px; color: #64748B;">
      Your bank or payment provider determines when the funds appear in your account.
    </p>
    ${accessChangeHtml}
    <p style="margin: 20px 0 12px 0; font-size: 13px; color: #64748B;">
      For questions, visit <a href="${supportUrl}" style="color: #0066FF;">${supportUrl}</a>.
    </p>
  `;

  const html = wrapEmailHtml({
    context: 'DSS',
    subject,
    preheader,
    contentHtml,
    buttonText: 'View Refund Details',
    buttonUrl: data.refund_details_url,
  });

  const text = `Hi ${firstName},

A refund of ${data.refund_amount} has been processed for ${data.programme_name}.

Refund details
Order reference: ${data.order_reference}
Refund reference: ${data.refund_reference}
Refund amount: ${data.refund_amount}
Processed on: ${data.refund_processed_datetime}

Your bank or payment provider determines when the funds appear in your account.

View Refund Details: ${data.refund_details_url}

${accessChangeText}For questions, visit ${supportUrl}.

DSS by Closecraft
${EMAIL_CONFIG.dss.brandName} · ${EMAIL_CONFIG.dss.legalEntityName}`;

  return { templateId: 'DSS-11', context: 'DSS', subject, preheader, html, text };
}


function simpleDssEmail(templateId: string, subject: string, preheader: string, lines: string[], buttonText: string, buttonUrl: string, extraHtml = ''): RenderedEmail {
  const contentHtml = lines.map((l) => `<p style="margin: 0 0 16px 0;">${l}</p>`).join('') + extraHtml;
  const html = wrapEmailHtml({ context: 'DSS', subject, preheader, contentHtml, buttonText, buttonUrl });
  const text = lines.map((l) => l.replace(/<[^>]+>/g, '')).join('\n\n') + `\n\n${buttonText}: ${buttonUrl}\n\nDSS by Closecraft\n${EMAIL_CONFIG.dss.brandName} · ${EMAIL_CONFIG.dss.legalEntityName}`;
  return { templateId: templateId as any, context: 'DSS', subject, preheader, html, text };
}

export function renderDSS12(data: DSS12Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  return simpleDssEmail('DSS-12', 'Welcome to DSS — set your password and start Lesson 1',
    'Your place is ready. One step left.',
    [`Hi ${escapeHtml(firstName)},`,
     `Payment received — you are enrolled in <strong>${escapeHtml(data.programme_name)}</strong>. Your student account is ready; it just needs your password.`,
     `<strong>Pay → check your email → set password → start Lesson 1.</strong> You are on step 3.`,
     `This link works once and expires in 7 days. If it expires, contact us and we will send a fresh one. Never share it — it is the key to your account.`],
    'Set My Password', data.claim_url);
}

export function renderDSS13(data: DSS13Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const podLine = data.pod_name ? `Your study pod is <strong>${escapeHtml(data.pod_name)}</strong> — a small group of classmates learning alongside you.` : 'Your study pod will be confirmed in your dashboard.';
  const coachLine = data.coach_name ? `Your coach is <strong>${escapeHtml(data.coach_name)}</strong>. Expect feedback on your practice chats within 24 hours.` : 'Your coach will be confirmed in your dashboard. Expect feedback on your practice chats within 24 hours.';
  return simpleDssEmail('DSS-13', 'Your DSS cohort and pod are set',
    'Meet your classmates and your coach.',
    [`Hi ${escapeHtml(firstName)},`,
     `You are placed in <strong>${escapeHtml(data.cohort_name)}</strong> for ${escapeHtml(data.programme_name)}.`,
     podLine, coachLine,
     `Each weekend your cohort meets live online with faculty — bring your questions. Your dashboard always shows your next step.`],
    'Open My Dashboard', data.dashboard_url);
}

export function renderDSS14(data: DSS14Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const next = data.next_lesson_title ? `Your next lesson is <strong>${escapeHtml(data.next_lesson_title)}</strong> — about 15 focused minutes.` : 'One short lesson today keeps you on track.';
  return simpleDssEmail('DSS-14', 'Your next DSS lesson is waiting',
    'Fifteen minutes today keeps the streak of progress alive.',
    [`Hi ${escapeHtml(firstName)},`, `No pressure and no falling behind for good — every professional was once exactly where you are.`,
     next, `Pick it up where you stopped; your progress is saved.`],
    'Continue Where I Stopped', data.dashboard_url,
    `<p style="margin: 20px 0 12px 0; font-size: 13px; color: #64748B;">Don't want these nudges? <a href="${data.unsubscribe_url}" style="color: #0066FF;">Turn them off</a>. Receipts and account emails still arrive.</p>`);
}

export function renderDSS15(data: DSS15Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  return simpleDssEmail('DSS-15', 'Your next DSS instalment',
    'A friendly reminder about your balance.',
    [`Hi ${escapeHtml(firstName)},`,
     `Your ${escapeHtml(data.programme_name)} balance of <strong>${escapeHtml(data.balance_amount)}</strong> is coming due. Paying on time keeps your place, pod and coach feedback running without interruption.`,
     `If money is tight this month, talk to us before the due date — we would rather agree a plan than lose a student who is progressing.`],
    'Pay My Balance', data.pay_url);
}

export function renderDSS16(data: DSS16Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const role = data.role_title ? ` for <strong>${escapeHtml(data.role_title)}</strong>` : '';
  return simpleDssEmail('DSS-16', 'You have a DSS work placement match',
    'An employer wants to meet you.',
    [`Hi ${escapeHtml(firstName)},`,
     `Your certification earned this: <strong>${escapeHtml(data.employer_name)}</strong> has a placement match for you${role}.`,
     `Open your placement page for the details and next step. The employer pays you directly for live work — DSS never touches your pay.`],
    'See My Placement', data.placement_url);
}

/* ------------------------------------------------------------------ */
/* Follow-up sequence (DSS-17..21, 11 Dec 2026): every new enquiry /  */
/* signup is followed up until they enrol, opt out, or the sequence   */
/* ends. One CTA per email, honest figures only, unsubscribe on all.  */
/* ------------------------------------------------------------------ */

function followupFooter(data: { unsubscribe_url: string }): string {
  return `<p style="margin: 20px 0 12px 0; font-size: 13px; color: #64748B;">You are getting this because you asked about Digital Sales School. Not interested? <a href="${data.unsubscribe_url}" style="color: #0066FF;">Stop these emails</a> — no hard feelings.</p>`;
}

export function renderDSS17(data: DSS17Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const route = data.route_name ? ` about <strong>${escapeHtml(data.route_name)}</strong>` : '';
  return simpleDssEmail('DSS-17', 'We received your DSS enquiry — here is your next step',
    'One clear step, then we walk with you.',
    [`Hi ${escapeHtml(firstName)},`,
     `Thank you for asking${route}. Your enquiry is with our admissions team — a real person will review it, not just a machine.`,
     `<strong>What happens next:</strong> we check fit and readiness, then email you the enrolment steps for the January 2027 cohort. No payment is due until you decide to enrol.`,
     `While you wait, see exactly what you would learn and what it costs — prices are published, nothing hidden.`],
    'See Programmes & Prices', data.cta_url, followupFooter(data));
}

export function renderDSS18(data: DSS18Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  return simpleDssEmail('DSS-18', 'What DSS actually teaches you (and how you prove it)',
    'Taught first. Then guided practice. Then scored.',
    [`Hi ${escapeHtml(firstName)},`,
     `Most courses send you videos and wish you luck. DSS works differently: <strong>we teach you first</strong>, then you practise with guidance, then you are scored against a published standard — 12 out of 16 to certify. Nobody throws you at an exam you were never taught for.`,
     `Your practice partners are AI buyers who push back like real prospects — price questions, "send me details", silence. You make your mistakes with them, not with a real employer's customers. A coach reviews your practice and replies within 24 hours.`,
     `What do remote setters typically earn once ramped? Advertised ranges in December 2026 run about <strong>$800–$1,800 a month</strong> for setters, and closers commonly earn <strong>10–15% of cash collected</strong>. That is what employers advertise, not a promise — your result depends on your skill and effort, which is exactly what we train.`,
     `Africa is not disadvantaged. With real skill and proof of work, you compete for the same remote roles as anybody, anywhere.`],
    'Start With the Free Masterclass', data.cta_url, followupFooter(data));
}

export function renderDSS19(data: DSS19Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const readiness = data.readiness_label
    ? `Your readiness check said: <strong>${escapeHtml(data.readiness_label)}</strong> — we place you with support that matches, in a small pod of classmates with a coach.`
    : `No experience? That is who DSS is built for. A short readiness check matches you with the right support, a small pod of classmates, and a coach.`;
  return simpleDssEmail('DSS-19', 'The honest answers: price, time, and "I have no experience"',
    'No hidden fees. No pressure. Just the numbers.',
    [`Hi ${escapeHtml(firstName)},`,
     `<strong>Price:</strong> start small with the ₦20,000 Starter programme — every naira of it is credited toward the Sprint or Flagship when you continue. The 4-week Career Sprint is ₦100,000, payable in 2 instalments of ₦50,000, with a 30-day money-back guarantee. The January founding bundle is ₦130,000.`,
     `<strong>Time:</strong> the Sprint runs 4 weeks, lessons are phone-friendly and short, and each weekend your cohort meets live online with faculty to ask questions and bond. About a few focused hours a day keeps you on track.`,
     `<strong>Experience:</strong> ${readiness}`,
     `If money is the only thing holding you back, start with the Starter. It counts toward the full programme — you lose nothing by starting.`],
    'Start With the ₦20,000 Starter', data.cta_url, followupFooter(data));
}

export function renderDSS20(data: DSS20Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const seats = data.seats_line ? `<strong>${escapeHtml(data.seats_line)}</strong>` : `The January cohort is capped at 45 students so every pod stays small and every student gets coach feedback.`;
  const deadline = data.deadline_line ? ` ${escapeHtml(data.deadline_line)}` : '';
  return simpleDssEmail('DSS-20', 'January cohort: small pods, real placement pipeline',
    'Capped at 45 so nobody gets lost.',
    [`Hi ${escapeHtml(firstName)},`,
     `${seats}${deadline} When it fills, enrolment closes — that is a real cap, not a countdown trick.`,
     `After certification, Stage 5 puts you in front of real employer work through our placement pipeline. We do not guarantee anyone a job — anybody who does is selling you a story. What we guarantee is the standard: published rubric, assessed practice, verifiable certificate, and outcomes we publish with real numbers.`,
     `Employers do not hire certificates. They hire proof. DSS is built to give you proof.`],
    'Claim My January Place', data.cta_url, followupFooter(data));
}

export function renderDSS21(data: DSS21Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const wa = data.whatsapp_url
    ? ` Prefer to talk it through? <a href="${data.whatsapp_url}" style="color: #0066FF;">Message us on WhatsApp</a> — a human replies.`
    : ` Prefer to talk it through? Just reply to this email — a human replies.`;
  return simpleDssEmail('DSS-21', 'Last note from us — the door stays open',
    'No pressure. One honest question.',
    [`Hi ${escapeHtml(firstName)},`,
     `This is our last follow-up, so one honest question: what is holding you back — money, time, or not being sure sales is for you? Reply and tell us. If DSS is not right for you, we will say so plainly.`,
     `If it is money, the ₦20,000 Starter is fully credited toward the Sprint. If it is time, the Sprint is 4 weeks on your phone. If it is doubt, the free masterclass shows you the work before you pay anything.${wa}`,
     `You asked because you want a fighting chance against unemployment. That chance is built, lesson by lesson, rep by rep. We would be proud to build it with you.`],
    'Take the Next Step', data.cta_url, followupFooter(data));
}


/* ---- First-cohort 50% scholarship drive (11 Dec 2026) ----
 * Every template shows full tuition AND scholarship price AND
 * amount saved (price_line) — never the discounted price alone.
 * No income or job guarantees anywhere. */
const scholarshipFooter = (data: DSS22Data) =>
  `<p style="margin: 20px 0 12px 0; font-size: 13px; color: #64748B;">Scholarship is awarded on application, readiness and acceptance — applying is free. No school can guarantee you a job or income; what we guarantee is training, scored practice and a published standard. Don't want these emails? <a href="${data.unsubscribe_url}" style="color: #0066FF;">Turn them off</a>.</p>`;

export function renderDSS22(data: DSS22Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  return simpleDssEmail('DSS-22', 'First cohort: 50% scholarship now open at Digital Sales School',
    'Full tuition, scholarship price and what you save — in the open.',
    [`Hi ${escapeHtml(firstName)},`,
     `We are leading our first cohort with a <strong>50% scholarship</strong> — because talented young Nigerians deserve a fighting chance to compete for remote sales roles anywhere in the world, and price should not be the wall.`,
     `<strong>${escapeHtml(data.price_line)}</strong>`,
     `That is the Career Sprint: 4 weeks, 12 live workshops, practice against AI buyers, scored against a published standard (pass mark 12 of 16), a verifiable certificate, a coach, a study pod, and a live weekend class with faculty. Instalments split the scholarship price too, and the 30-day money-back guarantee still covers you.`,
     escapeHtml(data.seats_line),
     `<strong>How it works:</strong> apply free → short readiness check → acceptance with scholarship → pay your half (in full or instalments) → start Lesson 1.`],
    'Apply for the Scholarship', data.apply_url, scholarshipFooter(data));
}

export function renderDSS23(data: DSS23Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  return simpleDssEmail('DSS-23', 'What you actually learn at DSS — and what employers check',
    'Taught, practised, scored, certified. Proof, not promises.',
    [`Hi ${escapeHtml(firstName)},`,
     `Every remote sales job wants experience. DSS gives you the experience first: you are <strong>taught</strong> each skill in plain language, you <strong>practise</strong> it against AI buyers who push back like real prospects, then you are <strong>scored</strong> against a published 8-criterion rubric. Pass at 12 of 16 and your certificate is verifiable — employers can check it, and see assessed work, not just a PDF.`,
     `Remote setters who ramp up typically earn around $800–$1,800 a month in advertised international roles (December 2026 ranges, not a promise), and closers commonly earn 10–15% of cash collected. We publish our completion and placement outcomes — receipts, not hype.`,
     `<strong>${escapeHtml(data.price_line)}</strong>`,
     escapeHtml(data.seats_line)],
    'Apply for the Scholarship', data.apply_url, scholarshipFooter(data));
}

export function renderDSS24(data: DSS24Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  return simpleDssEmail('DSS-24', 'No experience? Tight budget? Read this before you rule yourself out',
    'Beginners are who DSS was built for.',
    [`Hi ${escapeHtml(firstName)},`,
     `<strong>"I have never sold anything."</strong> Most of our students haven't. Every sales word is explained, lessons are short and phone-friendly, your pod studies with you, and your coach gives feedback within 24 hours.`,
     `<strong>"Money is tight."</strong> That is exactly what the scholarship is for. <strong>${escapeHtml(data.price_line)}</strong> Instalments split your half further, and the Sprint carries a 30-day money-back guarantee.`,
     `<strong>"I am not sure I am ready."</strong> The free readiness check tells you honestly — ready, ready with support, or not yet with exactly what to fix. It never rejects you by itself.`,
     escapeHtml(data.seats_line)],
    'Apply for the Scholarship', data.apply_url, scholarshipFooter(data));
}

export function renderDSS25(data: DSS25Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  return simpleDssEmail('DSS-25', 'Scholarship seats for the first DSS cohort — where things stand',
    'Real seats, real count. No fake countdowns.',
    [`Hi ${escapeHtml(firstName)},`,
     escapeHtml(data.seats_line),
     `<strong>${escapeHtml(data.price_line)}</strong>`,
     `Africa is not disadvantaged — but opportunity rewards the prepared. If remote sales is your next step, apply free today: readiness check, acceptance, scholarship, then Lesson 1. If the timing is wrong, the free masterclass is still open and the next cohort will come.`,
     `Questions? Reply to this email or visit the help centre — a human reads it.`],
    'Apply for the Scholarship', data.apply_url, scholarshipFooter(data));
}

/* ---- Automatic admissions (11 Dec 2026) ----
 * The system accepts; Emmanuel handles exceptions. Every price
 * shows full tuition AND amount payable AND saving. */
export function renderDSS26(data: DSS26Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  return simpleDssEmail('DSS-26', 'You are accepted — with a 50% scholarship',
    'Your place is reserved. Here is your next step.',
    [`Hi ${escapeHtml(firstName)},`,
     `Good news: you are <strong>accepted into ${escapeHtml(data.programme_name)}</strong> (${escapeHtml(data.cohort_name)}) — and you have been awarded a <strong>50% scholarship</strong> for the first cohort.`,
     `<strong>${escapeHtml(data.price_line)}</strong> Instalments split your half further, and the 30-day money-back guarantee still covers the Sprint.`,
     escapeHtml(data.claim_line),
     `You will learn in a small pod with a coach, practise against AI buyers, and meet your cohort live online each weekend. Your dashboard always shows your next step.`],
    'Set Up My Account', data.cta_url);
}

export function renderDSS27(data: DSS27Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  return simpleDssEmail('DSS-27', 'You are accepted into Digital Sales School',
    'Your place is reserved. Here is your next step.',
    [`Hi ${escapeHtml(firstName)},`,
     `Good news: you are <strong>accepted into ${escapeHtml(data.programme_name)}</strong> (${escapeHtml(data.cohort_name)}).`,
     `Honest word on the scholarship: the 50% seats for this cohort are currently full or closed, so your place is at the published tuition${data.full_tuition ? ` of <strong>${escapeHtml(data.full_tuition)}</strong>` : ''}, payable in instalments. <strong>You are on the scholarship waitlist</strong> — if a seat opens before you complete payment, we will apply it and tell you. No fake promises.`,
     escapeHtml(data.claim_line),
     `You will learn in a small pod with a coach, practise against AI buyers, and meet your cohort live online each weekend.`],
    'Set Up My Account', data.cta_url);
}

export function renderDSS28(data: DSS28Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  return simpleDssEmail('DSS-28', 'Your readiness check — and the best next step for you',
    'Not a rejection. A better starting point.',
    [`Hi ${escapeHtml(firstName)},`,
     `Thank you for applying and completing the readiness check. Honestly: right now the full programme would be hard to get value from — and we would rather tell you that than take your money and watch you struggle. <strong>This is not a rejection.</strong>`,
     `Here is the path that works: start with the <strong>free masterclass</strong> to see the work, or the <strong>₦20,000 Starter programme</strong> — every naira of it is credited toward the Sprint or Flagship when you continue. Fix the basics the check flagged (device, internet, power plan, weekly hours), then re-take the readiness check and apply again — your place in line is remembered.`,
     `Plenty of strong students started exactly here. Build the foundation, then come and compete globally with us.`],
    'Start With the Free Masterclass', data.cta_url);
}

export function renderDSS29(data: DSS29Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  return simpleDssEmail('DSS-29', 'One short step left: your DSS readiness check',
    'Five minutes, then your decision is automatic.',
    [`Hi ${escapeHtml(firstName)},`,
     `Your DSS application is in. One short step remains: the <strong>readiness check</strong> — device, internet, power plan, weekly hours and your goal. It takes a few minutes and it never rejects you by itself; it matches you with the right support.`,
     `Complete it on the application page with this same email, and your acceptance — including the 50% scholarship while seats remain — is processed automatically. No waiting for a human to review a queue.`],
    'Complete My Readiness Check', data.apply_url);
}

/* ------------------------------------------------------------------ */
/* Automation templates DSS-30..30 (11 Dec 2026): abandoned checkout, */
/* scholarship expiry, instalment escalation, daily digest, at-risk. */
/* ------------------------------------------------------------------ */

function automationFooter(url: string): string {
  return `<p style="margin: 20px 0 12px 0; font-size: 13px; color: #64748B;">Don't want these reminders? <a href="${url}" style="color: #0066FF;">Stop these emails</a>. Receipts and account emails still arrive.</p>`;
}

export function renderDSS30(data: DSS30Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  return simpleDssEmail('DSS-30', 'Your DSS checkout is saved — finish when you are ready',
    'One payment starts your enrolment.',
    [`Hi ${escapeHtml(firstName)},`,
     `You started enrolling in <strong>${escapeHtml(data.programme_name)}</strong> but did not finish paying. No wahala — it happens.`,
     `<strong>${escapeHtml(data.amount_line)}.</strong>`,
     escapeHtml(data.step_line),
     `Questions about price, time or whether you are ready? Reply to this email — a human reads it.`,
     `Don't want these reminders? Stop these emails: ${data.unsubscribe_url}`],
    'Finish My Enrolment', data.pay_url, automationFooter(data.unsubscribe_url));
}

export function renderDSS31(data: DSS31Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  return simpleDssEmail('DSS-31', 'Your DSS scholarship seat has been released',
    'The seat went back to the pool — here is how to reclaim one.',
    [`Hi ${escapeHtml(firstName)},`,
     `Your 50% scholarship award was held for 14 days without payment, so the seat has been released to another applicant. This is not a rejection.`,
     `<strong>${escapeHtml(data.price_line)}.</strong>`,
     `If seats remain, you can apply again and a new award can be made on acceptance. If money timing was the issue, talk to us — instalments exist for exactly that.`],
    'Apply Again', data.apply_url);
}

export function renderDSS32(data: DSS32Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  return simpleDssEmail('DSS-32', 'Your DSS instalment balance needs attention',
    'Please pay or talk to us this week.',
    [`Hi ${escapeHtml(firstName)},`,
     `Your ${escapeHtml(data.programme_name)} balance of <strong>${escapeHtml(data.balance_amount)}</strong> is now well past its due window.`,
     `Paying keeps your place, pod and coach feedback running. If this month is genuinely tight, reply now and agree a plan with us — silence is the only option that puts your place at risk.`],
    'Pay My Balance', data.pay_url);
}

export function renderDSS33(data: DSS33Data): RenderedEmail {
  const lines = (data.digest_lines || []).map((l) => l);
  return simpleDssEmail('DSS-33', `DSS daily digest — ${data.date_label}`,
    'Exceptions first. Everything else ran itself.',
    [`Hi Emmanuel,`, ...lines],
    'Open DSS Admin', data.dashboard_url);
}

export function renderDSS34(data: DSS34Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  return simpleDssEmail('DSS-34', 'We miss you at DSS — your coach can help you restart',
    'No shame. One small step today.',
    [`Hi ${escapeHtml(firstName)},`,
     `It has been a week since your last lesson. Life happens — work, family, data, power. You have not failed anything.`,
     `Your progress is saved exactly where you stopped. Do one short lesson today, and if something is blocking you, tell your coach in the Help Room or reply to this email. We would rather adjust your plan than lose you.`,
     `Don't want these reminders? Stop these emails: ${data.unsubscribe_url}`],
    'Restart Where I Stopped', data.dashboard_url, automationFooter(data.unsubscribe_url));
}


/* ------------------------------------------------------------------ */
/* External purchase claims DSS-35..38 (15 Dec 2026): Nestuge/Selar   */
/* buyers register at /dss/claim; admin verifies and approves.        */
/* ------------------------------------------------------------------ */

export function renderDSS35(data: DSS35Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  return simpleDssEmail('DSS-35', 'We received your DSS purchase claim',
    'We are matching it to your payment — no need to pay again.',
    [`Hi ${escapeHtml(firstName)},`,
     `Thank you. We received your claim for <strong>${escapeHtml(data.programme_name)}</strong> bought on ${escapeHtml(data.provider_name)} (order reference <strong>${escapeHtml(data.order_reference)}</strong>).`,
     `What happens next: we match your reference to the ${escapeHtml(data.provider_name)} sale record, then email you a sign-in link to start. You do not need to enrol or pay again.`,
     `If the email or reference on your receipt is different from what you submitted, reply to this email with your receipt.`],
    'Get Help', data.help_url);
}

export function renderDSS36(data: DSS36Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const lines = [`Hi ${escapeHtml(firstName)},`,
     `Your ${escapeHtml(data.provider_name)} purchase is confirmed. You are enrolled in <strong>${escapeHtml(data.programme_name)}</strong>.`,
     `Tap the button below to set your password and start Lesson 1. The link is yours alone and expires in 7 days.`];
  if (data.already_enrolled) {
    lines.push(`Our records show you were already enrolled in this programme, so we have not created a second enrolment. If you paid twice, reply to this email and we will arrange a refund of the duplicate.`);
  }
  return simpleDssEmail('DSS-36', 'You are in — start your DSS programme',
    'Your purchase is confirmed. Set your password and start Lesson 1.',
    lines,
    'Set Password and Start', data.claim_url);
}

export function renderDSS37(data: DSS37Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  return simpleDssEmail('DSS-37', 'We could not match your DSS purchase yet',
    'Check your receipt details and submit again — do not pay again.',
    [`Hi ${escapeHtml(firstName)},`,
     `We could not yet match your ${escapeHtml(data.provider_name)} claim for <strong>${escapeHtml(data.programme_name)}</strong>.`,
     escapeHtml(data.reason),
     `Please check the order reference and the email on your receipt, then submit the claim again. Do not pay again — if you have a receipt, reply to this email with it and we will enrol you.`],
    'Submit Claim Again', data.claim_url);
}

export function renderDSS38(data: DSS38Data): RenderedEmail {
  return simpleDssEmail('DSS-38', `DSS claim waiting: ${data.provider_name} ${data.order_reference}`,
    'A Nestuge/Selar buyer is waiting for verification.',
    [`Hi Emmanuel,`,
     `A new external purchase claim is waiting for verification.`,
     `<strong>${escapeHtml(data.programme_name)}</strong> · ${escapeHtml(data.provider_name)} · order reference <strong>${escapeHtml(data.order_reference)}</strong> · buyer ${escapeHtml(data.buyer_email)}.`,
     `Match it against the ${escapeHtml(data.provider_name)} sale record, then approve or reject it in DSS Admin. Approval enrols the buyer once and emails their sign-in link.`],
    'Verify Claim', data.admin_url);
}

export function renderDSSEmail(templateId: string, data: any): RenderedEmail {
  switch (templateId) {
    case 'DSS-01': return renderDSS01(data);
    case 'DSS-02': return renderDSS02(data);
    case 'DSS-03': return renderDSS03(data);
    case 'DSS-04': return renderDSS04(data);
    case 'DSS-05': return renderDSS05(data);
    case 'DSS-06': return renderDSS06(data);
    case 'DSS-07': return renderDSS07(data);
    case 'DSS-08': return renderDSS08(data);
    case 'DSS-09': return renderDSS09(data);
    case 'DSS-10': return renderDSS10(data);
    case 'DSS-11': return renderDSS11(data);
    case 'DSS-12': return renderDSS12(data);
    case 'DSS-13': return renderDSS13(data);
    case 'DSS-14': return renderDSS14(data);
    case 'DSS-15': return renderDSS15(data);
    case 'DSS-16': return renderDSS16(data);
    case 'DSS-17': return renderDSS17(data);
    case 'DSS-18': return renderDSS18(data);
    case 'DSS-19': return renderDSS19(data);
    case 'DSS-20': return renderDSS20(data);
    case 'DSS-21': return renderDSS21(data);
    case 'DSS-22': return renderDSS22(data);
    case 'DSS-23': return renderDSS23(data);
    case 'DSS-24': return renderDSS24(data);
    case 'DSS-25': return renderDSS25(data);
    case 'DSS-26': return renderDSS26(data);
    case 'DSS-27': return renderDSS27(data);
    case 'DSS-28': return renderDSS28(data);
    case 'DSS-29': return renderDSS29(data);
    case 'DSS-30': return renderDSS30(data);
    case 'DSS-31': return renderDSS31(data);
    case 'DSS-32': return renderDSS32(data);
    case 'DSS-33': return renderDSS33(data);
    case 'DSS-34': return renderDSS34(data);
    case 'DSS-35': return renderDSS35(data);
    case 'DSS-36': return renderDSS36(data);
    case 'DSS-37': return renderDSS37(data);
    case 'DSS-38': return renderDSS38(data);
    default:
      throw new Error(`Unsupported DSS email template: ${templateId}`);
  }
}

