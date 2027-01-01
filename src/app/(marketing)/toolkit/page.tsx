import type { Metadata } from "next";
import ProductLanding, { checkoutHref } from "@/components/marketing/ProductLanding";

export const metadata: Metadata = {
  title: "SMB Ops Toolkit — $49 DIY | CloseCraft HQ",
  description: "Debt tracker, inventory, appointments, review scripts, staff checklist and cashbook for small businesses. $49 one-time.",
  alternates: { canonical: "https://www.closecrafthq.com/toolkit" },
};

export default function ToolkitPage() {
  return (
    <ProductLanding
      eyebrow="DIY · Instant delivery"
      title="The boring systems every small business needs"
      pain="Debtors you forget to chase. Stock you cannot count. Appointments in your head. Reviews you never ask for. This toolkit fixes the daily leaks with simple sheets and scripts."
      price="$49"
      priceNote="One-time. Yours to keep. Included free with the WhatsApp Revenue Kit."
      ctaLabel="Get the Toolkit — $49"
      ctaHref={checkoutHref(process.env.NEXT_PUBLIC_GUMROAD_TOOLKIT_URL, "Hello CloseCraft, I want the SMB Ops Toolkit ($49). Please send checkout.")}
      includes={[
        "Debt tracker + polite chase scripts",
        "Inventory sheet with low-stock alerts",
        "Appointment + reminder system",
        "Review and referral scripts + QR card templates",
        "Staff daily checklist",
        "Cashbook that balances",
      ]}
      steps={["Buy and download instantly.", "Fill in your debtors, stock and appointments.", "Use the scripts weekly; review every Friday."]}
      notFor="You need full accounting, payroll or tax software — use a proper accounting tool for that."
      honestNote="Simple sheets and scripts, not software. Works on phone and computer."
    />
  );
}
