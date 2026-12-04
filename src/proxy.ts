import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/**
 * Pathname stamper (Platform Upgrade — services gate exemption,
 * Emmanuel's decision 2026-12-04).
 *
 * Server components cannot read the request path, so the (saas)
 * layout cannot scope its one auth-gate exemption — the public
 * /services directory — without help. This proxy overwrites the
 * `x-pathname` request header with the true request path on every
 * page request, so the layout can trust it: a client-forged
 * `x-pathname` never survives to a route the layout serves, because
 * every such route passes through here first and the header is
 * always rewritten from `nextUrl`.
 *
 * It does nothing else: no auth, no redirects, no response changes.
 * The gate itself stays in the (saas) layout, unchanged for every
 * route except the single exempted path.
 */
export function proxy(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-pathname', request.nextUrl.pathname);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - api routes (they never render the (saas) layout)
     * - _next/static, _next/image (framework assets)
     * - favicon.ico, sitemap.xml, robots.txt (metadata files)
     */
    '/((?!api|_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)',
  ],
};
