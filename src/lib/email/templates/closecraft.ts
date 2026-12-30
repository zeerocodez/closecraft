import {
  RenderedEmail,
  CC01Data,
  CC02Data,
  CC03Data,
  CC04Data,
  CC05Data,
  CC06Data,
  CC07Data,
  CC08Data,
  CC09Data,
  CC10Data,
  CC11Data,
  CC12Data,
  CC13Data,
  PaidRetentionData,
} from '../types';
import { wrapEmailHtml, escapeHtml, EMAIL_CONFIG } from '../base-layout';

function fallbackName(name?: string) {
  return name && name.trim() ? name.trim() : 'there';
}

function fallbackSupport(url?: string) {
  return url || EMAIL_CONFIG.closecraft.supportUrl;
}

export function renderCC01(data: CC01Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const subject = data.verification_code
    ? `${data.verification_code} is your Closecraft verification code`
    : 'Verify your email for Closecraft';
  const preheader = data.verification_code
    ? `Your verification code is ${data.verification_code}. Enter it to activate your workspace.`
    : 'Confirm your address to continue setting up your account.';
  const expiryDesc = data.verification_expiry_description || 'in 24 hours';

  const codeBoxHtml = data.verification_code
    ? `
    <div style="background-color: #0F172A; border: 1px solid #1E293B; border-radius: 12px; padding: 24px; text-align: center; margin: 24px 0;">
      <p style="margin: 0 0 8px 0; font-size: 11px; text-transform: uppercase; letter-spacing: 0.1em; color: #94A3B8; font-weight: 700;">Your 6-Digit Verification Code</p>
      <div style="font-size: 36px; font-weight: 800; letter-spacing: 0.3em; color: #45bfae; font-family: ui-monospace, Menlo, Monaco, Consolas, monospace; line-height: 1.2;">
        ${escapeHtml(data.verification_code)}
      </div>
      <p style="margin: 8px 0 0 0; font-size: 12px; color: #64748B;">Enter this code on the verification screen to activate your account.</p>
    </div>
    `
    : '';

  const contentHtml = `
    <p style="margin: 0 0 16px 0;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin: 0 0 16px 0;">Please confirm this email address to continue setting up your Closecraft account.</p>
    ${codeBoxHtml}
    <p style="margin: 20px 0 12px 0; font-size: 13px; color: #64748B;">
      This link and verification code expire ${escapeHtml(expiryDesc)}. If expired, request a new code from the verification screen.
    </p>
    <p style="margin: 0 0 16px 0; font-size: 13px; color: #64748B;">
      If you didn’t create this account, you can ignore this email.
    </p>
  `;

  const html = wrapEmailHtml({
    context: 'CLOSECRAFT',
    subject,
    preheader,
    contentHtml,
    buttonText: 'Verify My Email',
    buttonUrl: data.verification_url,
  });

  const codeBoxText = data.verification_code
    ? `\nYour 6-digit verification code is: ${data.verification_code}\n`
    : '';

  const text = `Hi ${firstName},

Please confirm this email address to continue setting up your Closecraft account.
${codeBoxText}
Verify My Email: ${data.verification_url}

This link and verification code expire ${expiryDesc}. If expired, request a new code from the verification screen.

If you didn’t create this account, you can ignore this email.

Closecraft
${EMAIL_CONFIG.closecraft.brandName} · ${EMAIL_CONFIG.closecraft.legalEntityName}
Support: ${fallbackSupport(data.support_url)}`;

  return { templateId: 'CC-01', context: 'CLOSECRAFT', subject, preheader, html, text };
}

export function renderCC02(data: CC02Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const subject = 'Your Closecraft workspace is ready';
  const preheader = 'Your seven-day Starter trial has started.';
  const supportUrl = fallbackSupport(data.support_url);

  const contentHtml = `
    <p style="margin: 0 0 16px 0;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin: 0 0 16px 0;">Your workspace, <strong>${escapeHtml(data.workspace_name)}</strong>, is ready.</p>
    <p style="margin: 0 0 16px 0;">
      Your seven-day Starter trial ends on <strong>${escapeHtml(data.trial_end_datetime)}</strong>. No card is required, and you won’t be charged automatically when it ends.
    </p>
    <p style="margin: 0 0 16px 0;">
      Open your workspace to complete setup and start using the features available on your plan.
    </p>
    <p style="margin: 20px 0 12px 0; font-size: 13px; color: #64748B;">
      To continue with paid features after the trial, choose a plan and complete payment from Billing.
    </p>
    <p style="margin: 0; font-size: 13px; color: #64748B;">
      Need help getting started? Visit <a href="${supportUrl}" style="color: #0066FF;">${supportUrl}</a>.
    </p>
  `;

  const html = wrapEmailHtml({
    context: 'CLOSECRAFT',
    subject,
    preheader,
    contentHtml,
    buttonText: 'Open My Workspace',
    buttonUrl: data.dashboard_url,
  });

  const text = `Hi ${firstName},

Your workspace, ${data.workspace_name}, is ready.

Your seven-day Starter trial ends on ${data.trial_end_datetime}. No card is required, and you won’t be charged automatically when it ends.

Open your workspace to complete setup and start using the features available on your plan.

Open My Workspace: ${data.dashboard_url}

To continue with paid features after the trial, choose a plan and complete payment from Billing.

Need help getting started? Visit ${supportUrl}.

Closecraft
${EMAIL_CONFIG.closecraft.brandName} · ${EMAIL_CONFIG.closecraft.legalEntityName}`;

  return { templateId: 'CC-02', context: 'CLOSECRAFT', subject, preheader, html, text };
}

export function renderCC03(data: CC03Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const subject = 'Your Closecraft trial ends tomorrow';
  const preheader = `Review your options before ${data.trial_end_datetime}.`;

  const contentHtml = `
    <p style="margin: 0 0 16px 0;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin: 0 0 16px 0;">
      The Starter trial for <strong>${escapeHtml(data.workspace_name)}</strong> ends on <strong>${escapeHtml(data.trial_end_datetime)}</strong>.
    </p>
    <p style="margin: 0 0 16px 0;">
      If you’d like to keep using paid workspace features, choose a plan and complete payment before then. You won’t be charged automatically.
    </p>
    <p style="margin: 20px 0 12px 0; font-size: 13px; color: #64748B;">
      If you don’t upgrade, paid features and trial automations will pause when the trial ends. Your account will remain available, with retained records handled under the applicable data policy.
    </p>
  `;

  const html = wrapEmailHtml({
    context: 'CLOSECRAFT',
    subject,
    preheader,
    contentHtml,
    buttonText: 'View Plans and Billing',
    buttonUrl: data.billing_url,
  });

  const text = `Hi ${firstName},

The Starter trial for ${data.workspace_name} ends on ${data.trial_end_datetime}.

If you’d like to keep using paid workspace features, choose a plan and complete payment before then. You won’t be charged automatically.

View Plans and Billing: ${data.billing_url}

If you don’t upgrade, paid features and trial automations will pause when the trial ends. Your account will remain available, with retained records handled under the applicable data policy.

Closecraft
${EMAIL_CONFIG.closecraft.brandName} · ${EMAIL_CONFIG.closecraft.legalEntityName}`;

  return { templateId: 'CC-03', context: 'CLOSECRAFT', subject, preheader, html, text };
}

export function renderCC04(data: CC04Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const subject = 'Your Closecraft trial has ended';
  const preheader = 'Choose a plan when you’re ready to continue.';
  const supportUrl = fallbackSupport(data.support_url);

  const contentHtml = `
    <p style="margin: 0 0 16px 0;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin: 0 0 16px 0;">
      The Starter trial for <strong>${escapeHtml(data.workspace_name)}</strong> ended on <strong>${escapeHtml(data.trial_end_datetime)}</strong>.
    </p>
    <p style="margin: 0 0 16px 0;">
      Paid features and trial automations are now paused. You have not been charged.
    </p>
    <p style="margin: 0 0 16px 0;">
      You can still sign in to your account and visit Billing to choose a plan.
    </p>
    <p style="margin: 20px 0 12px 0; font-size: 13px; color: #64748B;">
      For questions about your account or retained records, visit <a href="${supportUrl}" style="color: #0066FF;">${supportUrl}</a>.
    </p>
  `;

  const html = wrapEmailHtml({
    context: 'CLOSECRAFT',
    subject,
    preheader,
    contentHtml,
    buttonText: 'Choose a Plan',
    buttonUrl: data.billing_url,
  });

  const text = `Hi ${firstName},

The Starter trial for ${data.workspace_name} ended on ${data.trial_end_datetime}.

Paid features and trial automations are now paused. You have not been charged.

You can still sign in to your account and visit Billing to choose a plan.

Choose a Plan: ${data.billing_url}

For questions about your account or retained records, visit ${supportUrl}.

Closecraft
${EMAIL_CONFIG.closecraft.brandName} · ${EMAIL_CONFIG.closecraft.legalEntityName}`;

  return { templateId: 'CC-04', context: 'CLOSECRAFT', subject, preheader, html, text };
}

export function renderCC05(data: CC05Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const subject = `Payment received for ${data.workspace_name}`;
  const preheader = `Your ${data.plan_name} plan is active.`;

  const contentHtml = `
    <p style="margin: 0 0 16px 0;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin: 0 0 16px 0;">
      We’ve received <strong>${escapeHtml(data.amount_paid)}</strong> for <strong>${escapeHtml(data.workspace_name)}</strong>. Your ${escapeHtml(data.plan_name)} plan is active.
    </p>
    
    <div style="background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; padding: 16px; margin: 20px 0;">
      <h3 style="margin: 0 0 12px 0; font-size: 14px; color: #0F172A;">Payment details</h3>
      <table role="presentation" width="100%" border="0" cellpadding="4" cellspacing="0" style="font-size: 13px; color: #334155;">
        <tr><td width="40%"><strong>Plan:</strong></td><td>${escapeHtml(data.plan_name)}</td></tr>
        <tr><td><strong>Billing period:</strong></td><td>${escapeHtml(data.billing_period)}</td></tr>
        <tr><td><strong>Amount paid:</strong></td><td>${escapeHtml(data.amount_paid)}</td></tr>
        <tr><td><strong>Payment reference:</strong></td><td>${escapeHtml(data.payment_reference)}</td></tr>
      </table>
    </div>

    <p style="margin: 20px 0 12px 0; font-size: 13px; color: #64748B;">
      You can view your receipt and billing details at <a href="${data.billing_url}" style="color: #0066FF;">${data.billing_url}</a>.
    </p>
  `;

  const html = wrapEmailHtml({
    context: 'CLOSECRAFT',
    subject,
    preheader,
    contentHtml,
    buttonText: 'Open My Workspace',
    buttonUrl: data.dashboard_url,
  });

  const text = `Hi ${firstName},

We’ve received ${data.amount_paid} for ${data.workspace_name}. Your ${data.plan_name} plan is active.

Payment details:
- Plan: ${data.plan_name}
- Billing period: ${data.billing_period}
- Amount paid: ${data.amount_paid}
- Payment reference: ${data.payment_reference}

Open My Workspace: ${data.dashboard_url}

You can view your receipt and billing details at ${data.billing_url}.

Closecraft
${EMAIL_CONFIG.closecraft.brandName} · ${EMAIL_CONFIG.closecraft.legalEntityName}`;

  return { templateId: 'CC-05', context: 'CLOSECRAFT', subject, preheader, html, text };
}

export function renderCC06(data: CC06Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const subject = 'Your Closecraft payment wasn’t completed';
  const preheader = 'Review your billing details to try again.';
  const supportUrl = fallbackSupport(data.support_url);

  const contentHtml = `
    <p style="margin: 0 0 16px 0;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin: 0 0 16px 0;">
      We couldn’t complete the payment of <strong>${escapeHtml(data.amount_due)}</strong> for <strong>${escapeHtml(data.workspace_name)}</strong>.
    </p>
    <p style="margin: 0 0 16px 0;">
      Please open Billing to check the current payment status and try again if needed.
    </p>
    <p style="margin: 20px 0 12px 0; font-size: 13px; color: #64748B;">
      If your bank shows a debit, check the status before paying again or contact us at <a href="${supportUrl}" style="color: #0066FF;">${supportUrl}</a> with reference <strong>${escapeHtml(data.order_reference)}</strong>.
    </p>
  `;

  const html = wrapEmailHtml({
    context: 'CLOSECRAFT',
    subject,
    preheader,
    contentHtml,
    buttonText: 'Review Payment',
    buttonUrl: data.billing_url,
  });

  const text = `Hi ${firstName},

We couldn’t complete the payment of ${data.amount_due} for ${data.workspace_name}.

Please open Billing to check the current payment status and try again if needed.

Review Payment: ${data.billing_url}

If your bank shows a debit, check the status before paying again or contact us at ${supportUrl} with reference ${data.order_reference}.

Closecraft
${EMAIL_CONFIG.closecraft.brandName} · ${EMAIL_CONFIG.closecraft.legalEntityName}`;

  return { templateId: 'CC-06', context: 'CLOSECRAFT', subject, preheader, html, text };
}

export function renderCC07(data: CC07Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const subject = `Cancellation confirmed for ${data.workspace_name}`;
  const preheader = 'Review when your paid access ends.';
  const supportUrl = fallbackSupport(data.support_url);

  const recurringNote = data.recurring_disabled
    ? '<p style="margin: 0 0 16px 0;">You won’t be charged for another renewal under this subscription.</p>'
    : '';

  const contentHtml = `
    <p style="margin: 0 0 16px 0;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin: 0 0 16px 0;">
      Your cancellation request for <strong>${escapeHtml(data.workspace_name)}</strong> has been confirmed.
    </p>
    <p style="margin: 0 0 16px 0;">
      Your paid access continues until <strong>${escapeHtml(data.access_end_datetime)}</strong>.
    </p>
    ${recurringNote}
    <p style="margin: 20px 0 12px 0; font-size: 13px; color: #64748B;">
      If you need help with access or records, visit <a href="${supportUrl}" style="color: #0066FF;">${supportUrl}</a>.
    </p>
  `;

  const html = wrapEmailHtml({
    context: 'CLOSECRAFT',
    subject,
    preheader,
    contentHtml,
    buttonText: 'View Billing',
    buttonUrl: data.billing_url,
  });

  const text = `Hi ${firstName},

Your cancellation request for ${data.workspace_name} has been confirmed.

Your paid access continues until ${data.access_end_datetime}.
${data.recurring_disabled ? "You won’t be charged for another renewal under this subscription.\n" : ''}
View Billing: ${data.billing_url}

If you need help with access or records, visit ${supportUrl}.

Closecraft
${EMAIL_CONFIG.closecraft.brandName} · ${EMAIL_CONFIG.closecraft.legalEntityName}`;

  return { templateId: 'CC-07', context: 'CLOSECRAFT', subject, preheader, html, text };
}

export function renderCC08(data: CC08Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const subject = 'Reset your Closecraft password';
  const preheader = 'Use this secure link to choose a new password.';
  const expiryDesc = data.reset_expiry_description || 'in 1 hour';

  const contentHtml = `
    <p style="margin: 0 0 16px 0;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin: 0 0 16px 0;">We received a request to reset your password.</p>
    <p style="margin: 20px 0 12px 0; font-size: 13px; color: #64748B;">
      This link expires ${escapeHtml(expiryDesc)}.
    </p>
    <p style="margin: 0; font-size: 13px; color: #64748B;">
      If you didn’t request a password reset, you can ignore this email. Your password won’t change unless the reset is completed.
    </p>
  `;

  const html = wrapEmailHtml({
    context: 'CLOSECRAFT',
    subject,
    preheader,
    contentHtml,
    buttonText: 'Reset My Password',
    buttonUrl: data.reset_url,
  });

  const text = `Hi ${firstName},

We received a request to reset your password.

Reset My Password: ${data.reset_url}

This link expires ${expiryDesc}.

If you didn’t request a password reset, you can ignore this email. Your password won’t change unless the reset is completed.

Closecraft
${EMAIL_CONFIG.closecraft.brandName} · ${EMAIL_CONFIG.closecraft.legalEntityName}`;

  return { templateId: 'CC-08', context: 'CLOSECRAFT', subject, preheader, html, text };
}

export function renderCC09(data: CC09Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const subject = 'Your Closecraft password was changed';
  const preheader = 'Review this account security update.';
  const supportUrl = fallbackSupport(data.support_url);

  const contentHtml = `
    <p style="margin: 0 0 16px 0;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin: 0 0 16px 0;">
      Your Closecraft password was changed on <strong>${escapeHtml(data.security_event_datetime)}</strong>.
    </p>
    <p style="margin: 0 0 16px 0;">If you made this change, no action is needed.</p>
    <p style="margin: 20px 0 12px 0; font-size: 13px; color: #64748B;">
      If you don’t recognize it, visit <a href="${data.account_recovery_url}" style="color: #0066FF;">account recovery</a> immediately to secure your account or contact <a href="${supportUrl}" style="color: #0066FF;">${supportUrl}</a>.
    </p>
  `;

  const html = wrapEmailHtml({
    context: 'CLOSECRAFT',
    subject,
    preheader,
    contentHtml,
    buttonText: 'Secure My Account',
    buttonUrl: data.account_recovery_url,
  });

  const text = `Hi ${firstName},

Your Closecraft password was changed on ${data.security_event_datetime}.

If you made this change, no action is needed.

If you don’t recognize it, visit ${data.account_recovery_url} immediately to secure your account or contact ${supportUrl}.

Closecraft
${EMAIL_CONFIG.closecraft.brandName} · ${EMAIL_CONFIG.closecraft.legalEntityName}`;

  return { templateId: 'CC-09', context: 'CLOSECRAFT', subject, preheader, html, text };
}

export function renderCC10(data: CC10Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const subject = `You’re invited to ${data.workspace_name} on Closecraft`;
  const preheader = 'Review your invitation and join the workspace.';

  const contentHtml = `
    <p style="margin: 0 0 16px 0;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin: 0 0 16px 0;">
      <strong>${escapeHtml(data.inviter_name)}</strong> has invited you to join <strong>${escapeHtml(data.workspace_name)}</strong> on Closecraft as <strong>${escapeHtml(data.invited_role_label)}</strong>.
    </p>
    <p style="margin: 20px 0 12px 0; font-size: 13px; color: #64748B;">
      The invitation expires on ${escapeHtml(data.invitation_expiry_datetime)}.
    </p>
    <p style="margin: 0; font-size: 13px; color: #64748B;">
      Accept only if you recognize the workspace and expected this invitation. If it wasn’t intended for you, you can ignore it.
    </p>
  `;

  const html = wrapEmailHtml({
    context: 'CLOSECRAFT',
    subject,
    preheader,
    contentHtml,
    buttonText: 'Review Invitation',
    buttonUrl: data.invitation_url,
  });

  const text = `Hi ${firstName},

${data.inviter_name} has invited you to join ${data.workspace_name} on Closecraft as ${data.invited_role_label}.

Review Invitation: ${data.invitation_url}

The invitation expires on ${data.invitation_expiry_datetime}.

Accept only if you recognize the workspace and expected this invitation. If it wasn’t intended for you, you can ignore it.

Closecraft
${EMAIL_CONFIG.closecraft.brandName} · ${EMAIL_CONFIG.closecraft.legalEntityName}`;

  return { templateId: 'CC-10', context: 'CLOSECRAFT', subject, preheader, html, text };
}

export function renderCC11(data: CC11Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const subject = 'Connect WhatsApp and Meta Ads to your Closecraft workspace';
  const preheader = 'Two connections put every enquiry in one place.';

  const contentHtml = `
    <p style="margin: 0 0 16px 0;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin: 0 0 16px 0;">
      Your trial workspace, <strong>${escapeHtml(data.workspace_name)}</strong>, is live. The setup that makes it useful takes two connections:
    </p>
    <p style="margin: 0 0 8px 0;"><strong>1. Connect WhatsApp Business</strong> — so customer chats land in your Closecraft inbox, not on one person's phone.</p>
    <p style="margin: 0 0 16px 0;"><strong>2. Connect Meta Lead Ads</strong> — so every enquiry from your ads arrives in the same place, ready to follow up.</p>
    <p style="margin: 0 0 16px 0;">
      The setup checklist in your workspace walks you through both, step by step. Once they are connected, every new enquiry shows up in one inbox where your team can respond and follow up.
    </p>
  `;

  const html = wrapEmailHtml({
    context: 'CLOSECRAFT',
    subject,
    preheader,
    contentHtml,
    buttonText: 'Complete Setup',
    buttonUrl: data.onboarding_url,
  });

  const text = `Hi ${firstName},

Your trial workspace, ${data.workspace_name}, is live. The setup that makes it useful takes two connections:

1. Connect WhatsApp Business — so customer chats land in your Closecraft inbox, not on one person's phone.
2. Connect Meta Lead Ads — so every enquiry from your ads arrives in the same place, ready to follow up.

The setup checklist in your workspace walks you through both, step by step. Once they are connected, every new enquiry shows up in one inbox where your team can respond and follow up.

Complete Setup: ${data.onboarding_url}

Closecraft
${EMAIL_CONFIG.closecraft.brandName} · ${EMAIL_CONFIG.closecraft.legalEntityName}`;

  return { templateId: 'CC-11', context: 'CLOSECRAFT', subject, preheader, html, text };
}

export function renderCC12(data: CC12Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const subject = 'Work your first follow-up in Closecraft';
  const preheader = 'Every enquiry in one inbox — pick one and move it forward.';

  const contentHtml = `
    <p style="margin: 0 0 16px 0;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin: 0 0 16px 0;">
      Enquiries only turn into sales when someone follows up. In <strong>${escapeHtml(data.workspace_name)}</strong>, every enquiry from WhatsApp and your ads sits in one inbox, with the conversation history attached.
    </p>
    <p style="margin: 0 0 16px 0;">
      Open the inbox, pick an enquiry, and send the next message. You can draft the reply yourself or let the AI copilot draft it for you to review and send. If the lead goes quiet, your follow-up sequence keeps the conversation warm until they respond or close.
    </p>
    <p style="margin: 0 0 16px 0;">
      Start with one enquiry today — that first follow-up is the habit the whole system is built around.
    </p>
  `;

  const html = wrapEmailHtml({
    context: 'CLOSECRAFT',
    subject,
    preheader,
    contentHtml,
    buttonText: 'Open the Inbox',
    buttonUrl: data.inbox_url,
  });

  const text = `Hi ${firstName},

Enquiries only turn into sales when someone follows up. In ${data.workspace_name}, every enquiry from WhatsApp and your ads sits in one inbox, with the conversation history attached.

Open the inbox, pick an enquiry, and send the next message. You can draft the reply yourself or let the AI copilot draft it for you to review and send. If the lead goes quiet, your follow-up sequence keeps the conversation warm until they respond or close.

Start with one enquiry today — that first follow-up is the habit the whole system is built around.

Open the Inbox: ${data.inbox_url}

Closecraft
${EMAIL_CONFIG.closecraft.brandName} · ${EMAIL_CONFIG.closecraft.legalEntityName}`;

  return { templateId: 'CC-12', context: 'CLOSECRAFT', subject, preheader, html, text };
}

export function renderCC13(data: CC13Data): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const subject = 'Two days left on your Closecraft trial';
  const preheader = `Your trial ends on ${data.trial_end_datetime}.`;

  const contentHtml = `
    <p style="margin: 0 0 16px 0;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin: 0 0 16px 0;">
      The trial for <strong>${escapeHtml(data.workspace_name)}</strong> ends on <strong>${escapeHtml(data.trial_end_datetime)}</strong> — two days from now.
    </p>
    <p style="margin: 0 0 16px 0;">
      Choose a plan before then to keep your inbox, follow-ups and automations running without a break. Your leads, conversations and records stay in your workspace either way — if the trial ends first, paid features pause until you pick a plan. You won't be charged automatically.
    </p>
  `;

  const html = wrapEmailHtml({
    context: 'CLOSECRAFT',
    subject,
    preheader,
    contentHtml,
    buttonText: 'View Plans and Billing',
    buttonUrl: data.billing_url,
  });

  const text = `Hi ${firstName},

The trial for ${data.workspace_name} ends on ${data.trial_end_datetime} — two days from now.

Choose a plan before then to keep your inbox, follow-ups and automations running without a break. Your leads, conversations and records stay in your workspace either way — if the trial ends first, paid features pause until you pick a plan. You won't be charged automatically.

View Plans and Billing: ${data.billing_url}

Closecraft
${EMAIL_CONFIG.closecraft.brandName} · ${EMAIL_CONFIG.closecraft.legalEntityName}`;

  return { templateId: 'CC-13', context: 'CLOSECRAFT', subject, preheader, html, text };
}


function renderPaidRetention(
  templateId: 'CC-14' | 'CC-15' | 'CC-16' | 'CC-17',
  data: PaidRetentionData,
): RenderedEmail {
  const firstName = fallbackName(data.first_name);
  const copy = {
    'CC-14': {
      subject: `Your Closecraft ${data.plan_name} period ends soon`,
      preheader: `Renew before ${data.period_end_datetime} to avoid a break.`,
      body: `The paid period for <strong>${escapeHtml(data.workspace_name)}</strong> (${escapeHtml(data.plan_name)}) ends on <strong>${escapeHtml(data.period_end_datetime)}</strong>. Billing is manual, so nothing is charged automatically. Renew in one checkout to keep your inbox, follow-ups and automations running without a break.`,
      textBody: `The paid period for ${data.workspace_name} (${data.plan_name}) ends on ${data.period_end_datetime}. Billing is manual, so nothing is charged automatically. Renew in one checkout to keep everything running without a break.`,
      button: 'Renew My Plan',
    },
    'CC-15': {
      subject: `Your Closecraft ${data.plan_name} period ends tomorrow`,
      preheader: 'Renew today to avoid a break in service.',
      body: `The paid period for <strong>${escapeHtml(data.workspace_name)}</strong> (${escapeHtml(data.plan_name)}) ends on <strong>${escapeHtml(data.period_end_datetime)}</strong> — tomorrow. Renew today and nothing pauses. Nothing is charged automatically; renewal is one explicit checkout.`,
      textBody: `The paid period for ${data.workspace_name} (${data.plan_name}) ends on ${data.period_end_datetime} — tomorrow. Renew today and nothing pauses. Nothing is charged automatically.`,
      button: 'Renew My Plan',
    },
    'CC-16': {
      subject: 'Your Closecraft paid period has ended — grace window open',
      preheader: 'Renew now to restore full operation.',
      body: `The paid period for <strong>${escapeHtml(data.workspace_name)}</strong> (${escapeHtml(data.plan_name)}) ended on <strong>${escapeHtml(data.period_end_datetime)}</strong>. You are inside the grace window: your data and setup are intact. Renew now to restore full operation before the window closes.`,
      textBody: `The paid period for ${data.workspace_name} (${data.plan_name}) ended on ${data.period_end_datetime}. You are inside the grace window: your data and setup are intact. Renew now to restore full operation.`,
      button: 'Renew and Restore',
    },
    'CC-17': {
      subject: 'Your Closecraft workspace is preserved — reactivate any time',
      preheader: 'Leads, conversations and settings are exactly where you left them.',
      body: `The ${escapeHtml(data.plan_name)} plan for <strong>${escapeHtml(data.workspace_name)}</strong> has lapsed. Nothing was deleted: leads, conversations and settings are preserved. Pick a plan whenever you are ready and everything switches back on — no new setup.`,
      textBody: `The ${data.plan_name} plan for ${data.workspace_name} has lapsed. Nothing was deleted: leads, conversations and settings are preserved. Pick a plan to switch everything back on.`,
      button: 'Reactivate My Workspace',
    },
  }[templateId];

  const contentHtml = `
    <p style="margin: 0 0 16px 0;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin: 0 0 16px 0;">${copy.body}</p>
  `;
  const html = wrapEmailHtml({
    context: 'CLOSECRAFT',
    subject: copy.subject,
    preheader: copy.preheader,
    contentHtml,
    buttonText: copy.button,
    buttonUrl: data.billing_url,
  });
  const text = `Hi ${firstName},\n\n${copy.textBody}\n\n${copy.button}: ${data.billing_url}\n\nClosecraft\n${EMAIL_CONFIG.closecraft.brandName} · ${EMAIL_CONFIG.closecraft.legalEntityName}`;
  return { templateId, context: 'CLOSECRAFT', subject: copy.subject, preheader: copy.preheader, html, text };
}

export function renderCC14(data: PaidRetentionData): RenderedEmail { return renderPaidRetention('CC-14', data); }
export function renderCC15(data: PaidRetentionData): RenderedEmail { return renderPaidRetention('CC-15', data); }
export function renderCC16(data: PaidRetentionData): RenderedEmail { return renderPaidRetention('CC-16', data); }
export function renderCC17(data: PaidRetentionData): RenderedEmail { return renderPaidRetention('CC-17', data); }

export function renderClosecraftEmail(templateId: string, data: any): RenderedEmail {
  switch (templateId) {
    case 'CC-01': return renderCC01(data);
    case 'CC-02': return renderCC02(data);
    case 'CC-03': return renderCC03(data);
    case 'CC-04': return renderCC04(data);
    case 'CC-05': return renderCC05(data);
    case 'CC-06': return renderCC06(data);
    case 'CC-07': return renderCC07(data);
    case 'CC-08': return renderCC08(data);
    case 'CC-09': return renderCC09(data);
    case 'CC-10': return renderCC10(data);
    case 'CC-11': return renderCC11(data);
    case 'CC-12': return renderCC12(data);
    case 'CC-13': return renderCC13(data);
    case 'CC-14': return renderCC14(data);
    case 'CC-15': return renderCC15(data);
    case 'CC-16': return renderCC16(data);
    case 'CC-17': return renderCC17(data);
    default:
      throw new Error(`Unsupported Closecraft email template: ${templateId}`);
  }
}

