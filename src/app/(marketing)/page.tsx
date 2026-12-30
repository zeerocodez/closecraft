import type { Metadata } from "next";
import LandingClientWrapper from "./LandingClientWrapper";
import JsonLd from "@/components/seo/JsonLd";
import { getOrganizationJsonLd, getServiceJsonLd, getSoftwareApplicationJsonLd, getFaqJsonLd } from "@/lib/seo/schema";
import { HOMEPAGE_FAQS } from "@/lib/data/homepage-faqs";

export const revalidate = 300;

export const metadata: Metadata = {
  title: { absolute: "Done-For-You Qualified Booked Calls | CloseCraft HQ" },
  description: "We build your Page, Instagram, ad account, funnel and Meta ads, qualify WhatsApp enquiries and book calls. 20 qualified booked calls in 30 days from ads-live, or we work free. Sprint ₦120,000 in Nigeria / $499 international; ticket ₦100,000+ / $500+. Built in Nigeria, serving businesses worldwide.",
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
    description: "We build your Page, Instagram, ad account, funnel and Meta ads, qualify WhatsApp enquiries and book calls. 20 qualified booked calls in 30 days from ads-live, or we work free. Sprint ₦120,000 in Nigeria / $499 international; ticket ₦100,000+ / $500+. Built in Nigeria, serving businesses worldwide.",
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
    description: "We build your Page, Instagram, ad account, funnel and Meta ads, qualify WhatsApp enquiries and book calls. 20 qualified booked calls in 30 days from ads-live, or we work free. Sprint ₦120,000 in Nigeria / $499 international; ticket ₦100,000+ / $500+. Built in Nigeria, serving businesses worldwide.",
    images: ["/images/closecraft-og.png"],
    creator: "@closecrafthq",
  },
};

export default async function MarketingPage() {
  const jsonLdData = [
    getOrganizationJsonLd(),
    // Primary offer on this page: the done-for-you Sprint at ₦120,000.
    // The self-serve software (₦15,000/month) is named separately so
    // search and social previews never confuse the two prices.
    getServiceJsonLd({
      name: "CloseCraft 30-Day Qualified Pipeline Sprint",
      description:
        "Done-for-you client acquisition: Page, Instagram and ad account in your name, landing page, Meta ads, WhatsApp qualification and booking. 20 qualified booked calls in 30 days from ads-live, or we work free for up to 30 more days, then pro-rata fee credit. Conditions: proven offer, ticket ₦100,000+ (Nigeria) / $500+ (international), at least ₦150,000 / $500 ad spend paid directly to Meta. USD by invoice via Grey Business.",
      url: "/",
      serviceType: "Done-for-you client acquisition",
      areaServed: "Nigeria",
      offers: { price: "120000.00", priceCurrency: "NGN" },
    }),
    getSoftwareApplicationJsonLd({
      name: "CloseCraft Software (self-serve)",
      description:
        "Self-serve CloseCraft software for teams that run their own follow-up: team WhatsApp inbox, qualification, booking and scoreboard. From ₦15,000/month in Nigeria / $29/month international, 7-day free trial. Separate from the done-for-you Sprint (₦120,000 / $499).",
    }),
    {
      "@context": "https://schema.org",
      "@type": "Person",
      name: "Emmanuel Effiong",
      jobTitle: "Founder and operator, CloseCraft HQ",
      image: "https://www.closecrafthq.com/images/emmanuel-effiong-founder.webp",
      worksFor: { "@id": "https://www.closecrafthq.com/#organization" },
    },
    getFaqJsonLd(HOMEPAGE_FAQS.map((faq) => ({ question: faq.q, answer: faq.a }))),
  ];

  return (
    <>
      <JsonLd data={jsonLdData} />
      <LandingClientWrapper eco={null} flags={null} />
    </>
  );
}
