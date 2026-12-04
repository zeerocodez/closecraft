'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface SettingsTabDef {
  id: string;
  label: string;
  /** Extra location hashes that select this tab (existing deep links). */
  aliases?: string[];
  /** Hash written to the URL when the tab is chosen ('' clears the hash). */
  hash?: string;
}

/**
 * Settings tab bar (Platform Upgrade Phase 4). The settings page used to
 * be one long scroll of anchor sections; it is now split into the tab
 * structure the sidebar already deep-links to (#meta-ads lands on the
 * Integrations tab, #whatsapp on Workspace).
 *
 * The panels themselves are server-rendered by the page and passed in as
 * children, each wrapped in a div carrying data-settings-panel="<id>".
 * Before this component hydrates (or if JS fails) every panel is visible,
 * so no setting is ever unreachable; on mount the non-active panels are
 * hidden and the tab bar takes over.
 */
export function SettingsTabs({
  tabs,
  children,
}: {
  tabs: SettingsTabDef[];
  children: React.ReactNode;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeId, setActiveId] = useState(tabs[0]?.id);

  const resolveFromHash = useCallback(() => {
    const raw = window.location.hash.replace(/^#/, '');
    if (!raw) return tabs[0]?.id;
    const match = tabs.find((t) => t.id === raw || t.aliases?.includes(raw));
    return match?.id || tabs[0]?.id;
  }, [tabs]);

  const applyVisibility = useCallback((id: string | undefined) => {
    const container = containerRef.current;
    if (!container || !id) return;
    container
      .querySelectorAll<HTMLElement>('[data-settings-panel]')
      .forEach((panel) => {
        panel.hidden = panel.dataset.settingsPanel !== id;
      });
  }, []);

  // Initial selection comes from the URL hash (sidebar deep links).
  useEffect(() => {
    const id = resolveFromHash();
    setActiveId(id);
    applyVisibility(id);
    const raw = window.location.hash.replace(/^#/, '');
    if (raw && raw !== id) {
      // The hash names an element inside the now-visible panel
      // (e.g. #whatsapp) — bring it into view.
      document.getElementById(raw)?.scrollIntoView();
    }
  }, [resolveFromHash, applyVisibility]);

  // Deep-link clicks while already on the page (e.g. the sidebar's
  // Meta Lead Ads item) switch tabs instead of dead-ending.
  useEffect(() => {
    const onHashChange = () => {
      const id = resolveFromHash();
      setActiveId(id);
      applyVisibility(id);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [resolveFromHash, applyVisibility]);

  const choose = (tab: SettingsTabDef) => {
    setActiveId(tab.id);
    applyVisibility(tab.id);
    const hash = tab.hash !== undefined ? tab.hash : tab.id;
    const url = hash
      ? `#${hash}`
      : window.location.pathname + window.location.search;
    window.history.replaceState(null, '', url);
  };

  return (
    <div ref={containerRef} className="space-y-8">
      <div
        role="tablist"
        aria-label="Settings sections"
        className="flex flex-wrap gap-2"
      >
        {tabs.map((tab) => {
          const isActive = tab.id === activeId;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => choose(tab)}
              className={`min-h-[48px] px-4 rounded-xl text-xs font-bold border transition-colors ${
                isActive
                  ? 'bg-primary/15 text-primary-fixed border-primary/30'
                  : 'bg-surface-container text-on-surface-variant border-outline-variant/40 hover:bg-surface-container-high hover:text-on-surface'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      {children}
    </div>
  );
}

export default SettingsTabs;
