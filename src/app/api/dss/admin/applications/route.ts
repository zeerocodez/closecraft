import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireDssAdmin, hasSession } from '@/lib/dss/admin-guard';
import {
  APPLICATION_ACTION_MESSAGES,
  APPLICATION_ACTION_STATUS,
  classifyDssLead,
  isApplicationAction,
} from '@/lib/dss/admin-applications';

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
 * SUPER_ADMIN). The lead must be a DSS application/enquiry belonging
 * to that organisation (or a platform-owned DSS lead with no org) —
 * another tenant's lead can never be touched from here.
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
  if (!leadId || !isApplicationAction(action)) {
    return plain('Choose an applicant and an action, then try again.', 400);
  }

  try {
    const lead = await db.lead.findUnique({
      where: { id: leadId },
      select: { id: true, source: true, message: true, organizationId: true, status: true },
    });
    if (!lead || !classifyDssLead(lead)) {
      return plain('That applicant could not be found. Refresh the list and try again.', 404);
    }
    if (lead.organizationId && lead.organizationId !== admin.organizationId) {
      return plain('That applicant belongs to another workspace.', 403);
    }

    const status = APPLICATION_ACTION_STATUS[action];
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
        .catch((err) => console.error('[dss-admin-applications] review task close failed:', err));
    }

    return NextResponse.json({
      success: true,
      status,
      message: APPLICATION_ACTION_MESSAGES[action],
    });
  } catch (err) {
    console.error('[dss-admin-applications] action failed:', err);
    return plain('That did not save. Please try again in a moment.', 500);
  }
}
