import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { resolveDigitalProduct } from '@/lib/billing/digital-products';
import { KIT_CONTENT, TOOLKIT_CONTENT } from '@/lib/billing/digital-product-content';

/** Authenticated delivery: a paid DIGITAL_PRODUCT invoice for the
 * caller's workspace is the entitlement. Kit includes Toolkit. */
export async function GET(_req: Request, props: { params: Promise<{ product: string }> }) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Sign in to download your purchase.' }, { status: 401 });
  }
  const { product: raw } = await props.params;
  const product = resolveDigitalProduct(raw);
  if (!product) return NextResponse.json({ error: 'Unknown product' }, { status: 404 });

  const memberships = await db.organizationMember.findMany({
    where: { userId: session.user.id },
    select: { organizationId: true },
  });
  const orgIds = memberships.map((m) => m.organizationId);
  if (!orgIds.length) return NextResponse.json({ error: 'No workspace found for this account.' }, { status: 403 });

  const paid = await db.bachsInvoice.findMany({
    where: {
      organizationId: { in: orgIds },
      type: 'DIGITAL_PRODUCT',
      status: { in: ['PAID', 'CONFIRMED', 'FUNDS_AVAILABLE'] },
    },
    orderBy: { createdAt: 'desc' },
    take: 20,
  });
  const entitled = paid.some((inv) => {
    try {
      const meta = JSON.parse(inv.metadata || '{}');
      return meta.productCode === product.code || (product.code === 'toolkit' && meta.productCode === 'kit');
    } catch { return false; }
  });
  if (!entitled) {
    return NextResponse.json(
      { error: 'No paid purchase found for this product yet. If you paid by Grey transfer, delivery unlocks after we confirm receipt.' },
      { status: 403 },
    );
  }

  const body = product.code === 'kit' ? `${KIT_CONTENT}\n\n---\n\n${TOOLKIT_CONTENT}` : TOOLKIT_CONTENT;
  return new Response(body, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Content-Disposition': `attachment; filename="${product.fileName}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
