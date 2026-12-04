import type { Metadata } from "next";
import type { ReactNode } from "react";

/**
 * DSS admin surfaces are operator-only. Keep them out of search indexes
 * (the public DSS landing and marketing pages live outside /dss/admin).
 */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function DssAdminLayout({ children }: { children: ReactNode }) {
  // Platform Upgrade Phase 2: the admin shell sits on the platform tokens
  // (canvas background, sans typeface, on-surface text). Admin pages render
  // their own full-screen wrappers on the same canvas value, so this shell
  // is visually inert today; it exists so the surface inherits the design
  // system instead of the browser defaults. The admin header consolidation
  // itself is Phase 5 work.
  return (
    <div className="min-h-screen bg-canvas font-sans text-on-surface antialiased">
      {children}
    </div>
  );
}
