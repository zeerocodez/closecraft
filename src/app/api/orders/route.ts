import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { createCustomerOrder, recordOrderPayment } from '@/lib/commitments/orderService';
import {
  requireWorkspaceMember,
  boundedString,
  moneyAmount,
  currencyCode,
  validDate,
  MUTATING_MEMBER_ROLES,
} from '@/lib/apiGuard';
import { rateLimit } from '@/lib/rateLimit';

/**
 * /api/orders (security review, 31 Dec 2026). Membership re-read from
 * the DB on every handler (JWT org claim alone never authorises),
 * money/date/currency validated through the shared guard (a negative
 * paymentAmount previously reduced amountPaid), lead/deal/assignee
 * ids verified inside this workspace before linking, rate limited,
 * generic 500s instead of raw error messages.
 */
async function guardOrResponse(mutating: boolean) {
  const session = await auth();
  const guard = await requireWorkspaceMember(
    db,
    session,
    mutating ? MUTATING_MEMBER_ROLES : undefined
  );
  if (!guard.ok) {
    return { response: NextResponse.json({ error: guard.error }, { status: guard.status }) };
  }
  return { guard };
}

export async function GET() {
  try {
    const { guard, response } = await guardOrResponse(false);
    if (response) return response;
    const orders = await db.customerOrder.findMany({
      where: { organizationId: guard!.caller.organizationId },
      include: {
        lead: { select: { id: true, name: true, phone: true } },
        commitments: {
          select: { id: true, title: true, status: true, dueDate: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return NextResponse.json({ success: true, orders });
  } catch (err) {
    console.error('[API /orders GET Error]:', err);
    return NextResponse.json({ error: 'Failed to fetch orders' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { guard, response } = await guardOrResponse(true);
    if (response) return response;
    const { organizationId, userId } = guard!.caller;

    const limiter = await rateLimit(`order-create:${userId}`, 30, 60 * 1000);
    if (!limiter.allowed) {
      return NextResponse.json({ error: 'Too many orders. Wait a minute and retry.' }, { status: 429 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }
    const title = boundedString(body.title, 'title', 200, 1);
    if (!title.ok) return NextResponse.json({ error: title.error }, { status: 400 });
    const agreed = moneyAmount(body.agreedAmount, 'agreedAmount', { min: 0.01 });
    if (!agreed.ok) return NextResponse.json({ error: agreed.error }, { status: 400 });
    const paid = moneyAmount(body.amountPaid ?? 0, 'amountPaid', { min: 0, max: agreed.value });
    if (!paid.ok) return NextResponse.json({ error: paid.error }, { status: 400 });
    const currency = currencyCode(body.currency || 'NGN');
    if (!currency.ok) return NextResponse.json({ error: currency.error }, { status: 400 });
    let deadline: Date | null = null;
    if (body.deadline) {
      const d = validDate(body.deadline, 'deadline');
      if (!d.ok) return NextResponse.json({ error: d.error }, { status: 400 });
      deadline = d.value;
    }
    const notes =
      body.fulfilmentNotes === undefined || body.fulfilmentNotes === null
        ? null
        : boundedString(body.fulfilmentNotes, 'fulfilmentNotes', 2000);
    if (notes && !notes.ok) return NextResponse.json({ error: notes.error }, { status: 400 });

    // Linked records must belong to this workspace.
    if (body.leadId) {
      const lead = await db.lead.findFirst({
        where: { id: String(body.leadId), organizationId },
        select: { id: true },
      });
      if (!lead) return NextResponse.json({ error: 'Lead not found in this workspace.' }, { status: 404 });
    }
    if (body.dealId) {
      const deal = await db.deal.findFirst({
        where: { id: String(body.dealId), organizationId },
        select: { id: true },
      });
      if (!deal) return NextResponse.json({ error: 'Deal not found in this workspace.' }, { status: 404 });
    }
    const assignedUserId = body.assignedUserId ? String(body.assignedUserId) : userId;
    const assignee = await db.organizationMember.findFirst({
      where: { userId: assignedUserId, organizationId },
      select: { id: true },
    });
    if (!assignee) {
      return NextResponse.json({ error: 'Assigned person is not a member of this workspace.' }, { status: 400 });
    }

    const order = await createCustomerOrder({
      organizationId,
      title: title.value,
      agreedAmount: agreed.value,
      amountPaid: paid.value,
      currency: currency.value,
      deadline,
      leadId: body.leadId ? String(body.leadId) : null,
      dealId: body.dealId ? String(body.dealId) : null,
      assignedUserId,
      fulfilmentNotes: notes ? notes.value : null,
      userId,
    });
    return NextResponse.json({ success: true, order });
  } catch (err) {
    console.error('[API /orders POST Error]:', err);
    return NextResponse.json({ error: 'Failed to create order' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const { guard, response } = await guardOrResponse(true);
    if (response) return response;
    const { organizationId, userId } = guard!.caller;

    const limiter = await rateLimit(`order-payment:${userId}`, 30, 60 * 1000);
    if (!limiter.allowed) {
      return NextResponse.json({ error: 'Too many updates. Wait a minute and retry.' }, { status: 429 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object' || !body.orderId) {
      return NextResponse.json({ error: 'orderId and paymentAmount are required' }, { status: 400 });
    }
    const payment = moneyAmount(body.paymentAmount, 'paymentAmount', { min: 0.01 });
    if (!payment.ok) return NextResponse.json({ error: payment.error }, { status: 400 });

    try {
      const order = await recordOrderPayment({
        orderId: String(body.orderId),
        organizationId,
        paymentAmount: payment.value,
        userId,
      });
      return NextResponse.json({ success: true, order });
    } catch {
      return NextResponse.json({ error: 'Order not found in this workspace.' }, { status: 404 });
    }
  } catch (err) {
    console.error('[API /orders PATCH Error]:', err);
    return NextResponse.json({ error: 'Failed to update order payment' }, { status: 500 });
  }
}
