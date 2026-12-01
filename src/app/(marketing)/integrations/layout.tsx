import type { Metadata } from "next";
import type { ReactNode } from "react";

/**
 * The integrations page is a client component and cannot export metadata,
 * so its title, description, canonical and Open Graph tags live here.
 */
export const metadata: Metadata = {
  title: "Integrations — WhatsApp, Meta & More",
  description:
    "Connect CloseCraft HQ to WhatsApp, Meta Ads and the tools your team already uses — no coding required. Custom API integrations on Enterprise plans.",
  alternates: {
    canonical: "https://www.closecrafthq.com/integrations",
  },
  openGraph: {
    title: "Integrations — WhatsApp, Meta & More",
    description:
      "Connect CloseCraft HQ to WhatsApp, Meta Ads and the tools your team already uses — no coding required. Custom API integrations on Enterprise plans.",
    url: "https://www.closecrafthq.com/integrations",
    siteName: "CloseCraft HQ",
    locale: "en_US",
    type: "website",
    images: [
      {
        url: "/images/closecraft-og.png",
        width: 1200,
        height: 630,
        alt: "CloseCraft HQ Integrations",
        type: "image/png",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Integrations — WhatsApp, Meta & More",
    description:
      "Connect CloseCraft HQ to WhatsApp, Meta Ads and the tools your team already uses — no coding required.",
    images: ["/images/closecraft-og.png"],
    creator: "@closecrafthq",
  },
};

export default function IntegrationsLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
