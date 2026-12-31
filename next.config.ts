import type { NextConfig } from "next";

/**
 * Security headers on every response (security hardening, 11 Dec 2026).
 * CSP is deliberately scoped to directives that cannot break the app:
 * framing, object embeds and base-URL hijacking. A full script-src
 * policy needs nonce plumbing for the inline theme/analytics scripts
 * and is tracked as residual work in SECURITY_HARDENING_REPORT.md.
 *
 * Phase 2 (31 Dec 2026): a REPORT-ONLY script-src policy modelling
 * the intended enforcing policy (self + Meta/WhatsApp SDK + Google
 * analytics) ships alongside it. Report-only cannot break Next.js,
 * Meta Pixel/Embedded Signup or WhatsApp embeds; violations surface
 * in browser consoles so the inline-script inventory can be closed
 * before enforcement. Do not promote to enforcing without nonce
 * plumbing for the theme bootstrap + analytics inline scripts.
 */
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(self)" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self' https://checkout.paystack.com https://*.bachs.io",
  },
  {
    key: "Content-Security-Policy-Report-Only",
    value: [
      "default-src 'self'",
      "script-src 'self' https://connect.facebook.net https://www.googletagmanager.com https://www.google-analytics.com",
      "connect-src 'self' https://connect.facebook.net https://graph.facebook.com https://www.facebook.com https://www.google-analytics.com https://*.bachs.io https://checkout.paystack.com",
      "frame-src 'self' https://www.facebook.com https://checkout.paystack.com https://*.bachs.io",
      "img-src 'self' data: blob: https:",
      "style-src 'self' 'unsafe-inline'",
      "font-src 'self' data:",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
      "form-action 'self' https://checkout.paystack.com https://*.bachs.io",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: false, // Disabling strict mode prevents double rendering in dev
  experimental: {
    optimizePackageImports: ['lucide-react', '@ai-sdk/openai', 'ai', 'zod'],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
