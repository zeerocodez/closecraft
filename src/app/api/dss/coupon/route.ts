import { NextResponse } from 'next/server';

/**
 * Discount codes were retired on 11 Dec 2026 (pricing ladder): DSS
 * pricing is published and identical for everyone — founding-cohort
 * bundle price, starter credit, instalments. This endpoint remains so
 * old links/clients get an honest answer instead of a 404.
 */
export async function POST() {
  return NextResponse.json(
    {
      valid: false,
      error:
        'Discount codes are no longer used. Prices on the programme page are the prices everyone pays — founding-cohort and instalment options are applied automatically at checkout.',
      code: 'CODES_RETIRED',
    },
    { status: 400 }
  );
}
