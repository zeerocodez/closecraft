import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { listPublishedBuilderProducts } from '@/lib/dss/course-builder';

/**
 * Published builder courses for public catalogue surfaces. The core
 * programmes (Starter/Sprint/Flagship routes) are published pricing in
 * products.ts; courses Emmanuel adds in the admin course builder join
 * the catalogue from data. Failure-isolated: [] before migration.
 */
export async function GET() {
  const products = await listPublishedBuilderProducts(db as any);
  return NextResponse.json({ success: true, products });
}
