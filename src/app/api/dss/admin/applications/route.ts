import { NextResponse } from 'next/server';
import { logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import { requireDssAdmin, hasSession } from '@/lib/dss/admin-guard';
import {
  APPLICATION_ACTION_MESSAGES,
  APPLICATION_ACTION_STATUS,
  classifyDssLead,
  isApplicationAction,
  type ApplicationAction,
} from '@/lib/dss/admin-applications';
import {
  acceptApplication,
  programmeForApplicant,
  PROGRAMME_LABELS,
  type AcceptMode,
  type AcceptProgramme,
} from '@/lib/dss/admin-accept';

/**
 * DSS admin application actions (11 Dec 2026).
 *
 * POST { leadId, action: contacted | approve | decline | reopen }
 * Moves the applicant's Lead status (NEW / CONTACTED / QUALIFIED /
 * LOST) and closes the pending "review application" task when the
 * decision is made. No email is sent from here — contacting and the
 * kind decline draft stay in Emmanuel's hands on the Applications page.
 *
 * Guard: session + OWNER/ADMIN of the session organisation (or
 * SUPER_ADMIN). The lead must classify as a DSS school
 * application/enquiry (the DSS source namespace — see dssLeadScope in
 * admin-applications.ts for why the org stamp cannot be trusted:
 * public apply paths stamped an unordered findFirst organisation, so
 * a real applicant's lead routinely carries a different org than the
 * admin session). Non-DSS tenant leads can never be touched here.
 */

const plain = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  const admin = await requireDssAdmin();
  if (!admin) {
    const signedIn = await hasSession();
    return plain(
      signedIn ? 'DSS admin access is required.' : 'Please sign in first.',
      signedIn ? 403 : 401,
    );
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return plain('Please send that again.', 400);
  }

  const leadId = typeof body?.leadId === 'string' ? body.leadId : '';
  const action = body?.action;
  if (!leadId || (!isApplicationAction(action) && action !== 'accept')) {
    return plain('Choose an applicant and an action, then try again.', 400);
  }

  try {
    const lead = await db.lead.findUnique({
      where: { id: leadId },
      select: { id: true, name: true, email: true, source: true, message: true, organizationId: true, status: true },
    });
    if (!lead || !classifyDssLead(lead)) {
      return plain('That applicant could not be found. Refresh the list and try again.', 404);
    }

    if (action === 'accept') {
      const mode: AcceptMode =
        body?.mode === 'scholarship-full' || body?.mode === 'scholarship-partial'
          ? body.mode
          : 'standard';
      const programme: AcceptProgramme =
        body?.programme === 'FLAGSHIP' || body?.programme === 'SPRINT'
          ? body.programme
          : programmeForApplicant(null, lead.message);
      const result = await acceptApplication(db as any, {
        lead: { id: lead.id, name: lead.name, email: lead.email },
        organizationId: admin.organizationId,
        actorUserId: admin.userId,
        actorRole: admin.role,
        programme,
        mode,
      });
      if (!result.ok) {
        return plain(result.message, 409);
      }
      // Welcome/claim email — best-effort, deduped by lead, never sent
      // twice for an already-accepted person. Scholarship wording is
      // dignified: a place awarded, never pity framing.
      let emailNote = '';
      if (!result.alreadyAccepted) {
        try {
          if (result.accountCreated && result.claimToken) {
            const { sendClaimWelcomeEmail } = await import('@/lib/dss/emails');
            await sendClaimWelcomeEmail({
              email: lead.email,
              name: lead.name,
              programmeName: PROGRAMME_LABELS[programme],
              claimToken: result.claimToken,
              reference: `accept-${lead.id}`,
            });
            emailNote = ' A welcome email with their set-password link is on its way.';
          } else {
            const { sendTransactionalEmailEvent } = await import('@/lib/email/service');
            const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://www.closecrafthq.com';
            await sendTransactionalEmailEvent({
              templateId: 'DSS-04',
              recipientEmail: lead.email,
              recipientName: lead.name,
              data: {
                first_name: lead.name.split(' ')[0] || 'there',
                programme_name: PROGRAMME_LABELS[programme],
                cohort_name: result.cohortName || 'your DSS cohort',
                dashboard_url: `${baseUrl}/dss/dashboard`,
                has_live_schedule: false,
              },
              deduplicationKey: `dss-accept-${lead.id}`,
              sourceEvent: mode === 'standard' ? 'DSS_APPLICATION_ACCEPTED' : 'DSS_SCHOLARSHIP_ACCEPTED',
              organizationId: admin.organizationId,
            });
            emailNote = ' A welcome email is on its way.';
          }
        } catch (err) {
          logApiError('[dss-admin-applications] welcome email failed:', err);
          emailNote = ' The welcome email could not be sent — please message them directly.';
        }
      }
      return NextResponse.json({
        success: true,
        status: 'ACCEPTED',
        alreadyAccepted: result.alreadyAccepted,
        seatsRemaining: result.seatsRemaining,
        message: result.message + emailNote,
      });
    }

    const status = APPLICATION_ACTION_STATUS[action as ApplicationAction];
    await db.lead.update({
      where: { id: lead.id },
      data: {
        status,
        ...(action === 'decline'
          ? { disqualificationReason: 'Declined from DSS admin Applications (kind decline).' }
          : {}),
        ...(action === 'reopen' ? { disqualificationReason: null } : {}),
      },
    });

    // Close the admissions review task once a decision exists; reopening
    // leaves history as-is (a fresh decision will close it again).
    if (action !== 'reopen') {
      await db.revenueAction
        .updateMany({
          where: { leadId: lead.id, type: 'REVIEW_DSS_APPLICATION', status: 'PENDING' },
          data: { status: 'COMPLETED', executedAt: new Date(), result: `Admin action: ${action}` },
        })
        .catch((err) => logApiError('[dss-admin-applications] review task close failed:', err));
    }

    return NextResponse.json({
      success: true,
      status,
      message: APPLICATION_ACTION_MESSAGES[action as ApplicationAction],
    });
  } catch (err) {
    logApiError('[dss-admin-applications] action failed:', err);
    return plain('That did not save. Please try again in a moment.', 500);
  }
}
