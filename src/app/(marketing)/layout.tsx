import type { ReactNode } from "react";

/**
 * Marketing group layout.
 *
 * The marketing design system (eyebrow, hero, button, audience/bento/faq
 * sections — 200+ classes) lives in src/app/globals.css: Platform Upgrade
 * Phase 2 consolidated it there as the single token source and retired
 * this group's private stylesheet (landing.css). The root layout loads
 * globals.css for every route, so no stylesheet import is needed here.
 *
 * Theme system (LIO light-theme redesign, Dec 2026): marketing is
 * light-by-default with a dark theme behind the header toggle. The
 * inline script below runs before the page content paints and sets
 * data-mkt-theme on <html> — the visitor's stored choice wins; until
 * one exists, prefers-color-scheme decides; the fallback is light.
 * The .mkt-scope wrapper carries the --mk-* theme variables (defined in
 * globals.css) that every marketing token now resolves through, so
 * there is no flash of the wrong theme on load.
 */
const THEME_BOOTSTRAP = `(function(){try{var t=window.localStorage.getItem('closecraft-mkt-theme');if(t!=='light'&&t!=='dark'){t=window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}document.documentElement.setAttribute('data-mkt-theme',t);}catch(e){document.documentElement.setAttribute('data-mkt-theme','light');}})();`;

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP }} />
      <div className="mkt-scope min-h-screen">{children}</div>
    </>
  );
}
