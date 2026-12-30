import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { requireSuperAdmin } from '@/lib/apiSecurity';
import { writeSensitiveAuditLog } from '@/lib/guardrails/audit';

export const dynamic = 'force-dynamic';

/**
 * Operator-only WhatsApp Phone Number ID lookup + safe disconnect.
 *
 * Why this exists: a Phone Number ID routes inbound webhooks to exactly one
 * workspace, so connecting it elsewhere returns 409. Until now there was no
 * way to see WHICH workspace holds it, or to release it when that workspace
 * is stale/test and the owner cannot switch into it.
 *
 * Safety rules:
 * - SUPER_ADMIN / OPERATOR only (requireSuperAdmin re-checks the DB role).
 * - The stored access token is NEVER selected or returned — lookup returns
 *   workspace identity only.
 * - Disconnect requires re-typing the exact Phone Number ID as confirmation,
 *   wipes phone ID + WABA ID + stored token, and writes an audit log.
 * - After disconnect the number can be reconnected from the target
 *   workspace's Settings (operator manual form or Embedded Signup); the
 *   normal connect path re-validates with Meta and re-subscribes the WABA.
 */

const PHONE_ID_RE = /^\d{5,25}$/;

async function requireOperator() {
  const session = await auth();
  const check = await requireSuperAdmin(session);
  if (!check.authorized) {
    return { ok: false as const, response: check.response || NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  }
  return { ok: true as const, user: check.user as { id: string; role: string; email: string } };
}

async function findHolder(phoneNumberId: string) {
  return db.organization.findFirst({
    where: { whatsappPhoneNumberId: phoneNumberId },
    select: {
      id: true,
      name: true,
      slug: true,
      status: true,
      whatsappNumber: true,
      whatsappBusinessAccountId: true,
      updatedAt: true,
      members: {
        where: { role: 'OWNER' },
        select: { user: { select: { email: true, name: true } } },
        take: 3,
      },
    },
  });
}

function present(holder: NonNullable<Awaited<ReturnType<typeof findHolder>>>) {
  return {
    organizationId: holder.id,
    workspaceName: holder.name,
    workspaceSlug: holder.slug,
    workspaceStatus: holder.status,
    displayPhoneNumber: holder.whatsappNumber,
    whatsappBusinessAccountId: holder.whatsappBusinessAccountId,
    owners: holder.members.map((m) => ({ email: m.user.email, name: m.user.name })),
    updatedAt: holder.updatedAt,
  };
}

/** GET /api/admin/whatsapp/phone?phoneNumberId=123 — who holds this number? */
export async function GET(req: NextRequest) {
  const op = await requireOperator();
  if (!op.ok) return op.response;

  const phoneNumberId = (req.nextUrl.searchParams.get('phoneNumberId') || '').trim();
  if (!PHONE_ID_RE.test(phoneNumberId)) {
    return NextResponse.json({ error: 'Enter a valid WhatsApp Phone Number ID (digits only).' }, { status: 400 });
  }

  const holder = await findHolder(phoneNumberId);
  if (!holder) {
    return NextResponse.json({ connected: false, phoneNumberId, message: 'No workspace holds this Phone Number ID. It can be connected now.' });
  }
  return NextResponse.json({ connected: true, phoneNumberId, holder: present(holder) });
}

/**
 * POST /api/admin/whatsapp/phone
 * { phoneNumberId, confirmPhoneNumberId, reason? } — release the number.
 */
export async function POST(req: NextRequest) {
  const op = await requireOperator();
  if (!op.ok) return op.response;

  const body = await req.json().catch(() => ({}));
  const phoneNumberId = String(body.phoneNumberId || '').trim();
  const confirmPhoneNumberId = String(body.confirmPhoneNumberId || '').trim();
  const reason = String(body.reason || 'Operator released WhatsApp number for reconnect to the correct workspace').slice(0, 300);

  if (!PHONE_ID_RE.test(phoneNumberId)) {
    return NextResponse.json({ error: 'Enter a valid WhatsApp Phone Number ID (digits only).' }, { status: 400 });
  }
  if (confirmPhoneNumberId !== phoneNumberId) {
    return NextResponse.json({ error: 'Confirmation does not match. Re-type the exact Phone Number ID to disconnect it.' }, { status: 400 });
  }

  const holder = await findHolder(phoneNumberId);
  if (!holder) {
    return NextResponse.json({ success: true, alreadyDisconnected: true, phoneNumberId, message: 'No workspace holds this Phone Number ID. It can be connected now.' });
  }

  // Guarded update: only release if this workspace still holds this exact ID.
  const released = await db.organization.updateMany({
    where: { id: holder.id, whatsappPhoneNumberId: phoneNumberId },
    data: {
      whatsappPhoneNumberId: null,
      whatsappBusinessAccountId: null,
      whatsappAccessToken: null,
    },
  });
  if (released.count !== 1) {
    return NextResponse.json({ error: 'The connection changed while disconnecting. Look the number up again before retrying.' }, { status: 409 });
  }

  const auditLogged = await writeSensitiveAuditLog({
    organizationId: holder.id,
    actorId: op.user.id,
    action: 'WHATSAPP_DISCONNECTED',
    resourceType: 'Organization',
    resourceId: holder.id,
    reason,
    metadata: { phoneNumberId, operatorDisconnect: true, operatorRole: op.user.role },
  });

  return NextResponse.json({
    success: true,
    auditLogged,
    phoneNumberId,
    disconnectedFrom: present(holder),
    message: `Disconnected from "${holder.name}". Reconnect it from the target workspace Settings — connect re-validates with Meta and re-subscribes the WABA.`,
  });
}
