import type { Metadata } from "next";
import ProductLanding, { checkoutHref } from "@/components/marketing/ProductLanding";

export const metadata: Metadata = {
  title: "Managed Setter Pod — Waitlist | CloseCraft HQ",
  description: "AI drafts, trained human setters review, send and book. $999/month when live. Join the waitlist — no payment today.",
  alternates: { canonical: "https://www.closecrafthq.com/setter-pod" },
};

export default function SetterPodPage() {
  return (
    <ProductLanding
      eyebrow="Waitlist · No payment today"
      title="AI speed. Human judgement. Booked calls."
      pain="You have enquiries but no one answering fast, following up and booking. A managed setter pod does it for you: AI drafts every reply, a trained human reviews, sends and books."
      price="$999/mo"
      priceNote="Planned price when live. Waitlist only today — we take no payment until certified setters are ready."
      ctaLabel="Join the waitlist"
      ctaHref={checkoutHref(undefined, "Hello CloseCraft, add me to the Managed Setter Pod waitlist ($999/mo when live). My business, offer and monthly enquiries:")}
      includes={[
        "Trained setter from Digital Sales School, managed and QA-checked",
        "AI-drafted replies, human-reviewed and human-sent — never autonomous",
        "Qualification, follow-up and call booking in your WhatsApp",
        "Weekly scoreboard: enquiries, replies, booked calls",
        "Replacement guarantee if your setter leaves",
      ]}
      steps={["Join the waitlist with your offer and monthly enquiry volume.", "We confirm fit: proven offer, ticket $750+, 100+ enquiries/month.", "When your pod is ready, you approve terms before any payment."]}
      notFor="You have no proven offer or under 100 enquiries a month — start with the free teardown or the DIY Kit instead."
      honestNote="Honest status: our first DSS cohort is in training. We will not sell pods until certified graduates pass supervised fulfilment. Waitlist = first access, no charge."
    />
  );
}
