import type { ReactNode } from "react";

/**
 * Marketing group layout.
 *
 * The marketing design system (eyebrow, hero, button, audience/bento/faq
 * sections — 200+ classes) lives in src/app/globals.css: Platform Upgrade
 * Phase 2 consolidated it there as the single token source and retired
 * this group's private stylesheet (landing.css). The root layout loads
 * globals.css for every route, so no stylesheet import is needed here.
 */
export default function MarketingLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
