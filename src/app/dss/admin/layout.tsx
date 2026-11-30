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
  return <>{children}</>;
}
