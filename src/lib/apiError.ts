import { NextResponse } from "next/server";

/**
 * Wrap a route handler so unexpected failures return a generic 500.
 * Internal error messages (Prisma errors, stack fragments, provider
 * responses) are logged server-side only — never sent to the client,
 * where they leak schema and infrastructure detail to attackers.
 */
export async function withApiErrors(handler: () => Promise<NextResponse>): Promise<NextResponse> {
  try {
    return await handler();
  } catch (error: unknown) {
    console.error("API Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
