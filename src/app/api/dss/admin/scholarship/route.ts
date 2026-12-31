import { NextResponse } from 'next/server';
import { logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import { requireDssAdmin, hasSession } from '@/lib/dss/admin-guard';
import {
  allScholarshipPrices,
  awardScholarship,
  getScholarshipDriveState,
} from '@/lib/dss/scholarship';
import { sendTransactionalEmailEvent } from '@/lib/email/service';
import { emailOptOutToken } from '@/lib/dss/account-claim';
import { dssBaseUrl } from '@/lib/dss/emails';

const plain = (msg: string, status = 400) => NextResponse.json({ error: msg }, { status });

async function guard() {
  const admin = await requireDssAdmin();
  if (!admin) {
    const signedIn = await hasSession();
    return { error: plain(signedIn ? 'Admin access needed.' : 'Please sign in.', signedIn ? 403 : 401) };
  }
  return { admin };
}

export async function GET() {
  const g = await guard();
  if (g.error) return g.error;
  const d = db as any;
  const { cohort, seats } = await getScholarshipDriveState(d);
  const awards = cohort
    ? await d.dssScholarshipAward.findMany({
        where: { cohortId: cohort.id }, orderBy: { createdAt: 'desc' }, take: 100,
      }).catch(() => [])
    : [];
  return NextResponse.json({
    cohort: cohort
      ? { id: cohort.id, name: cohort.name, scholarshipSeats: cohort.scholarshipSeats ?? 0, scholarshipOpen: Boolean(cohort.scholarshipOpen) }
      : null,
    seats,
    prices: allScholarshipPrices(),
    awards: awards.map((a: any) => ({
      id: a.id, learnerEmail: a.learnerEmail, learnerName: a.learnerName,
      productSlug: a.productSlug, status: a.status,
      fullTuitionNGN: a.fullTuitionNGN, payableNGN: a.payableNGN,
      createdAt: a.createdAt,
    })),
  });
}

export async function POST(req: Request) {
  const g = await guard();
  if (g.error) return g.error;
  const d = db as any;
  const body = await req.json().catch(() => ({}));
  const { cohort } = await getScholarshipDriveState(d);
  if (!cohort) return plain('Create the January cohort first (Cohorts page), then set scholarship seats.', 409);

  // Config: seats + open/closed on the current cohort.
  if (body.action === 'config') {
    const seats = Math.max(0, Math.min(cohort.cap ?? 45, Math.floor(Number(body.scholarshipSeats || 0))));
    try {
      await d.cohort.update({
        where: { id: cohort.id },
        data: { scholarshipSeats: seats, scholarshipOpen: Boolean(body.scholarshipOpen) },
      });
    } catch {
      return plain('Scholarship tables are not in the database yet — run the migration SQL, then try again.', 503);
    }
    const state = await getScholarshipDriveState(d);
    return NextResponse.json({
      message: state.seats.open
        ? `Scholarship drive open: ${state.seats.message}`
        : 'Scholarship drive saved (closed). Set seats above zero and open it when ready.',
      seats: state.seats,
    });
  }

  // Accept an applicant with a 50% scholarship.
  if (body.action === 'award') {
    const result = await awardScholarship(d, {
      learnerEmail: String(body.learnerEmail || ''),
      learnerName: body.learnerName || null,
      productSlug: String(body.productSlug || 'dss-career-sprint'),
      decidedBy: (g.admin as any).email || (g.admin as any).id || null,
    }).catch(() => ({ ok: false as const, error: 'Scholarship tables are not in the database yet — run the migration SQL, then try again.' }));
    if (!result.ok) return plain(result.error, 409);
    const award = result.award;
    if (!result.alreadyExisted) {
      // Award email: full tuition AND scholarship price AND saved.
      const price = allScholarshipPrices().find((p) => p.productSlug === award.productSlug);
      try {
        await sendTransactionalEmailEvent({
          templateId: 'DSS-22',
          recipientEmail: award.learnerEmail,
          recipientName: award.learnerName || '',
          data: {
            first_name: (award.learnerName || '').split(' ')[0] || 'there',
            price_line: price?.line || `Full tuition ₦${award.fullTuitionNGN.toLocaleString()} · With first-cohort scholarship (locked rate) you pay ₦${award.payableNGN.toLocaleString()} · You save ₦${(award.fullTuitionNGN - award.payableNGN).toLocaleString()}`,
            seats_line: 'Your scholarship seat is reserved for you. Complete checkout with this email address and your half-price tuition applies automatically — in full or instalments.',
            apply_url: `${dssBaseUrl()}/dss/scholarship`,
            unsubscribe_url: `${dssBaseUrl()}/api/dss/email-optout?email=${encodeURIComponent(award.learnerEmail)}&token=${emailOptOutToken(award.learnerEmail)}`,
          },
          deduplicationKey: `dss-scholarship-award-${award.id}`,
          sourceEvent: 'DSS_SCHOLARSHIP_AWARDED',
        });
      } catch (err) {
        logApiError('[Scholarship award email failed]', err);
      }
    }
    return NextResponse.json({
      message: result.alreadyExisted
        ? `${award.learnerEmail} already holds a scholarship for this programme (${award.status}).`
        : `Scholarship awarded to ${award.learnerEmail}: full tuition ₦${award.fullTuitionNGN.toLocaleString()}, they pay ₦${award.payableNGN.toLocaleString()}, saving ₦${(award.fullTuitionNGN - award.payableNGN).toLocaleString()}. Award email sent.`,
      award: { id: award.id, status: award.status },
    });
  }

  return plain('Unknown action.');
}
