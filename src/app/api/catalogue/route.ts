import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { rateLimit } from '@/lib/rateLimit';

/**
 * Tenant catalogue CRUD. Setup lives in Settings → Catalogue; items are
 * sent from the Inbox. Every query is organization-scoped from the
 * session — a tenant can never see or edit another tenant's items.
 * Writes: owner/admin/manager. Reads: any member (to send from Inbox).
 * If the CatalogueItem table migration has not run yet, fail with the
 * exact setup step instead of a raw database error.
 */

const SETUP_ERROR =
  'Catalogue is not switched on yet. Run the CatalogueItem migration SQL (prisma/migrations/20261230_tenant_catalogue) in Supabase, then refresh.';

async function memberRole(userId: string, organizationId: string) {
  const member = await db.organizationMember.findFirst({
    where: { userId, organizationId },
    select: { role: true },
  });
  return member?.role || null;
}

function canManage(role: string | null) {
  return ['OWNER', 'ADMIN', 'MANAGER', 'SALES_MANAGER'].includes(String(role || '').toUpperCase());
}

function cleanItem(body: any) {
  const name = String(body?.name || '').trim().slice(0, 120);
  const description = String(body?.description || '').trim().slice(0, 500);
  const priceRaw = body?.price;
  const price =
    priceRaw === null || priceRaw === undefined || priceRaw === ''
      ? null
      : Number(priceRaw);
  const currency = String(body?.currency || 'NGN').trim().toUpperCase().slice(0, 3) || 'NGN';
  const mediaType = ['image', 'video', 'document'].includes(body?.mediaType) ? body.mediaType : null;
  const mediaId = body?.mediaId ? String(body.mediaId).slice(0, 200) : null;
  const mediaUrlRaw = body?.mediaUrl ? String(body.mediaUrl).trim().slice(0, 1000) : null;
  const mediaUrl = mediaUrlRaw && /^https:\/\//i.test(mediaUrlRaw) ? mediaUrlRaw : null;
  const mediaFileName = body?.mediaFileName ? String(body.mediaFileName).slice(0, 200) : null;
  return { name, description, price, currency, mediaType, mediaId, mediaUrl, mediaFileName };
}

export async function GET() {
  const session = await auth();
  if (!session?.user?.id || !session.organizationId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!(await memberRole(session.user.id, session.organizationId))) {
    return NextResponse.json({ error: 'Not a member of this workspace' }, { status: 403 });
  }
  try {
    const items = await (db as any).catalogueItem.findMany({
      where: { organizationId: session.organizationId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    return NextResponse.json({ items });
  } catch {
    return NextResponse.json({ error: SETUP_ERROR, items: [], setupRequired: true }, { status: 503 });
  }
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id || !session.organizationId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const limiter = await rateLimit(`catalogue-write:${session.user.id}`, 60, 60 * 1000);
  if (!limiter.allowed) return NextResponse.json({ error: 'Too many changes. Slow down.' }, { status: 429 });
  const role = await memberRole(session.user.id, session.organizationId);
  if (!canManage(role)) {
    return NextResponse.json(
      { error: 'Only an owner, admin or manager can set up the catalogue. Ask them to add items in Settings → Catalogue.' },
      { status: 403 }
    );
  }
  const body = await request.json().catch(() => null);
  const item = cleanItem(body);
  if (!item.name) return NextResponse.json({ error: 'Give the item a name customers will recognise.' }, { status: 400 });
  if (item.price !== null && (!Number.isFinite(item.price) || item.price < 0)) {
    return NextResponse.json({ error: 'Price must be a number, e.g. 150000. Leave it blank if price depends on the job.' }, { status: 400 });
  }
  if (body?.mediaUrl && !item.mediaUrl) {
    return NextResponse.json({ error: 'Media link must start with https:// so WhatsApp can fetch it.' }, { status: 400 });
  }
  try {
    const created = await (db as any).catalogueItem.create({
      data: { ...item, organizationId: session.organizationId },
    });
    return NextResponse.json({ item: created }, { status: 201 });
  } catch {
    return NextResponse.json({ error: SETUP_ERROR }, { status: 503 });
  }
}

export async function PATCH(request: Request) {
  const session = await auth();
  if (!session?.user?.id || !session.organizationId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const role = await memberRole(session.user.id, session.organizationId);
  if (!canManage(role)) return NextResponse.json({ error: 'Only an owner, admin or manager can edit the catalogue.' }, { status: 403 });
  const body = await request.json().catch(() => null);
  const id = String(body?.id || '');
  if (!id) return NextResponse.json({ error: 'Missing item id' }, { status: 400 });
  const item = cleanItem(body);
  if (!item.name) return NextResponse.json({ error: 'Give the item a name customers will recognise.' }, { status: 400 });
  try {
    const updated = await (db as any).catalogueItem.updateMany({
      where: { id, organizationId: session.organizationId },
      data: { ...item, active: body?.active !== false },
    });
    if (updated.count === 0) return NextResponse.json({ error: 'Item not found in this workspace.' }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: SETUP_ERROR }, { status: 503 });
  }
}

export async function DELETE(request: Request) {
  const session = await auth();
  if (!session?.user?.id || !session.organizationId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const role = await memberRole(session.user.id, session.organizationId);
  if (!canManage(role)) return NextResponse.json({ error: 'Only an owner, admin or manager can edit the catalogue.' }, { status: 403 });
  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id') || '';
  if (!id) return NextResponse.json({ error: 'Missing item id' }, { status: 400 });
  try {
    const deleted = await (db as any).catalogueItem.deleteMany({
      where: { id, organizationId: session.organizationId },
    });
    if (deleted.count === 0) return NextResponse.json({ error: 'Item not found in this workspace.' }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: SETUP_ERROR }, { status: 503 });
  }
}
