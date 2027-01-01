import Link from "next/link";
import MarketingHeader from "@/components/marketing/MarketingHeader";
import MarketingFooter from "@/components/marketing/MarketingFooter";

export type ProductLandingProps = {
  eyebrow: string;
  title: string;
  pain: string;
  price: string;
  priceNote: string;
  ctaLabel: string;
  ctaHref: string;
  includes: string[];
  steps: string[];
  notFor: string;
  honestNote: string;
};

export default function ProductLanding(p: ProductLandingProps) {
  return (
    <>
      <MarketingHeader />
      <main className="mx-auto w-full max-w-3xl px-5 py-12 sm:py-16">
        <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">{p.eyebrow}</p>
        <h1 className="mt-3 text-3xl font-bold leading-tight sm:text-4xl">{p.title}</h1>
        <p className="mt-4 text-lg leading-relaxed opacity-80">{p.pain}</p>

        <section className="mt-8 rounded-2xl border p-6">
          <p className="text-4xl font-bold">{p.price}</p>
          <p className="mt-1 opacity-70">{p.priceNote}</p>
          <a href={p.ctaHref} className="mt-5 block w-full rounded-xl bg-emerald-600 px-6 py-4 text-center text-lg font-semibold text-white">
            {p.ctaLabel}
          </a>
          <p className="mt-3 text-sm opacity-70">{p.honestNote}</p>
        </section>

        <section className="mt-10">
          <h2 className="text-2xl font-bold">What you get</h2>
          <ul className="mt-4 space-y-3">
            {p.includes.map((i) => (
              <li key={i} className="flex gap-3"><span aria-hidden>✓</span><span>{i}</span></li>
            ))}
          </ul>
        </section>

        <section className="mt-10">
          <h2 className="text-2xl font-bold">How it works</h2>
          <ol className="mt-4 space-y-3">
            {p.steps.map((s, idx) => (
              <li key={s} className="flex gap-3"><strong>{idx + 1}.</strong><span>{s}</span></li>
            ))}
          </ol>
        </section>

        <section className="mt-10 rounded-2xl border p-6">
          <h2 className="text-xl font-bold">Not for you if…</h2>
          <p className="mt-2 opacity-80">{p.notFor}</p>
          <p className="mt-4">
            Want us to look first? <Link href="/audit" className="font-semibold underline">Get the free Lead Leak Teardown</Link> — 3 leaks, fit check, offer grade A–D.
          </p>
        </section>
      </main>
      <MarketingFooter />
    </>
  );
}

export function checkoutHref(envUrl: string | undefined, intentText: string) {
  if (envUrl) return envUrl;
  return `https://wa.me/2349026365853?text=${encodeURIComponent(intentText)}`;
}
