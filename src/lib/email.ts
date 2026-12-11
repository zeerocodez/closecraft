import { Resend } from 'resend';
import nodemailer from 'nodemailer';

// Initialize Resend
const resendApiKey = process.env.RESEND_API_KEY;
const resend = resendApiKey && resendApiKey !== 're_dummy_key' ? new Resend(resendApiKey) : null;

// Helper to create an SMTP transporter (Gmail or custom SMTP)
function getSmtpConfig() {
  const gmailUser = process.env.GMAIL_USER || process.env.GMAIL_ADDRESS;
  const gmailPass = process.env.GMAIL_APP_PASSWORD || process.env.GMAIL_PASSWORD || process.env.GMAIL_APP_PASS;

  if (gmailUser && gmailPass) {
    return {
      transporter: nodemailer.createTransport({
        service: 'gmail',
        auth: {
          user: gmailUser,
          pass: gmailPass.replace(/\s+/g, ''), // Strip spaces from 16-character App Passwords
        },
      }),
      fromEmail: gmailUser,
      isGmail: true,
    };
  }

  const smtpHost = process.env.SMTP_HOST;
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS || process.env.SMTP_PASSWORD;
  const smtpPort = parseInt(process.env.SMTP_PORT || '587', 10);

  if (smtpHost && smtpUser && smtpPass) {
    return {
      transporter: nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      }),
      fromEmail: smtpUser,
      isGmail: false,
    };
  }

  return null;
}

export function getEmailTransport(): 'RESEND' | 'SMTP' | 'DEV_MOCK' {
  if (resend) return 'RESEND';
  if (getSmtpConfig()) return 'SMTP';
  return 'DEV_MOCK';
}

export async function sendTransactionalEmail({
  to,
  subject,
  html,
  text,
  from,
  replyTo,
}: {
  to: string;
  subject: string;
  html: string;
  text?: string;
  from?: string;
  replyTo?: string;
}) {
  const smtpConfig = getSmtpConfig();
  let defaultSender = process.env.EMAIL_FROM || 'Closecraft <info@closecrafthq.com>';
  if (!resend && smtpConfig?.isGmail && smtpConfig.fromEmail) {
    defaultSender = `Closecraft <${smtpConfig.fromEmail}>`;
  }
  let sender = from || defaultSender;
  let replyToAddress = replyTo;

  if (!resend && smtpConfig?.isGmail && smtpConfig.fromEmail) {
    // Gmail SMTP strictly enforces that the From address matches the authenticated Gmail account.
    // If an external/unverified domain like @closecrafthq.com is passed in `from`, Google SMTP either rewrites
    // or downstream servers reject it for failing SPF/DKIM/DMARC alignment.
    // We preserve the display name and route the authenticated Gmail address into From, with replyTo pointing to the business email.
    const displayNameMatch = from?.match(/^([^<]+)/);
    const displayName = displayNameMatch ? displayNameMatch[1].trim() : 'Closecraft';
    const emailMatch = from?.match(/<([^>]+)>/);
    const extractedEmail = emailMatch ? emailMatch[1].trim() : from;

    sender = `${displayName || 'Closecraft'} <${smtpConfig.fromEmail}>`;
    if (!replyToAddress && extractedEmail && extractedEmail.toLowerCase() !== smtpConfig.fromEmail.toLowerCase()) {
      replyToAddress = extractedEmail;
    }
  }

  try {
    // 1. Prefer Resend: closecrafthq.com has a Resend DKIM record, so mail
    //    from @closecrafthq.com authenticates (DKIM-aligned DMARC pass).
    //    Gmail SMTP sends as the Gmail account instead, and the domain's own
    //    mail host (Truehost) discards those alerts to @closecrafthq.com
    //    mailboxes as high-probability spam (550, seen 11 Dec 2026).
    if (resend) {
      const { data, error } = await resend.emails.send({
        from: sender,
        to: [to],
        subject,
        html,
        text: text || html.replace(/<[^>]+>/g, ' '),
        ...(replyToAddress ? { replyTo: replyToAddress } : {}),
      });

      if (error) {
        console.error('[Resend Email Error]', error);
        return { success: false, error, provider: 'RESEND' };
      }

      console.log(`[Resend Email Dispatched] To: ${to}, Id: ${data?.id}`);
      return { success: true, data, provider: 'RESEND' };
    }

    // 2. Fallback: Gmail / custom SMTP when Resend is not configured.
    if (smtpConfig) {
      try {
        const mailOptions: any = {
          from: sender,
          to,
          subject,
          html,
          text: text || html.replace(/<[^>]+>/g, ' '),
        };
        if (replyToAddress) {
          mailOptions.replyTo = replyToAddress;
        }

        const info = await smtpConfig.transporter.sendMail(mailOptions);
        console.log(`[SMTP/Gmail Email Dispatched] To: ${to}, MessageId: ${info.messageId}`);
        return { success: true, data: { id: info.messageId }, provider: 'SMTP' };
      } catch (smtpErr: any) {
        console.error('[SMTP Email Delivery Failed]:', smtpErr.message);
        if (smtpConfig.isGmail) {
          console.error('[Gmail SMTP Tip]: Please ensure you use a 16-character Google App Password (not your account password) with GMAIL_USER and GMAIL_APP_PASSWORD in .env.local');
        }
        return { success: false, error: smtpErr.message, provider: 'SMTP' };
      }
    }

    // 3. Fallback: Log to console in local development / when credentials unconfigured
    console.log('\n======================================================');
    console.log(`[TRANSACTIONAL EMAIL DISPATCH (DEV MOCK)]`);
    console.log(`To: ${to}`);
    console.log(`From: ${sender}`);
    console.log(`Subject: ${subject}`);
    console.log(`Body:\n${html}`);
    console.log('======================================================\n');

    return {
      success: true,
      data: { id: `mock-${Date.now()}` },
      provider: 'DEV_MOCK',
    };
  } catch (err: any) {
    console.error('[sendTransactionalEmail Critical Exception]:', err);
    return { success: false, error: err?.message || 'Unknown email delivery error' };
  }
}
