import { NextResponse } from 'next/server';
import { safePublicError, logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import { requireDssAdmin, hasSession } from '@/lib/dss/admin-guard';
import {
  PlacementError,
  createEmployer,
  createPlacement,
  getPlacementBoard,
  updateEmployer,
  updatePlacementStatus,
  type PlacementDb,
} from '@/lib/dss/placement';
import { sendPlacementMatchEmail } from '@/lib/dss/emails';
import { recordFunnelEvent } from '@/lib/dss/cohort-service';

/**
 * DSS Stage 5 placement board API (11 Dec 2026).
 *
 * GET  → employers, placements and the certified talent pool for the
 *        caller's organisation.
 * POST → one action per request:
 *        { action: 'create-employer', ... }
 *        { action: 'update-employer', employerId, ... }
 *        { action: 'create-placement', studentId, employerId, role, ... }
 *        { action: 'update-placement-status', placementId, status, ... }
 *
 * Guard: session + OWNER/ADMIN of the session's own organisation (or
 * platform SUPER_ADMIN). The organisation always comes from the
 * session, never from the request. Eligibility (certification 12/16)
 * is enforced in the service layer, not here.
 */

type GuardResult =
  | { admin: NonNullable<Awaited<ReturnType<typeof requireDssAdmin>>>; error: null }
  | { admin: null; error: NextResponse };

async function guard(): Promise<GuardResult> {
  const admin = await requireDssAdmin();
  if (admin) return { admin, error: null };
  const signedIn = await hasSession();
  return {
    admin: null,
    error: NextResponse.json(
      { error: signedIn ? 'DSS admin access is required.' : 'Authentication required.' },
      { status: signedIn ? 403 : 401 },
    ),
  };
}

export async function GET() {
  const { admin, error } = await guard();
  if (error) return error;
  const board = await getPlacementBoard(db as unknown as PlacementDb, admin.organizationId);
  return NextResponse.json({ success: true, ...board });
}

export async function POST(request: Request) {
  const { admin, error } = await guard();
  if (error) return error;
  let body: any = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Send the details as JSON.' }, { status: 400 });
  }
  const placementDb = db as unknown as PlacementDb;
  const base = { organizationId: admin.organizationId, actorUserId: admin.userId };
  try {
    switch (body?.action) {
      case 'create-employer': {
        const employer = await createEmployer(placementDb, { ...base, ...body });
        return NextResponse.json({ success: true, employer });
      }
      case 'update-employer': {
        const employer = await updateEmployer(placementDb, { ...base, ...body });
        return NextResponse.json({ success: true, employer });
      }
      case 'create-placement': {
        const placement = await createPlacement(placementDb, { ...base, ...body });
        // Funnel PLACE + match email (best-effort, never blocks).
        try {
          await recordFunnelEvent(db as any, {
            organizationId: admin.organizationId, event: 'DSS_FUNNEL_PLACE',
            resourceId: placement.id, metadata: { role: placement.role },
          });
          const profile = await (db as any).studentProfile.findUnique({
            where: { id: placement.studentId },
            include: { user: { select: { name: true, email: true } } },
          });
          const employer = await (db as any).placementEmployer.findUnique({ where: { id: placement.employerId } });
          if (profile?.user?.email && employer) {
            await sendPlacementMatchEmail({
              email: profile.user.email, name: profile.user.name,
              employerName: employer.name,
              roleTitle: placement.role === 'CLOSER' ? 'Closer' : 'Setter',
              placementId: placement.id,
            });
          }
        } catch (err) { logApiError('[DSS placement email/funnel]', err); }
        return NextResponse.json({ success: true, placement });
      }
      case 'update-placement-status': {
        const placement = await updatePlacementStatus(placementDb, { ...base, ...body });
        return NextResponse.json({ success: true, placement });
      }
      default:
        return NextResponse.json(
          { error: 'Unknown action. Use create-employer, update-employer, create-placement, or update-placement-status.' },
          { status: 400 },
        );
    }
  } catch (err) {
    if (err instanceof PlacementError) {
      return NextResponse.json({ error: safePublicError(err, 'Something went wrong. Please try again.', 400), code: err.code }, { status: 400 });
    }
    logApiError('DSS placement action failed', err);
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }
}
