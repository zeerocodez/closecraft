import React from 'react';
import Image from 'next/image';
import Link from 'next/link';

// Phase 6 cleanup: Logo and DSSLogo were two copies of the same component
// body. The rendering lives here once; each brand component supplies only
// its size table, image sources and default alt text.

export interface BrandLogoProps {
  variant?: 'full' | 'icon';
  theme?: 'light' | 'dark'; // 'light' has white text for dark backgrounds (default), 'dark' has dark text
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  href?: string;
  priority?: boolean;
  alt?: string;
}

type BrandLogoSize = { height: number; width: number };

export interface BrandLogoSpec {
  sizes: Record<
    'full' | 'icon',
    Record<'xs' | 'sm' | 'md' | 'lg' | 'xl', BrandLogoSize>
  >;
  sources: { full: string; icon: string; fullDark: string };
  defaultAlt: string;
}

export function BrandLogo({
  spec,
  variant = 'full',
  theme = 'light',
  size = 'md',
  className = '',
  href,
  priority = false,
  alt,
}: BrandLogoProps & { spec: BrandLogoSpec }) {
  const dimensions = spec.sizes[variant][size];

  let src = spec.sources.full;
  if (variant === 'icon') {
    src = spec.sources.icon;
  } else if (theme === 'dark') {
    src = spec.sources.fullDark;
  }

  const imageElement = (
    <Image
      src={src}
      alt={alt ?? spec.defaultAlt}
      width={dimensions.width}
      height={dimensions.height}
      priority={priority}
      className={`inline-block select-none object-contain ${className}`}
      style={{ height: `${dimensions.height}px`, width: 'auto' }}
    />
  );

  if (href) {
    return (
      <Link href={href} className="inline-flex items-center group transition-opacity hover:opacity-90">
        {imageElement}
      </Link>
    );
  }

  return imageElement;
}

export default BrandLogo;
