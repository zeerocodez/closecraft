import { NextResponse } from 'next/server';
import { logApiError } from '@/lib/apiGuard';
import { db } from '@/lib/db';
import { requireDssAdmin, hasSession } from '@/lib/dss/admin-guard';
import {
  filterPaymentRows, loadPaymentRows, paymentRowsToCsv,
} from '@/lib/payments/payment-tags';

/**
 * Tagged payments CSV for accounting (11 Dec 2026). One row per
 * Bachs invoice / Paystack charge, split by product + entity.
 * Refuses a partial export: if a source is unreadable, no CSV.
 */
export async function GET(req: Request) {
  const admin = await requireDssAdmin();
  if (!admin) {
    const signedIn = await hasSession();
    return NextResponse.json(
      { error: signedIn ? 'Admin access needed.' : 'Please sign in.' },
      { status: signedIn ? 403 : 401 },
    );
  }
  const url = new URL(req.url);
  try {
    const rows = filterPaymentRows(await loadPaymentRows(db as any), {
      product: url.searchParams.get('product'),
      entity: url.searchParams.get('entity'),
      currency: url.searchParams.get('currency'),
      provider: url.searchParams.get('provider'),
    });
    return new NextResponse(paymentRowsToCsv(rows), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="closecraft-payments-tagged.csv"',
      },
    });
  } catch (err) {
    logApiError('[admin money export] source unreadable, refusing partial CSV:', err);
    return NextResponse.json(
      { error: 'Payment records could not be read just now. No partial export was produced.' },
      { status: 500 },
    );
  }
}
