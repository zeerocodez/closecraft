'use client';

import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

/**
 * Marketing light/dark theme toggle (LIO light-theme redesign,
 * Dec 2026). The (marketing) layout's bootstrap script sets
 * data-mkt-theme on <html> before first paint; this toggle flips that
 * attribute and persists the choice to localStorage, which the
 * bootstrap script honours on every later visit (prefers-color-scheme
 * only decides until a choice is stored).
 */
export default function ThemeToggle() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    const current = document.documentElement.getAttribute('data-mkt-theme');
    if (current === 'dark' || current === 'light') {
      setTheme(current);
    }
  }, []);

  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.setAttribute('data-mkt-theme', next);
    try {
      window.localStorage.setItem('closecraft-mkt-theme', next);
    } catch {
      /* storage unavailable (private mode): the attribute still applies
         for this visit. */
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      className="inline-flex items-center justify-center w-12 h-12 min-w-[48px] min-h-[48px] rounded-full border border-mk-line text-mk-muted hover:text-mk-ink hover:border-mk-faint transition-colors cursor-pointer"
      aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
    </button>
  );
}
