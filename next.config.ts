import type { NextConfig } from "next";

/**
 * Security headers on every response (security hardening, 11 Dec 2026).
 * CSP is deliberately scoped to directives that cannot break the app:
 * framing, object embeds and base-URL hijacking. A full script-src
 * policy needs nonce plumbing for the inline theme/analytics scripts
 * and is tracked as residual work in SECURITY_HARDENING_REPORT.md.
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
