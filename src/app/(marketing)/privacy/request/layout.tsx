import type { Metadata } from "next";
import type { ReactNode } from "react";

/**
 * The privacy request page is a client component and cannot export
 * metadata, so its title, description and canonical live here.
 */
export const metadata: Metadata = {
  title: "Submit a Privacy Request",
  description:
    "Use this form to exercise your privacy rights and request access to, correction of, or deletion of your personal data held by CloseCraft HQ.",
  alternates: {
    canonical: "https://www.closecrafthq.com/privacy/request",
  },
};

export default function PrivacyRequestLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
