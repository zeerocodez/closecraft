import { NextResponse } from 'next/server';
import { logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import { sendTransactionalEmail } from '@/lib/email';
import { dispatchNotificationAlert } from '@/lib/notifications/router';
import { z } from 'zod';
import { inngest } from '@/lib/inngest/client';
import { rateLimit, clientIp } from '@/lib/rateLimit';

const leadFormSchema = z.object({
  name: z.string().min(2, "Name is too short").max(100),
  business: z.string().min(2, "Business name is required").max(120),
  email: z.string().email("Invalid email address").max(180),
  phone: z.string().max(40).optional().nullable(),
  website: z.string().max(200).optional().nullable(),
  formType: z.string().optional().nullable(),
  monthlyLeadVolume: z.string().max(100).optional().nullable(),
  biggestSalesBottleneck: z.string().max(300).optional().nullable(),
  serviceInterest: z.string().max(100).optional().nullable(),
  needDescription: z.string().max(1000).optional().nullable(),
  teamSize: z.string().max(100).optional().nullable(),
  trainingObjective: z.string().max(300).optional().nullable(),
  whatYouSell: z.string().max(300).optional().nullable(),
  workloadVolume: z.string().max(100).optional().nullable(),
  // Discovery: closing capacity. Booked calls only become deals if a
  // named person closes them — captured at intake, never assumed.
  whoCloses: z.string().max(120).optional().nullable(),
  setterStatus: z.string().max(120).optional().nullable(),
  calendarCapacityPerWeek: z.string().max(60).optional().nullable(),
  closingAcknowledgement: z.string().max(20).optional().nullable(),
  ticketNgn: z.coerce.number().int().min(0).max(100000000).optional().nullable(),
  adSpendNgn: z.coerce.number().int().min(0).max(100000000).optional().nullable(),
  utmSource: z.string().max(120).optional().nullable(),
  utmMedium: z.string().max(120).optional().nullable(),
  utmCampaign: z.string().max(160).optional().nullable(),
  ref: z.string().max(80).optional().nullable(),
}).superRefine((data, ctx) => {
  if (data.formType === 'SERVICE_ENQUIRY') {
    if (!data.serviceInterest || data.serviceInterest.trim().length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['serviceInterest'],
        message: 'Please select a service interest',
      });
    }
    if (!data.needDescription || data.needDescription.trim().length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['needDescription'],
        message: 'Please provide a brief description of your need',
      });
    }
  } else if (data.formType === 'AUDIT' || data.formType === 'MANAGED_SALES' || !data.formType) {
    if (!data.monthlyLeadVolume || data.monthlyLeadVolume.trim().length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['monthlyLeadVolume'],
        message: 'Please select your monthly enquiry volume',
      });
    }
  }
  // TEARDOWN / GENERAL_INQUIRY: name + business + contact is enough to
  // start; qualification happens on the call, not by blocking the form.
});

export async function POST(request: Request) {
  // Rate limit: max 10 requests per 10 minutes per IP to prevent spam and resource exhaustion
  const ip = clientIp(request);
  const limiter = await rateLimit(`marketing-leads-form:${ip}`, 10, 10 * 60 * 1000);
  if (!limiter.allowed) {
    return NextResponse.json(
      { error: 'Too many submissions from this address. Please try again later.' },
      { status: 429 }
    );
  }

  try {
    const body = await request.json().catch(() => null);
    if (!body) {
      return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
    }

    // Honeypot spam check
    if (body.hpField || body.company_fax) {
      return NextResponse.json({ success: true, message: 'Enquiry received successfully.' }, { status: 201 });
    }

    // Normalise field aliases: every public caller (homepage modal,
    // /audit diagnostic, contact page) historically used different
    // names (company/leadVolume/primaryBottleneck) than this schema,
    // which made every Audit request fail validation. Accept them all.
    body.business = body.business ?? body.company;
    body.monthlyLeadVolume = body.monthlyLeadVolume ?? body.leadVolume;
    body.biggestSalesBottleneck =
      body.biggestSalesBottleneck ?? body.primaryBottleneck ?? body.bottleneck ?? body.message;
    if (body.ticketNgn === '' || body.ticketNgn === undefined) delete body.ticketNgn;
    if (body.adSpendNgn === '' || body.adSpendNgn === undefined) delete body.adSpendNgn;

    // Validate with Zod
    const result = leadFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        {
          error: result.error.issues[0]?.message || 'Please check the form and try again.',
          details: result.error.issues,
        },
        { status: 400 }
      );
    }

    const {
      name,
      business,
      email,
      phone,
      website,
      monthlyLeadVolume,
      biggestSalesBottleneck,
      formType,
      serviceInterest,
      needDescription,
      teamSize,
      trainingObjective,
      whatYouSell,
      workloadVolume,
      whoCloses,
      setterStatus,
      calendarCapacityPerWeek,
      closingAcknowledgement,
      ticketNgn,
      adSpendNgn,
      utmSource,
      utmMedium,
      utmCampaign,
      ref,
    } = result.data;

    // Server-bound tenant isolation: authenticate caller or resolve explicit workspace slug
    const { auth } = await import('@/lib/auth');
    const session = await auth().catch(() => null);
    let targetOrgId = session?.organizationId;

    if (!targetOrgId && (body.workspaceSlug || body.organizationSlug)) {
      const targetSlug = String(body.workspaceSlug || body.organizationSlug).trim();
      const matchedOrg = await db.organization.findUnique({
        where: { slug: targetSlug },
        select: { id: true }
      });
      if (matchedOrg) targetOrgId = matchedOrg.id;
    }

    if (!targetOrgId) {
      // Find dedicated platform acquisition tenant, never randomly fall back to customer workspaces
      const platformOrg = await db.organization.findFirst({
        where: { slug: { in: ['zeerocodes', 'closecraft', 'closecraft-hq', 'main', 'default'] } },
        select: { id: true }
      }) || await db.organization.findFirst({
        orderBy: { createdAt: 'asc' },
        select: { id: true }
      });
      targetOrgId = platformOrg?.id;
    }

    if (!targetOrgId) {
      return NextResponse.json(
        { error: 'Tenant routing required. Please specify a verified workspaceSlug or submit leads from your authenticated workspace.' },
        { status: 400 }
      );
    }

    const closingSummary = whoCloses || setterStatus || calendarCapacityPerWeek
      ? ` Closing capacity — who closes: ${whoCloses || 'not stated'}; appointment setter: ${setterStatus || 'not stated'}; calendar capacity: ${calendarCapacityPerWeek || 'not stated'} booked calls/week; owner-closes acknowledgement: ${closingAcknowledgement ? 'confirmed' : 'not confirmed'}.`
      : '';
    const noCloserYet = !!whoCloses && /nobody|no closer|need/i.test(whoCloses);

    // Determine submission type and structured metadata
    let submissionType = 'REVENUE_AUDIT';
    let leadSource = 'Website Revenue Audit Form';
    let leadMessage = '';

    if (formType === 'SERVICE_ENQUIRY') {
      const sanitizedInterest = serviceInterest?.trim() || 'General';
      submissionType = `SERVICE_ENQUIRY_${sanitizedInterest.toUpperCase().replace(/\s+/g, '_')}`;
      leadSource = `Website Service Enquiry (${sanitizedInterest})`;
      leadMessage = `Service Enquiry: ${sanitizedInterest} from ${business.trim()}.\nNeed: ${needDescription?.trim() || 'N/A'}${
        teamSize ? `\nTeam Size: ${teamSize}` : ''
      }${
        trainingObjective ? `\nTraining Objective: ${trainingObjective}` : ''
      }${
        whatYouSell ? `\nBusiness Offer / Sells: ${whatYouSell}` : ''
      }${
        workloadVolume ? `\nEstimated Workload: ${workloadVolume}` : ''
      }`;
    } else if (formType === 'TEARDOWN') {
      submissionType = 'LEAD_LEAK_TEARDOWN';
      leadSource = 'Website Free Lead Leak Teardown';
      leadMessage = `Free Lead Leak Teardown request from ${business.trim()}. Volume: ${monthlyLeadVolume || 'N/A'}. Bottleneck: ${biggestSalesBottleneck || 'N/A'}${website ? `. Website/Page: ${website}` : ''}${ticketNgn ? `. Ticket: NGN ${ticketNgn.toLocaleString('en-NG')}` : ''}.${closingSummary}`;
    } else if (formType === 'MANAGED_SALES') {
      submissionType = 'MANAGED_SALES_PROPOSAL';
      leadSource = 'Managed Sales Proposal Request';
      leadMessage = `Managed Sales Proposal Request from ${business.trim()}. Volume: ${monthlyLeadVolume || 'N/A'}. Follow-up problem: ${biggestSalesBottleneck || 'N/A'}.${closingSummary}`;
    } else {
      submissionType = 'LEAD_LEAK_AUDIT';
      leadSource = 'Website Lead Leak Audit (NGN 50,000)';
      leadMessage = `Lead Leak Audit request from ${business.trim()}. Volume: ${monthlyLeadVolume || 'N/A'}. Bottleneck: ${biggestSalesBottleneck || 'N/A'}${website ? `. Website/Page: ${website}` : ''}${ticketNgn ? `. Ticket: NGN ${ticketNgn.toLocaleString('en-NG')}` : ''}${adSpendNgn ? `. Ad spend: NGN ${adSpendNgn.toLocaleString('en-NG')}` : ''}.${closingSummary}`;
    }

    const customData = JSON.stringify({
      business: business.trim(),
      website: website?.trim() || null,
      phone: phone ? phone.trim() : null,
      submissionType,
      formType: formType || 'REVENUE_AUDIT',
      serviceInterest: serviceInterest || null,
      needDescription: needDescription || null,
      teamSize: teamSize || null,
      trainingObjective: trainingObjective || null,
      whatYouSell: whatYouSell || null,
      workloadVolume: workloadVolume || null,
      monthlyLeadVolume: monthlyLeadVolume || null,
      biggestSalesBottleneck: biggestSalesBottleneck || null,
      whoCloses: whoCloses || null,
      setterStatus: setterStatus || null,
      calendarCapacityPerWeek: calendarCapacityPerWeek || null,
      closingAcknowledgement: closingAcknowledgement || null,
      ticketNgn: ticketNgn ?? null,
      adSpendNgn: adSpendNgn ?? null,
      utm: { source: utmSource || null, medium: utmMedium || null, campaign: utmCampaign || null, ref: ref || null },
    });

    // Directly persist lead to the database (Single Source of Truth)
    const lead = await db.lead.create({
      data: {
        name: name.trim(),
        email: email.toLowerCase().trim(),
        phone: phone ? phone.trim() : null,
        source: leadSource,
        message: leadMessage,
        status: 'NEW',
        organizationId: targetOrgId,
      },
    });

    // Pathway link: a Teardown/Audit request immediately becomes a
    // scored-workspace record in Admin -> Teardown & Lead Leak Audits,
    // prefilled — no retyping, no lost request. Fail-soft until the
    // LeadLeakAudit migration has been run (lead is already saved).
    let auditId: string | null = null;
    if (formType === 'TEARDOWN' || formType === 'AUDIT' || !formType) {
      try {
        const audit = await (db as any).leadLeakAudit.create({
          data: {
            mode: formType === 'TEARDOWN' ? 'TEARDOWN' : 'AUDIT',
            status: 'DRAFT',
            business: business.trim(),
            contact: `${name.trim()} · ${email.toLowerCase().trim()}${phone ? ` · ${phone.trim()}` : ''}`,
            windowLabel: `Intake ${new Date().toISOString().slice(0, 10)} · volume ${monthlyLeadVolume || 'n/a'}${website ? ` · ${website}` : ''}`,
            ticketNgn: ticketNgn ?? null,
            adSpendNgn: adSpendNgn ?? null,
            nextStep: (formType === 'TEARDOWN'
              ? 'Review public Page/site/ads, deliver 3 leaks on a 15-min call, decide Audit/Sprint fit.'
              : 'Confirm NGN 50,000 cleared, send intake records list, start 48h clock when records complete.')
              + (noCloserYet
                ? ' CLOSING GAP: no closer yet — agree owner-closes, in-house training or recruitment before ads-live; guarantee clock does not start until closing capacity is agreed in writing.'
                : whoCloses
                  ? ` Closer: ${whoCloses}; setter: ${setterStatus || 'not stated'}; calendar capacity ${calendarCapacityPerWeek || 'not stated'}/week — confirm on discovery call.`
                  : ' Closing capacity not stated — ask who closes, setter status and calendar capacity on the discovery call.'),
            createdById: 'public-intake',
            leadId: lead.id,
          },
        });
        auditId = audit.id;
      } catch (auditErr) {
        console.warn('[Leads API] LeadLeakAudit intake record not created (migration pending?):', auditErr);
      }
    }

    // Scoreboard + inbox: capture attribution/qualification and make
    // the enquiry visible as a thread (previously /api/leads leads
    // never appeared in either).
    try {
      const { recordCaptureSafe } = await import('@/lib/capture/service');
      await recordCaptureSafe(db as any, lead.id, {
        source: leadSource || 'PUBLIC_WEBSITE',
        utmSource, utmMedium, utmCampaign, referralCode: ref,
      });
      const { ensureEnquiryThread } = await import('@/lib/inbox/enquiryThread');
      await ensureEnquiryThread({
        organizationId: targetOrgId, leadId: lead.id,
        phone: phone || null, enquiryText: leadMessage,
        fallbackText: 'Website enquiry',
      });
    } catch (captureErr) {
      console.warn('[Leads API] capture/thread notice:', captureErr);
    }

    // Directly evaluate via RevenueEngine for immediate intelligence
    try {
      const { RevenueEngine } = await import('@/lib/revenue-engine/engine');
      await RevenueEngine.processNewLead(lead.id);
    } catch (engineErr) {
      console.warn('[Leads API] RevenueEngine evaluation notice:', engineErr);
    }

    // If this is an active service enquiry, pause conflicting marketing promotional messages
    if (formType === 'SERVICE_ENQUIRY') {
      try {
        const { pauseForServiceEnquiry } = await import('@/lib/marketing/welcomeSequence');
        await pauseForServiceEnquiry(email.toLowerCase().trim(), 'Service Enquiry Submitted');
      } catch {
        // Non-blocking
      }
    }

    // Fire event to Inngest background bus if available
    try {
      await inngest.send({
        name: 'revenue/lead.created',
        data: {
          leadId: lead.id,
          organizationId: targetOrgId,
          name: lead.name,
          email: lead.email,
          source: lead.source,
          message: lead.message,
          customData,
        },
      });
    } catch (inngestErr) {
      console.warn('[Leads API] Inngest event dispatch failed (lead safely persisted to DB):', inngestErr);
    }

    // Send a transactional email welcoming the new applicant
    try {
      const isServiceEnquiry = formType === 'SERVICE_ENQUIRY';
      const emailSubject = isServiceEnquiry
        ? `Service Enquiry Received - Closecraft (${serviceInterest || 'Sales Support'})`
        : 'Revenue Audit Request Received - Closecraft';

      const emailHtml = isServiceEnquiry
        ? `
          <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; color: #333;">
            <h2 style="color: #248277;">Service Enquiry Received</h2>
            <p>Hi ${name.trim().split(' ')[0]},</p>
            <p>We've received your enquiry regarding <strong>${serviceInterest || 'Sales Support'}</strong> for <strong>${business.trim()}</strong>.</p>
            <p>Our sales solutions team is reviewing your requirements and will reach out to discuss working arrangements, scope, and next steps.</p>
            <p style="font-size: 12px; color: #666; margin-top: 24px; border-top: 1px solid #eee; padding-top: 12px;">
              Submitting this enquiry does not commit you to a paid plan or managed service. Scope and commercial terms are confirmed before any engagement begins.
            </p>
            <p>Best regards,<br>Closecraft Team</p>
          </div>
        `
        : `
          <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; color: #333;">
            <h2 style="color: #248277;">Audit Request Received</h2>
            <p>Hi ${name.trim().split(' ')[0]},</p>
            <p>We've received your request for a Revenue Audit for <strong>${business.trim()}</strong>.</p>
            <p>Our team is reviewing your details regarding your current lead volume (${monthlyLeadVolume || 'N/A'}) and the bottleneck you're experiencing (${biggestSalesBottleneck || 'N/A'}).</p>
            <p>You will hear from us shortly to schedule your audit call.</p>
            <p>Best regards,<br>Closecraft Team</p>
          </div>
        `;

      await sendTransactionalEmail({
        to: email.toLowerCase().trim(),
        subject: emailSubject,
        html: emailHtml,
      });

      // Dispatch alert to Sales & Admin inboxes (sales@closecrafthq.com, info@closecrafthq.com)
      const leadNotes = (needDescription || biggestSalesBottleneck || 'None provided') + closingSummary;
      await dispatchNotificationAlert({
        category: 'SALES',
        subject: `🔔 New Lead / Audit Request: ${name} (${business})`,
        text: `New Lead Submitted!\n\nName: ${name}\nBusiness: ${business}\nEmail: ${email}\nPhone: ${phone || 'None'}\nDetails: ${leadNotes}\n\nView in Closecraft: https://www.closecrafthq.com/${auditId ? 'admin/audits' : 'leads'}`,
        html: `<div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h2 style="color: #248277;">🔔 New Lead / Revenue Audit Enquiry</h2>
          <div style="background: #f4f6f8; border-left: 4px solid #248277; padding: 12px 16px; margin: 16px 0;">
            <p style="margin: 0; font-size: 16px; font-weight: bold; color: #111;">${name} (${business})</p>
            <p style="margin: 4px 0 0 0; font-size: 14px; color: #444;">Email: <a href="mailto:${email}">${email}</a></p>
            <p style="margin: 4px 0 0 0; font-size: 14px; color: #444;">Phone: <strong>${phone || 'Not provided'}</strong></p>
            <p style="margin: 8px 0 0 0; font-size: 13px; color: #555;">Details / Bottleneck: ${leadNotes}</p>
          </div>
          <p><a href="https://www.closecrafthq.com/leads" style="background: #248277; color: white; padding: 10px 18px; border-radius: 8px; text-decoration: none; font-weight: bold; display: inline-block;">View Leads in CRM &rarr;</a></p>
        </div>`,
      });
    } catch (emailErr) {
      logApiError('[Leads API] Email dispatch failed:', emailErr);
    }

    return NextResponse.json({ success: true, lead: { id: lead.id, name: lead.name }, auditId }, { status: 201 });
  } catch (error) {
    logApiError('Failed to create lead:', error);
    return NextResponse.json({ error: 'Failed to create lead' }, { status: 500 });
  }
}
