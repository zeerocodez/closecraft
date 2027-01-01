import type { Metadata } from "next";
import ProductLanding, { checkoutHref } from "@/components/marketing/ProductLanding";

export const metadata: Metadata = {
  title: "WhatsApp Revenue Kit — $79 DIY | CloseCraft HQ",
  description: "Scripts, follow-up cadence and tracker to stop losing WhatsApp enquiries. DIY, instant delivery, $79 one-time.",
  alternates: { canonical: "https://www.closecrafthq.com/kit" },
};

export default function KitPage() {
  return (
    <ProductLanding
      eyebrow="DIY · Instant delivery"
      title="Stop losing WhatsApp enquiries you already paid for"
      pain="Ads bring enquiries. Slow replies, no follow-up and “how much?” chats kill them. This kit gives you the exact scripts and system to reply fast, qualify, follow up and book calls yourself."
      price="$79"
      priceNote="One-time. Yours to keep. No subscription."
      ctaLabel="Get the Kit — $79"
      ctaHref={checkoutHref(process.env.NEXT_PUBLIC_GUMROAD_KIT_URL, "Hello CloseCraft, I want the WhatsApp Revenue Kit ($79). Please send checkout.")}
      includes={[
        "First-reply scripts for price, location and “send details” enquiries",
        "7-day follow-up cadence that does not spam",
        "Qualification questions: budget, timeline, decision-maker",
        "Objection replies: too expensive, let me think, competitor cheaper",
        "Simple lead tracker + daily 15-minute routine",
        "SMB Ops Toolkit included as bonus",
      ]}
      steps={["Buy and download instantly.", "Copy the scripts into your WhatsApp quick replies.", "Run the 15-minute daily follow-up routine for 7 days."]}
      notFor="You want us to run your ads and answer enquiries for you — that is our done-for-you service, start with the free teardown below."
      honestNote="No income promises. This is a system, not magic. Results depend on your offer, price and follow-through."
    />
  );
}
