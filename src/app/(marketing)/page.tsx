import type { Metadata } from "next";
import LandingClientWrapper from "./LandingClientWrapper";
import JsonLd from "@/components/seo/JsonLd";
import { getSoftwareApplicationJsonLd, getFaqJsonLd } from "@/lib/seo/schema";
import { HOMEPAGE_FAQS } from "@/lib/data/homepage-faqs";

export const revalidate = 300;

export const metadata: Metadata = {
  title: { absolute: "Done-For-You Qualified Booked Calls | CloseCraft HQ" },
  description: "We build your Page, Instagram, ad account, funnel and Meta ads, qualify WhatsApp enquiries and book calls. 5 qualified booked calls in 14 days from ads-live, or we work free. Clinics and education first.",
  keywords: [
    "CloseCraft HQ",
    "AI revenue operations platform",
    "AI CRM software",
    "lead recovery software",
    "WhatsApp CRM for business Lagos",
    "real estate lead follow up Nigeria",
    "education student enrollment software",
    "sales follow up automation",
    "how to recover lost sales leads",
    "stop losing leads"
  ],
  openGraph: {
    title: "Done-For-You Qualified Booked Calls | CloseCraft HQ",
    description: "We build your Page, Instagram, ad account, funnel and Meta ads, qualify WhatsApp enquiries and book calls. 5 qualified booked calls in 14 days from ads-live, or we work free. Clinics and education first.",
    url: "https://www.closecrafthq.com",
    siteName: "CloseCraft HQ",
    locale: "en_US",
    type: "website",
    images: [
      {
        url: "/images/closecraft-og.png",
        width: 1200,
        height: 630,
        alt: "CloseCraft HQ - Done-for-you qualified booked calls",
        type: "image/png",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Done-For-You Qualified Booked Calls | CloseCraft HQ",
    description: "We build your Page, Instagram, ad account, funnel and Meta ads, qualify WhatsApp enquiries and book calls. 5 qualified booked calls in 14 days from ads-live, or we work free. Clinics and education first.",
    images: ["/images/closecraft-og.png"],
    creator: "@closecrafthq",
  },
};

export default async function MarketingPage() {
  const jsonLdData = [
    getSoftwareApplicationJsonLd(),
    getFaqJsonLd(HOMEPAGE_FAQS.map((faq) => ({ question: faq.q, answer: faq.a }))),
  ];

  return (
    <>
      <JsonLd data={jsonLdData} />
      <LandingClientWrapper eco={null} flags={null} />
    </>
  );
}
