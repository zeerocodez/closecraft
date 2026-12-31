import { NextResponse } from 'next/server';
import { safePublicError, logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import { recordEnquiry } from '@/lib/dss/affiliate-store';
import { resolveDssOrganizationId } from '@/lib/dss/home-org';
import { rateLimit, clientIp } from '@/lib/rateLimit';

export async function POST(req: Request) {
  // Rate limit: max 10 submissions per 10 minutes per IP
  const ip = clientIp(req);
  const limiter = await rateLimit(`dss-apply:${ip}`, 10, 10 * 60 * 1000);
  if (!limiter.allowed) {
    return NextResponse.json(
      { error: 'Too many submissions. Please wait a few minutes before trying again.' },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const {
      fullName,
      email,
      phone,
      timezone,
      route,
      salesExperience,
      learningGoal,
      canProtectHours,
      companySponsorship,
      referral,
      website, // Honeypot spam trap
    } = body;

    // Honeypot trap: bots filling invisible website field get fake immediate success
    if (website) {
      return NextResponse.json({
        success: true,
        message: 'Your application has been received. We will contact you using the details provided with programme information and the next step.',
      });
    }

    // Server-side validation
    if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2) {
      return NextResponse.json({ error: 'Please enter your full name.' }, { status: 400 });
    }

    const cleanEmail = typeof email === 'string' ? email.toLowerCase().trim() : '';
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json({ error: 'Please provide a valid email address.' }, { status: 400 });
    }

    if (!phone || typeof phone !== 'string' || phone.trim().length < 6) {
      return NextResponse.json({ error: 'Please enter a valid phone or WhatsApp number.' }, { status: 400 });
    }

    if (!timezone || typeof timezone !== 'string') {
      return NextResponse.json({ error: 'Please select your time zone.' }, { status: 400 });
    }

    const validRoutes = ['Remote Sales Starter', 'Business Builder'];
    if (!route || !validRoutes.includes(route)) {
      return NextResponse.json(
        { error: 'Please select an application route (Remote Sales Starter or Business Builder).' },
        { status: 400 }
      );
    }

    if (!salesExperience || typeof salesExperience !== 'string') {
      return NextResponse.json({ error: 'Please indicate your current sales experience level.' }, { status: 400 });
    }

    if (!learningGoal || typeof learningGoal !== 'string' || learningGoal.trim().length < 5) {
      return NextResponse.json({ error: 'Please share your main learning goal for the sprint.' }, { status: 400 });
    }

    if (canProtectHours !== true) {
      return NextResponse.json(
        { error: 'You must confirm that you can protect approximately 21 hours each week for the sprint.' },
        { status: 400 }
      );
    }

    // Deduplication check: check if submission with same email exists within last 24 hours
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const existingRecentLead = await db.lead.findFirst({
      where: {
        email: cleanEmail,
        createdAt: { gte: oneDayAgo },
        source: { contains: 'DSS' },
      },
    });

    if (existingRecentLead) {
      // Deduplicated: return success message without duplicating record
      return NextResponse.json({
        success: true,
        deduplicated: true,
        message: 'Your application has been received. We will contact you using the details provided with programme information and the next step.',
      });
    }

    // Scope the lead to the DSS home organisation (Sprint course
    // owner), never an unordered findFirst guess — that mismatch hid
    // real applicants from DSS Admin (11 Dec 2026).
    const homeOrgId = await resolveDssOrganizationId(db as any, null);
    const org = homeOrgId ? { id: homeOrgId } : null;

    // Create the Lead in the Revenue Engine with stage and qualification data
    const lead = await db.lead.create({
      data: {
        name: fullName.trim(),
        email: cleanEmail,
        phone: phone.trim(),
        type: 'MARKETING_LEAD',
        status: 'NEW',
        source: referral ? `DSS Referral (${referral})` : 'DSS 4-Week Sprint Application',
        organizationId: org?.id,
        buyingIntent: 85,
        message: `Flagship 4-Week Sprint Application | Route: ${route} | Experience: ${salesExperience} | Timezone: ${timezone} | Goal: ${learningGoal.trim()} | Sponsorship: ${companySponsorship?.trim() || 'Self-funded'}`,
        qualificationData: {
          create: {
            authority: companySponsorship ? 'Corporate/Employer Sponsorship' : 'Self-funded',
            timeline: 'Next Confirmed Cohort (4-Week Sprint)',
            need: learningGoal.trim(),
            budget: 'Tuition review pending cohort schedule',
            customData: JSON.stringify({
              programme: 'DSS Four-Week Remote Sales Sprint',
              route,
              salesExperience,
              timezone,
              committedHoursWeekly: 21,
              companySponsorship: companySponsorship?.trim() || null,
              stage: 'APPLICATION_RECEIVED',
              submittedAt: new Date().toISOString(),
              referral: referral || null,
            }),
          },
        },
      },
    });

    // Create the initial Revenue Action for admissions review
    if (org?.id) {
      await db.revenueAction.create({
        data: {
          type: 'REVIEW_DSS_APPLICATION',
          reason: `New DSS Sprint application requires admission review (${route})`,
          priority: 85,
          recommendedActor: 'HUMAN',
          status: 'PENDING',
          organizationId: org.id,
          leadId: lead.id,
        },
      });
    }

    // Also record in affiliate store for referral tracking & partner attribution
    try {
      await recordEnquiry({
        name: fullName.trim(),
        email: cleanEmail,
        phone: phone.trim(),
        goal: `${route}: ${learningGoal.trim()}`,
        route,
        referral: referral || undefined,
      });
    } catch (err) {
      logApiError('Affiliate store record notice:', err);
    }

    // Automatic admissions: no readiness on this path yet, so the
    // pipeline sends the readiness invite automatically (DSS-29).
    if (org?.id) {
      try {
        const { processApplicant } = await import('@/lib/dss/auto-admissions');
        await processApplicant(db as any, {
          lead: { id: lead.id, name: fullName.trim(), email: cleanEmail },
          organizationId: org.id,
          programme: 'SPRINT',
          readinessResult: null,
        });
      } catch (err) { logApiError('[DSS auto-admissions invite]', err); }
    }

    // Trigger DSS-01 Application Received transactional email (non-blocking)
    try {
      const { sendTransactionalEmailEvent } = await import('@/lib/email/service');
      const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://www.closecrafthq.com';
      await sendTransactionalEmailEvent({
        templateId: 'DSS-01',
        recipientEmail: cleanEmail,
        recipientName: fullName.trim(),
        data: {
          first_name: fullName.trim().split(' ')[0] || 'there',
          programme_name: 'DSS Four-Week Remote Sales Sprint',
          cohort_name: 'Cohort 001',
          review_required: true,
          application_url: `${baseUrl}/dss/apply`,
          application_reference: `DSS-APP-${lead.id.substring(0, 8).toUpperCase()}`,
        },
        deduplicationKey: `dss-app-${lead.id}`,
        sourceEvent: 'DSS_APPLICATION_SUBMITTED',
        organizationId: org?.id,
      });
    } catch (emailErr) {
      logApiError('[DSS-01 Send Notice]', emailErr);
    }

    // Dispatch alert to DSS team (dss@closecrafthq.com, info@closecrafthq.com)
    try {
      const { dispatchNotificationAlert } = await import('@/lib/notifications/router');
      await dispatchNotificationAlert({
        category: 'DSS',
        subject: `New DSS Sprint application: ${fullName.trim()} (${route})`,
        text: `New Digital Sales School Application Received!\n\nApplicant: ${fullName.trim()} (${cleanEmail})\nPhone: ${phone.trim()}\nRoute: ${route}\nExperience: ${salesExperience}\nTimezone: ${timezone}\nGoal: ${learningGoal.trim()}\nSponsorship: ${companySponsorship?.trim() || 'Self-funded'}\n\nReview Admissions: https://www.closecrafthq.com/dss/admin/applications`,
        html: `<div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h2 style="color: #0A2E6E;">New DSS 4-Week Sprint application</h2>
          <div style="background: #f4f6f8; border-left: 4px solid #248277; padding: 12px 16px; margin: 16px 0;">
            <p style="margin: 0; font-size: 16px; font-weight: bold; color: #111;">${fullName.trim()}</p>
            <p style="margin: 4px 0 0 0; font-size: 14px; color: #444;">Email: <a href="mailto:${cleanEmail}">${cleanEmail}</a> | Phone: ${phone.trim()}</p>
            <p style="margin: 4px 0 0 0; font-size: 14px; color: #444;">Route: <strong>${route}</strong> | Experience: <strong>${salesExperience}</strong></p>
            <p style="margin: 4px 0 0 0; font-size: 14px; color: #444;">Goal: <em>${learningGoal.trim()}</em></p>
            <p style="margin: 4px 0 0 0; font-size: 14px; color: #444;">Sponsorship: ${companySponsorship?.trim() || 'Self-funded'}</p>
          </div>
          <p><a href="https://www.closecrafthq.com/dss/admin/applications" style="background: #248277; color: white; padding: 10px 18px; border-radius: 8px; text-decoration: none; font-weight: bold; display: inline-block;">Open Admissions Queue &rarr;</a></p>
        </div>`,
      });
    } catch (alertErr) {
      console.warn('[DSS Application Alert Notice]', alertErr);
    }

    return NextResponse.json({
      success: true,
      message: 'Your application has been received. We will contact you using the details provided with programme information and the next step.',
    });
  } catch (error: unknown) {
    logApiError('DSS sprint application error:', error);
    const message = safePublicError(error, 'Failed to submit application', 500);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
