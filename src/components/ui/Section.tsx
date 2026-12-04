'use client';

import React from 'react';

export interface SectionProps extends React.HTMLAttributes<HTMLElement> {
  /** Set false to render full-bleed content without the centred container. */
  contained?: boolean;
  containerClassName?: string;
}

/**
 * Section — the §1.1 vertical rhythm for page sections (Platform Upgrade
 * Phase 2): 48px of padding on mobile, 64px on desktop, with the platform
 * container (max-w-7xl, 16/24/32px gutters) applied by default. Pages
 * compose sections instead of re-inventing section spacing per page.
 */
export const Section = ({
  children,
  contained = true,
  containerClassName = '',
  className = '',
  ...props
}: SectionProps) => {
  return (
    <section className={`py-12 md:py-16 ${className}`} {...props}>
      {contained ? (
        <div className={`mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 ${containerClassName}`}>
          {children}
        </div>
      ) : (
        children
      )}
    </section>
  );
};

export default Section;
