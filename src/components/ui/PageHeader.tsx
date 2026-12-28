'use client';

import React from 'react';

export interface PageHeaderProps {
  /** Small caps label above the title (caption step of the §1.1 scale). */
  eyebrow?: string;
  title: string;
  description?: string;
  /** 'display' is the 40/32 display step; 'page' is the 32/28 H1 step. */
  size?: 'display' | 'page';
  /** 'app' (default) uses the dark SaaS tokens; 'marketing' uses the
   *  theme-flipping mk tokens so headings stay readable on the light
   *  marketing canvas as well as in dark mode. */
  tone?: 'app' | 'marketing';
  actions?: React.ReactNode;
  className?: string;
}

/**
 * PageHeader — the standard page/section heading block (Platform Upgrade
 * Phase 2), sized on the §1.1 type scale: display 40px desktop / 32px
 * mobile, H1 32/28, body 16 for the description, caption 12 for the
 * eyebrow. Actions sit opposite the title on sm+ screens.
 */
export const PageHeader = ({
  eyebrow,
  title,
  description,
  size = 'page',
  tone = 'app',
  actions,
  className = '',
}: PageHeaderProps) => {
  const titleSize =
    size === 'display'
      ? 'text-[2rem] md:text-[2.5rem]'
      : 'text-[1.75rem] md:text-[2rem]';

  return (
    <div
      className={`flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between ${className}`}
    >
      <div className="min-w-0">
        {eyebrow && (
          <p className={`text-xs font-semibold uppercase tracking-[0.18em] ${tone === 'marketing' ? 'text-mk-accent-strong' : 'text-primary'}`}>
            {eyebrow}
          </p>
        )}
        <h1
          className={`font-heading font-bold leading-tight ${tone === 'marketing' ? 'text-mk-ink' : 'text-on-surface'} ${titleSize} ${
            eyebrow ? 'mt-2' : ''
          }`}
        >
          {title}
        </h1>
        {description && (
          <p className={`mt-2 max-w-2xl text-base ${tone === 'marketing' ? 'text-mk-muted' : 'text-on-surface-variant'}`}>
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
      )}
    </div>
  );
};

export default PageHeader;
